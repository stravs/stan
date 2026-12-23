import { and, asc, desc, eq, gte, like, lte, or, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { activities, auditLog, bookings, channels, departures, participants, pickups, users } from '../db/schema';
import { audit, diff } from './audit';
import { DomainError } from './errors';

type Booking = typeof bookings.$inferSelect;
type Participant = typeof participants.$inferSelect;
type Needs = Pick<typeof activities.$inferSelect, 'needsName' | 'needsShoeSize' | 'needsHeight' | 'needsWeight'>;

export type BookingInput = {
	status: 'inquiry' | 'confirmed';
	departureId: string | null;
	requestedActivityId: string | null;
	requestedDate: string | null;
	contactName: string;
	contactPhone: string;
	contactEmail: string;
	pax: number;
	channelId: string;
	totalCents: number;
	paidCents: number;
	/** null = calculate from the channel's commission rate */
	commissionCents: number | null;
	notes: string;
};

export type ParticipantInput = Pick<Participant, 'name' | 'shoeSize' | 'heightCm' | 'weightKg' | 'notes'>;

/** Turns errors raised by the capacity triggers into messages for the user. */
export async function guardCapacity<T>(write: Promise<T>) {
	try {
		return await write;
	} catch (error) {
		const text = `${error} ${(error as Error).cause ?? ''}`;
		if (text.includes('CAPACITY_EXCEEDED')) throw new DomainError('CONFLICT', 'Not enough free places on this departure.');
		if (text.includes('DEPARTURE_CANCELLED')) throw new DomainError('CONFLICT', 'This departure is cancelled.');
		throw error;
	}
}

export async function getBooking(db: Db, id: string) {
	const booking = await db.query.bookings.findFirst({ where: eq(bookings.id, id) });
	if (!booking) throw new DomainError('NOT_FOUND', 'Booking not found.');
	return booking;
}

async function commissionFor(db: Db, input: BookingInput) {
	if (input.commissionCents !== null) return input.commissionCents;
	const channel = await db.query.channels.findFirst({ where: eq(channels.id, input.channelId) });
	return Math.round((input.totalCents * (channel?.commissionPct ?? 0)) / 100);
}

/** `pickup` adds the first stop for the whole booking in the same write. */
export async function createBooking(db: Db, userId: string, input: BookingInput, allowOverbook = false, pickup?: { time: string; location: string }) {
	const values = { ...input, id: crypto.randomUUID(), commissionCents: await commissionFor(db, input), allowOverbook };
	await guardCapacity(
		db.batch([
			db.insert(bookings).values(values),
			audit(db, userId, 'booking', values.id, { created: values }),
			...(pickup ? [db.insert(pickups).values({ ...pickup, bookingId: values.id, pax: values.pax })] : []),
		]),
	);
	return values.id;
}

/**
 * Updates any subset of fields. Moving to another departure clears pickup drivers and asks for a
 * time review. `allowOverbook` counts only for this write, so a later move is checked again.
 */
export async function updateBooking(
	db: Db,
	userId: string,
	id: string,
	changes: Partial<Omit<Booking, 'id' | 'createdAt' | 'updatedAt' | 'allowOverbook'>>,
	options: { allowOverbook?: boolean; expectedUpdatedAt?: number } = {},
) {
	const before = await getBooking(db, id);
	if (options.expectedUpdatedAt !== undefined && before.updatedAt.getTime() !== options.expectedUpdatedAt)
		throw new DomainError('CONFLICT', 'Someone else changed this booking. Reload the page and try again.');

	const changed = diff(before, changes);
	if (Object.keys(changed).length === 0) return;

	const status = changes.status ?? before.status;
	const pax = changes.pax ?? before.pax;
	const departureId = changes.departureId !== undefined ? changes.departureId : before.departureId;
	if (status === 'confirmed' && !departureId) throw new DomainError('BAD_REQUEST', 'Choose a departure before confirming.');
	const scheduled = and(eq(pickups.bookingId, id), eq(pickups.status, 'scheduled'));
	await guardCapacity(
		db.batch([
			db
				.update(bookings)
				.set({ ...changes, allowOverbook: options.allowOverbook ?? false, updatedAt: new Date() })
				.where(eq(bookings.id, id)),
			audit(db, userId, 'booking', id, changed),
			...(changed.departureId ? [db.update(pickups).set({ driverId: null, needsReview: true }).where(scheduled)] : []),
			...(changed.pax
				? [
						db.update(pickups).set({ pax }).where(and(scheduled, eq(pickups.pax, before.pax))),
						db.delete(participants).where(and(eq(participants.bookingId, id), gte(participants.position, pax))),
					]
				: []),
			...(changed.status && status !== 'confirmed' ? [db.update(pickups).set({ status: 'cancelled' }).where(scheduled)] : []),
		]),
	);
}

export async function saveParticipants(db: Db, userId: string, bookingId: string, rows: ParticipantInput[]) {
	const booking = await getBooking(db, bookingId);
	if (rows.length > booking.pax) throw new DomainError('BAD_REQUEST', 'More participants than people on the booking.');
	const values = rows.map((row, position) => ({ ...row, position, bookingId }));
	// D1 allows 100 parameters per query and each row uses 8.
	const chunks = [];
	for (let i = 0; i < values.length; i += 10) chunks.push(db.insert(participants).values(values.slice(i, i + 10)));
	await db.batch([
		db.delete(participants).where(eq(participants.bookingId, bookingId)),
		...chunks,
		// Measurements are personal data, so the log keeps only the count.
		audit(db, userId, 'booking', bookingId, { participantsSaved: rows.length }),
	]);
}

export function isComplete(needs: Needs, p: Pick<Participant, 'name' | 'shoeSize' | 'heightCm' | 'weightKg'>) {
	return (
		(!needs.needsName || p.name !== '') &&
		(!needs.needsShoeSize || p.shoeSize !== '') &&
		(!needs.needsHeight || p.heightCm !== null) &&
		(!needs.needsWeight || p.weightKg !== null)
	);
}

/** How many people on a booking still miss details the activity needs. */
export function missingCount(needs: Needs, pax: number, rows: Parameters<typeof isComplete>[1][]) {
	if (!needs.needsName && !needs.needsShoeSize && !needs.needsHeight && !needs.needsWeight) return 0;
	return Math.max(0, pax - rows.filter((row) => isComplete(needs, row)).length);
}

export type BookingFilter = {
	from?: string;
	to?: string;
	activityId?: string;
	status?: Booking['status'];
	channelId?: string;
	q?: string;
};

const LIST_LIMIT = 1000;

/** Bookings in date order. The date is the departure's, or the requested one for inquiries. */
export async function listBookings(db: Db, filter: BookingFilter) {
	const date = sql<string | null>`COALESCE(${departures.date}, ${bookings.requestedDate})`;
	// D1 limits LIKE patterns to 50 bytes.
	const term = filter.q ? `%${filter.q.replace(/[%_]/g, '').slice(0, 24)}%` : null;
	const rows = await db
		.select({
			booking: bookings,
			date,
			startTime: departures.startTime,
			departureStatus: departures.status,
			activity: activities,
			channel: channels.name,
			pickup: sql<string | null>`(SELECT group_concat(p.time || ' ' || p.location, '; ') FROM pickups p WHERE p.booking_id = ${bookings.id} AND p.status <> 'cancelled')`,
		})
		.from(bookings)
		.leftJoin(departures, eq(departures.id, bookings.departureId))
		.leftJoin(activities, eq(activities.id, sql`COALESCE(${departures.activityId}, ${bookings.requestedActivityId})`))
		.innerJoin(channels, eq(channels.id, bookings.channelId))
		.where(
			and(
				filter.from ? gte(date, filter.from) : undefined,
				filter.to ? lte(date, filter.to) : undefined,
				filter.activityId ? eq(activities.id, filter.activityId) : undefined,
				filter.status ? eq(bookings.status, filter.status) : undefined,
				filter.channelId ? eq(bookings.channelId, filter.channelId) : undefined,
				term
					? or(like(bookings.contactName, term), like(bookings.contactPhone, term), like(bookings.contactEmail, term), like(bookings.notes, term))
					: undefined,
			),
		)
		.orderBy(asc(date), asc(departures.startTime), asc(activities.name), asc(bookings.departureId), asc(bookings.createdAt))
		.limit(LIST_LIMIT + 1);

	const people = rows.length
		? await db
				.select({ p: participants })
				.from(participants)
				.innerJoin(bookings, eq(bookings.id, participants.bookingId))
				.leftJoin(departures, eq(departures.id, bookings.departureId))
				.where(and(filter.from ? gte(date, filter.from) : undefined, filter.to ? lte(date, filter.to) : undefined))
		: [];
	const byBooking = Map.groupBy(people, ({ p }) => p.bookingId);

	return {
		truncated: rows.length > LIST_LIMIT,
		rows: rows.slice(0, LIST_LIMIT).map((row) => ({
			...row.booking,
			date: row.date,
			startTime: row.startTime,
			departureStatus: row.departureStatus,
			activity: row.activity?.name ?? null,
			channel: row.channel,
			pickup: row.pickup ?? '',
			missing:
				row.activity && row.booking.status === 'confirmed'
					? missingCount(row.activity, row.booking.pax, (byBooking.get(row.booking.id) ?? []).map(({ p }) => p))
					: 0,
		})),
	};
}

export type BookingRow = Awaited<ReturnType<typeof listBookings>>['rows'][number];

export async function getBookingDetail(db: Db, id: string) {
	const booking = await getBooking(db, id);
	const [people, pickupRows, history, departure] = await Promise.all([
		db.select().from(participants).where(eq(participants.bookingId, id)).orderBy(asc(participants.position)),
		db.select().from(pickups).where(eq(pickups.bookingId, id)).orderBy(asc(pickups.time)),
		db
			.select({ at: auditLog.at, changes: auditLog.changes, user: users.name })
			.from(auditLog)
			.leftJoin(users, eq(users.id, auditLog.userId))
			.where(and(eq(auditLog.entity, 'booking'), eq(auditLog.entityId, id)))
			.orderBy(desc(auditLog.at))
			.limit(20),
		booking.departureId
			? db
					.select({ departure: departures, activity: activities })
					.from(departures)
					.innerJoin(activities, eq(activities.id, departures.activityId))
					.where(eq(departures.id, booking.departureId))
					.get()
			: undefined,
	]);
	return { booking, participants: people, pickups: pickupRows, history, departure: departure?.departure, activity: departure?.activity };
}
