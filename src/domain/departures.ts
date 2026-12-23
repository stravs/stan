import { and, asc, eq, gte, lte, ne, notInArray, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { activities, bookings, departures, departureStaff, type Duty, participants, pickups, users } from '../db/schema';
import { addMinutes, dateRange, weekday } from '../lib/dates';
import { audit, diff } from './audit';
import { missingCount } from './bookings';
import { DomainError } from './errors';

type Departure = typeof departures.$inferSelect;

const MAX_NEW_DEPARTURES = 400;

export type NewDepartures = {
	activityId: string;
	from: string;
	to: string;
	/** 1 = Monday … 7 = Sunday */
	weekdays: number[];
	times: string[];
	capacity: number;
	isPrivate: boolean;
	notes: string;
};

/** Creates one departure per matching day and time. Existing public ones are left alone. */
export async function createDepartures(db: Db, userId: string, input: NewDepartures) {
	const activity = await db.query.activities.findFirst({ where: eq(activities.id, input.activityId) });
	if (!activity) throw new DomainError('NOT_FOUND', 'Activity not found.');
	if (input.times.some((time) => addMinutes(time, activity.durationMin) >= '24:00'))
		throw new DomainError('BAD_REQUEST', 'A departure must end before midnight.');

	const existing = await db
		.select({ date: departures.date, startTime: departures.startTime })
		.from(departures)
		.where(
			and(
				eq(departures.activityId, input.activityId),
				gte(departures.date, input.from),
				lte(departures.date, input.to),
				eq(departures.isPrivate, false),
				eq(departures.status, 'scheduled'),
			),
		);
	const taken = new Set(input.isPrivate ? [] : existing.map((d) => `${d.date} ${d.startTime}`));
	const rows = dateRange(input.from, input.to)
		.filter((date) => input.weekdays.includes(weekday(date)))
		.flatMap((date) => [...new Set(input.times)].map((startTime) => ({ date, startTime })))
		.filter((d) => !taken.has(`${d.date} ${d.startTime}`))
		.map((d) => ({
			...d,
			id: crypto.randomUUID(),
			activityId: input.activityId,
			endTime: addMinutes(d.startTime, activity.durationMin),
			outTime: d.startTime,
			backTime: addMinutes(d.startTime, activity.durationMin - activity.transferMin),
			capacity: input.capacity,
			isPrivate: input.isPrivate,
			meetingPoint: activity.meetingPoint,
			notes: input.notes,
		}));
	if (rows.length > MAX_NEW_DEPARTURES) throw new DomainError('BAD_REQUEST', `That makes ${rows.length} departures. The limit is ${MAX_NEW_DEPARTURES} at once.`);
	if (rows.length === 0) throw new DomainError('BAD_REQUEST', 'No new departures: none match, or they already exist.');

	// D1 allows 100 parameters per query and each row uses 13.
	const inserts = [];
	for (let i = 0; i < rows.length; i += 7) inserts.push(db.insert(departures).values(rows.slice(i, i + 7)));
	await db.batch([
		audit(db, userId, 'departure', rows[0].id, { created: rows.length, from: input.from, to: input.to }),
		...inserts,
	]);
	return rows.map((row) => row.id);
}

export async function getDeparture(db: Db, id: string) {
	const departure = await db.query.departures.findFirst({ where: eq(departures.id, id) });
	if (!departure) throw new DomainError('NOT_FOUND', 'Departure not found.');
	return departure;
}

export async function updateDeparture(
	db: Db,
	userId: string,
	id: string,
	changes: Partial<Pick<Departure, 'date' | 'startTime' | 'endTime' | 'outTime' | 'backTime' | 'capacity' | 'isPrivate' | 'status' | 'meetingPoint' | 'notes'>>,
) {
	const before = await getDeparture(db, id);
	const changed = diff(before, changes);
	if (Object.keys(changed).length === 0) return;
	const moved = changed.date || changed.startTime;
	await db.batch([
		db.update(departures).set(changes).where(eq(departures.id, id)),
		audit(db, userId, 'departure', id, changed),
		...(moved
			? [
					db
						.update(pickups)
						.set({ needsReview: true })
						.where(
							and(
								eq(pickups.status, 'scheduled'),
								sql`${pickups.bookingId} IN (SELECT id FROM bookings WHERE departure_id = ${id})`,
							),
						),
				]
			: []),
	]);
}

/** `alsoBack`: the drivers of the transfer there drive back too. */
export async function setDepartureStaff(db: Db, userId: string, id: string, duty: Duty, staffIds: string[], alsoBack = false) {
	const role = duty === 'guide' ? 'guide' : 'driver';
	const duties: Duty[] = duty === 'driver_out' && alsoBack ? ['driver_out', 'driver_back'] : [duty];
	await getDeparture(db, id);
	const allowed = await db
		.select({ id: users.id })
		.from(users)
		.where(and(eq(users.active, true), eq(role === 'guide' ? users.isGuide : users.isDriver, true)));
	const current = await db.select().from(departureStaff).where(and(eq(departureStaff.departureId, id), eq(departureStaff.duty, duty)));
	const valid = new Set([...allowed.map((u) => u.id), ...current.map((s) => s.userId)]);
	const ids = [...new Set(staffIds)];
	if (ids.some((staffId) => !valid.has(staffId))) throw new DomainError('BAD_REQUEST', `This person is not an active ${role}.`);
	await db.batch([
		audit(db, userId, 'departure', id, Object.fromEntries(duties.map((d) => [d, ids]))),
		// Stops of a driver who no longer drives are open again.
		...(duty === 'driver_out'
			? [
					db
						.update(pickups)
						.set({ driverId: null })
						.where(and(sql`${pickups.bookingId} IN (SELECT id FROM bookings WHERE departure_id = ${id})`, ids.length ? notInArray(pickups.driverId, ids) : undefined)),
				]
			: []),
		...duties.flatMap((d) => [
			db.delete(departureStaff).where(and(eq(departureStaff.departureId, id), eq(departureStaff.duty, d))),
			...(ids.length ? [db.insert(departureStaff).values(ids.map((staffId) => ({ departureId: id, userId: staffId, duty: d })))] : []),
		]),
	]);
}

/** Everything the Today, Calendar and Team views need for a date range. Contains no money. */
export async function getSchedule(db: Db, from: string, to: string) {
	const inRange = and(gte(departures.date, from), lte(departures.date, to));
	const confirmed = eq(bookings.status, 'confirmed');
	const [rows, bookingRows, people, staff, pickupRows] = await Promise.all([
		db
			.select({ departure: departures, activity: activities })
			.from(departures)
			.innerJoin(activities, eq(activities.id, departures.activityId))
			.where(inRange)
			.orderBy(asc(departures.date), asc(departures.startTime), asc(activities.name)),
		db
			.select({ id: bookings.id, departureId: departures.id, pax: bookings.pax })
			.from(bookings)
			.innerJoin(departures, eq(departures.id, bookings.departureId))
			.where(and(inRange, confirmed)),
		db
			.select({
				bookingId: participants.bookingId,
				name: participants.name,
				shoeSize: participants.shoeSize,
				heightCm: participants.heightCm,
				weightKg: participants.weightKg,
			})
			.from(participants)
			.innerJoin(bookings, eq(bookings.id, participants.bookingId))
			.innerJoin(departures, eq(departures.id, bookings.departureId))
			.where(and(inRange, confirmed)),
		db
			.select({ departureId: departureStaff.departureId, duty: departureStaff.duty, userId: users.id, name: users.name })
			.from(departureStaff)
			.innerJoin(departures, eq(departures.id, departureStaff.departureId))
			.innerJoin(users, eq(users.id, departureStaff.userId))
			.where(inRange)
			.orderBy(asc(users.name)),
		listPickups(db, from, to),
	]);
	const bookingsBy = Map.groupBy(bookingRows, (b) => b.departureId);
	const peopleBy = Map.groupBy(people, (p) => p.bookingId);
	const staffBy = Map.groupBy(staff, (s) => s.departureId);
	const pickupsBy = Map.groupBy(pickupRows, (p) => p.departureId);

	return rows.map(({ departure, activity }) => {
		const own = bookingsBy.get(departure.id) ?? [];
		const ownStaff = staffBy.get(departure.id) ?? [];
		const pax = own.reduce((sum, b) => sum + b.pax, 0);
		const stops = pickupsBy.get(departure.id) ?? [];
		const first = stops[0]?.time ?? departure.outTime;
		const last = stops.at(-1)?.time ?? departure.outTime;
		const withDuty = (duty: Duty) => ownStaff.filter((s) => s.duty === duty);
		return {
			...departure,
			activity: activity.name,
			pax,
			bookingCount: own.length,
			missing: own.reduce((sum, b) => sum + missingCount(activity, b.pax, peopleBy.get(b.id) ?? []), 0),
			guides: withDuty('guide'),
			transfers: [
				{
					duty: 'driver_out' as const,
					label: 'There',
					/** First pickup, or leaving Bled when there are none. */
					start: first < departure.outTime ? first : departure.outTime,
					end: addMinutes(last > departure.outTime ? last : departure.outTime, activity.transferMin),
					from: 'Around Bled',
					to: activity.startPlace || 'activity start',
					drivers: withDuty('driver_out'),
				},
				{
					duty: 'driver_back' as const,
					label: 'Back',
					start: departure.backTime,
					end: addMinutes(departure.backTime, activity.transferMin),
					from: activity.finishPlace || 'activity finish',
					to: 'Around Bled',
					drivers: withDuty('driver_back'),
				},
			],
			/** People without a pickup of their own. They join at the meeting point, if there is one. */
			withoutPickup: Math.max(0, pax - stops.reduce((sum, p) => sum + p.pax, 0)),
			pickups: stops,
		};
	});
}

export type ScheduledDeparture = Awaited<ReturnType<typeof getSchedule>>[number];
export type Transfer = ScheduledDeparture['transfers'][number];

/** Whether the person guides this departure or drives one of its transfers. */
export const worksOn = (d: ScheduledDeparture, userId: string) => [...d.guides, ...d.transfers.flatMap((t) => t.drivers)].some((s) => s.userId === userId);

/** People nobody knows where to collect. */
export const missingPickup = (d: ScheduledDeparture) => (d.meetingPoint ? 0 : d.withoutPickup);

/** Stops with no van chosen although several drivers share the transfer. */
export const openStops = (d: ScheduledDeparture) => (d.transfers[0].drivers.length > 1 ? d.pickups.filter((p) => !p.driverId) : []);

/** The pickups this driver makes: their own, and those open to any driver of the transfer. */
export const stopsOf = (d: ScheduledDeparture, userId: string) =>
	d.transfers[0].drivers.some((s) => s.userId === userId) ? d.pickups.filter((p) => !p.driverId || p.driverId === userId) : [];

/** Active pickups of confirmed bookings on scheduled departures, in time order. */
export async function listPickups(db: Db, from: string, to: string) {
	return db
		.select({
			id: pickups.id,
			bookingId: pickups.bookingId,
			departureId: departures.id,
			date: departures.date,
			time: pickups.time,
			location: pickups.location,
			mapsUrl: pickups.mapsUrl,
			dropoff: pickups.dropoff,
			destination: activities.startPlace,
			pax: pickups.pax,
			status: pickups.status,
			needsReview: pickups.needsReview,
			notes: pickups.notes,
			driverId: pickups.driverId,
			driver: users.name,
			contactName: bookings.contactName,
			contactPhone: bookings.contactPhone,
			activity: activities.name,
			startTime: departures.startTime,
		})
		.from(pickups)
		.innerJoin(bookings, eq(bookings.id, pickups.bookingId))
		.innerJoin(departures, eq(departures.id, bookings.departureId))
		.innerJoin(activities, eq(activities.id, departures.activityId))
		.leftJoin(users, eq(users.id, pickups.driverId))
		.where(
			and(
				gte(departures.date, from),
				lte(departures.date, to),
				eq(bookings.status, 'confirmed'),
				eq(departures.status, 'scheduled'),
				ne(pickups.status, 'cancelled'),
			),
		)
		.orderBy(asc(departures.date), asc(pickups.time), asc(pickups.location));
}

export type PickupRow = Awaited<ReturnType<typeof listPickups>>[number];

/** Confirmed bookings on a departure with their participants. Contains no money. */
export async function getManifest(db: Db, departureId: string) {
	const [bookingRows, people] = await Promise.all([
		db
			.select({
				id: bookings.id,
				contactName: bookings.contactName,
				contactPhone: bookings.contactPhone,
				pax: bookings.pax,
				notes: bookings.notes,
			})
			.from(bookings)
			.where(and(eq(bookings.departureId, departureId), eq(bookings.status, 'confirmed')))
			.orderBy(asc(bookings.contactName)),
		db
			.select({ p: participants })
			.from(participants)
			.innerJoin(bookings, eq(bookings.id, participants.bookingId))
			.where(and(eq(bookings.departureId, departureId), eq(bookings.status, 'confirmed')))
			.orderBy(asc(participants.position)),
	]);
	const peopleBy = Map.groupBy(people, ({ p }) => p.bookingId);
	return bookingRows.map((b) => ({ ...b, participants: (peopleBy.get(b.id) ?? []).map(({ p }) => p) }));
}
