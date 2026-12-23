import { eq } from 'drizzle-orm';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client';
import { auditLog, bookings, departures, participants, pickups } from '../src/db/schema';
import { createBooking, getBooking, listBookings, saveParticipants, updateBooking, type BookingInput } from '../src/domain/bookings';
import { getSchedule, missingPickup, setDepartureStaff } from '../src/domain/departures';
import { assignPickup, createPickup } from '../src/domain/pickups';
import { revenueReport } from '../src/domain/reports';
import { seedBasics, testDb } from './db';

let db: Db;
const closers: (() => Promise<void>)[] = [];
beforeEach(async () => {
	const t = await testDb();
	db = t.db;
	closers.push(t.close);
	await seedBasics(db);
});
afterAll(() => Promise.all(closers.map((close) => close())));

const input = (over: Partial<BookingInput> = {}): BookingInput => ({
	status: 'confirmed',
	departureId: 'd1',
	requestedActivityId: null,
	requestedDate: null,
	contactName: 'Ana Test',
	contactPhone: '+386 40 000 000',
	contactEmail: '',
	pax: 4,
	channelId: 'web',
	totalCents: 20000,
	paidCents: 5000,
	commissionCents: null,
	notes: '',
	...over,
});
const FULL = 'Not enough free places';

describe('capacity', () => {
	it('fills a departure exactly, then rejects one more', async () => {
		await createBooking(db, 'ops', input({ pax: 8 }));
		await expect(createBooking(db, 'ops', input({ pax: 1 }))).rejects.toThrow(FULL);
		expect(await db.$count(bookings)).toBe(1);
		expect(await db.$count(auditLog)).toBe(1);
	});

	it('lets only one of two simultaneous bookings take the last places', async () => {
		const results = await Promise.allSettled([createBooking(db, 'ops', input({ pax: 5 })), createBooking(db, 'ops', input({ pax: 5 }))]);
		expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
	});

	it('ignores inquiries and cancelled bookings', async () => {
		await createBooking(db, 'ops', input({ status: 'inquiry', pax: 50 }));
		const cancelled = await createBooking(db, 'ops', input({ pax: 8 }));
		await updateBooking(db, 'ops', cancelled, { status: 'cancelled' });
		await createBooking(db, 'ops', input({ pax: 8 }));
	});

	it('checks when an inquiry is confirmed, a booking grows, or it moves', async () => {
		await createBooking(db, 'ops', input({ pax: 6 }));
		const inquiry = await createBooking(db, 'ops', input({ status: 'inquiry', departureId: null, pax: 3 }));
		await expect(updateBooking(db, 'ops', inquiry, { status: 'confirmed', departureId: 'd1' })).rejects.toThrow(FULL);
		const other = await createBooking(db, 'ops', input({ departureId: 'd2', pax: 3 }));
		await expect(updateBooking(db, 'ops', other, { departureId: 'd1' })).rejects.toThrow(FULL);
		await expect(updateBooking(db, 'ops', other, { pax: 9 })).rejects.toThrow(FULL);
		expect((await getBooking(db, other)).departureId).toBe('d2');
	});

	it('overbooks only when asked, and only for that write', async () => {
		await createBooking(db, 'ops', input({ pax: 8 }));
		const extra = await createBooking(db, 'ops', input({ pax: 2 }), true);
		await updateBooking(db, 'ops', extra, { notes: 'late arrival' });
		await updateBooking(db, 'ops', extra, { pax: 1 });
		await expect(updateBooking(db, 'ops', extra, { pax: 2 })).rejects.toThrow(FULL);
	});

	it('refuses cancelled departures and confirming without a departure', async () => {
		await db.update(departures).set({ status: 'cancelled' }).where(eq(departures.id, 'd1'));
		await expect(createBooking(db, 'ops', input(), true)).rejects.toThrow('cancelled');
		const inquiry = await createBooking(db, 'ops', input({ status: 'inquiry', departureId: null }));
		await expect(updateBooking(db, 'ops', inquiry, { status: 'confirmed' })).rejects.toThrow('Choose a departure');
	});
});

