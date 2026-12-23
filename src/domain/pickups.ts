import { and, eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { bookings, departureStaff, pickups } from '../db/schema';
import { audit, diff } from './audit';
import { getBooking } from './bookings';
import { DomainError } from './errors';
import { canManage, type User } from './permissions';

type Pickup = typeof pickups.$inferSelect;
export type PickupInput = Pick<Pickup, 'time' | 'location' | 'mapsUrl' | 'dropoff' | 'pax' | 'notes'>;

async function getPickup(db: Db, id: string) {
	const pickup = await db.query.pickups.findFirst({ where: eq(pickups.id, id) });
	if (!pickup) throw new DomainError('NOT_FOUND', 'Pickup not found.');
	return pickup;
}

/** Whether the person drives the transfer there of the departure this booking is on. */
const drivesBooking = async (db: Db, bookingId: string, userId: string) =>
	(await db
		.select({ userId: departureStaff.userId })
		.from(departureStaff)
		.innerJoin(bookings, eq(bookings.departureId, departureStaff.departureId))
		.where(and(eq(bookings.id, bookingId), eq(departureStaff.duty, 'driver_out'), eq(departureStaff.userId, userId)))
		.get()) !== undefined;

export async function createPickup(db: Db, userId: string, bookingId: string, input: PickupInput) {
	const booking = await getBooking(db, bookingId);
	if (booking.status !== 'confirmed') throw new DomainError('BAD_REQUEST', 'Confirm the booking before adding a pickup.');
	const id = crypto.randomUUID();
	await db.batch([db.insert(pickups).values({ ...input, id, bookingId }), audit(db, userId, 'pickup', id, { created: input })]);
	return id;
}

/** Saving clears the review flag, because someone has just looked at the time. */
export async function updatePickup(db: Db, userId: string, id: string, changes: PickupInput) {
	const before = await getPickup(db, id);
	const set = { ...changes, needsReview: false };
	await db.batch([db.update(pickups).set(set).where(eq(pickups.id, id)), audit(db, userId, 'pickup', id, diff(before, set))]);
}

/** Splits stops between vans when a transfer has several drivers. */
export async function assignPickup(db: Db, userId: string, id: string, driverId: string | null) {
	const before = await getPickup(db, id);
	if (driverId && !(await drivesBooking(db, before.bookingId, driverId))) throw new DomainError('BAD_REQUEST', 'This person does not drive this transfer.');
	await db.batch([
		db.update(pickups).set({ driverId }).where(eq(pickups.id, id)),
		audit(db, userId, 'pickup', id, { driverId: [before.driverId, driverId] }),
	]);
}

/** Drivers may change only their own stops, and only between scheduled and completed. */
export async function setPickupStatus(db: Db, user: User, id: string, status: Pickup['status']) {
	const before = await getPickup(db, id);
	if (!canManage(user)) {
		const own = (before.driverId === null || before.driverId === user.id) && (await drivesBooking(db, before.bookingId, user.id));
		if (!own || before.status === 'cancelled' || status === 'cancelled') throw new DomainError('FORBIDDEN', 'This pickup is not assigned to you.');
	}
	await db.batch([
		db.update(pickups).set({ status }).where(eq(pickups.id, id)),
		audit(db, user.id, 'pickup', id, { status: [before.status, status] }),
	]);
}