describe('booking changes', () => {
	it('calculates commission from the source unless given', async () => {
		expect((await getBooking(db, await createBooking(db, 'ops', input()))).commissionCents).toBe(4000);
		expect((await getBooking(db, await createBooking(db, 'ops', input({ commissionCents: 0 })))).commissionCents).toBe(0);
	});

	it('rejects a save based on an old version', async () => {
		const id = await createBooking(db, 'ops', input());
		await expect(updateBooking(db, 'ops', id, { notes: 'x' }, { expectedUpdatedAt: 1 })).rejects.toThrow('Someone else');
	});

	it('clears the driver and asks for a time check when moved, and cancels pickups with the booking', async () => {
		const id = await createBooking(db, 'ops', input());
		const pickup = await createPickup(db, 'ops', id, { time: '08:15', location: 'Hotel', mapsUrl: '', dropoff: '', pax: 4, notes: '' });
		await setDepartureStaff(db, 'ops', 'd1', 'driver_out', ['driver', 'both']);
		await assignPickup(db, 'ops', pickup, 'driver');
		await updateBooking(db, 'ops', id, { departureId: 'd2', pax: 3 });
		expect(await db.select().from(pickups).get()).toMatchObject({ driverId: null, needsReview: true, pax: 3 });
		await updateBooking(db, 'ops', id, { status: 'cancelled' });
		expect((await db.select().from(pickups).get())?.status).toBe('cancelled');
	});

	it('adds the pickup with the booking, or neither when the departure is full', async () => {
		const pickup = { time: '08:30', location: 'Hotel' };
		await createBooking(db, 'ops', input({ pax: 5 }), false, pickup);
		await expect(createBooking(db, 'ops', input({ pax: 5 }), false, pickup)).rejects.toThrow(FULL);
		expect(await db.select().from(pickups)).toMatchObject([{ ...pickup, pax: 5 }]);
		expect((await listBookings(db, {})).rows[0].pickup).toBe('08:30 Hotel');
	});

	it('knows who has no pickup place, unless there is a meeting point', async () => {
		await createBooking(db, 'ops', input({ pax: 5 }), false, { time: '08:30', location: 'Hotel' });
		await createBooking(db, 'ops', input({ pax: 2 }));
		const day = async () => (await getSchedule(db, '2027-07-01', '2027-07-01')).find((d) => d.id === 'd1')!;
		expect(missingPickup(await day())).toBe(2);
		await db.update(departures).set({ meetingPoint: 'Bus station' }).where(eq(departures.id, 'd1'));
		expect(await day()).toMatchObject({ withoutPickup: 2 });
		expect(missingPickup(await day())).toBe(0);
	});

	it('counts missing details and drops surplus participants', async () => {
		const id = await createBooking(db, 'ops', input());
		const person = { heightCm: null, weightKg: null, notes: '' };
		await saveParticipants(db, 'ops', id, [
			{ ...person, name: 'A', shoeSize: '42' },
			{ ...person, name: 'B', shoeSize: '' },
			{ ...person, name: 'C', shoeSize: '40' },
		]);
		expect((await listBookings(db, {})).rows[0].missing).toBe(2);
		expect((await getSchedule(db, '2027-07-01', '2027-07-01')).find((d) => d.id === 'd1')).toMatchObject({ pax: 4, missing: 2 });
		await updateBooking(db, 'ops', id, { pax: 1 });
		expect(await db.$count(participants)).toBe(1);
	});

	it('saves a large group within the D1 parameter limit', async () => {
		await db.update(departures).set({ capacity: 100 }).where(eq(departures.id, 'd1'));
		const id = await createBooking(db, 'ops', input({ pax: 60 }));
		await saveParticipants(db, 'ops', id, Array.from({ length: 60 }, (_, i) => ({ name: `P${i}`, shoeSize: '41', heightCm: 170, weightKg: 70, notes: 'n' })));
		expect(await db.$count(participants)).toBe(60);
	});
});

it('reports revenue from confirmed bookings only', async () => {
	await createBooking(db, 'ops', input());
	await createBooking(db, 'ops', input({ departureId: 'd2', totalCents: 1000, paidCents: 1000 }));
	await createBooking(db, 'ops', input({ status: 'inquiry', departureId: null }));
	expect(await revenueReport(db, '2027-07-01', '2027-07-31', 'activity')).toEqual([
		{ label: 'Rafting', bookings: 2, pax: 8, totalCents: 21000, paidCents: 6000, outstandingCents: 15000, commissionCents: 4200 },
	]);
	expect(await revenueReport(db, '2027-07-01', '2027-07-31', 'departure')).toHaveLength(2);
	expect(await revenueReport(db, '2027-08-01', '2027-08-31', 'channel')).toEqual([]);
});
