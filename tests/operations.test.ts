import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../src/db/client';
import { createBooking } from '../src/domain/bookings';
import { createDepartures, getSchedule, openStops, setDepartureStaff, stopsOf, updateDeparture } from '../src/domain/departures';
import type { User } from '../src/domain/permissions';
import { assignPickup, createPickup, setPickupStatus } from '../src/domain/pickups';
import { findConflicts, listAvailability, setAvailability } from '../src/domain/staff';
import { seedBasics, testDb } from './db';

let db: Db;
let close: () => Promise<void>;
beforeAll(async () => {
	({ db, close } = await testDb());
	await seedBasics(db);
});
afterAll(() => close());

const DAY = '2027-07-01';
const user = (id: string, role: Partial<User>): User => ({ id, name: id, email: '', phone: null, isAdmin: false, isOps: false, isGuide: false, isDriver: false, active: true, ...role });

describe('departures', () => {
	const base = { activityId: 'raft', from: '2027-06-01', to: '2027-06-30', weekdays: [6, 7], times: ['09:00', '13:00'], capacity: 8, isPrivate: false, notes: '' };

	it('creates them for the chosen weekdays and never twice', async () => {
		expect(await createDepartures(db, 'ops', base)).toHaveLength(16);
		await expect(createDepartures(db, 'ops', base)).rejects.toThrow('No new departures');
		expect(await createDepartures(db, 'ops', { ...base, times: ['09:00', '16:00'] })).toHaveLength(8);
	});

	it('plans the transfers from the activity', async () => {
		const [id] = await createDepartures(db, 'ops', { ...base, from: '2027-05-01', to: '2027-05-01', times: ['09:00'] });
		const [departure] = await getSchedule(db, '2027-05-01', '2027-05-01');
		expect(departure).toMatchObject({ id, startTime: '09:00', endTime: '12:00', outTime: '09:00', backTime: '11:40' });
	});

	it('refuses to run past midnight', async () => {
		await expect(createDepartures(db, 'ops', { ...base, times: ['22:00'] })).rejects.toThrow('midnight');
	});
});

describe('staff', () => {
	it('assigns only people with that role', async () => {
		await expect(setDepartureStaff(db, 'ops', 'd1', 'guide', ['driver'])).rejects.toThrow('not an active guide');
	});

	it('assigns drivers to each way, or both at once', async () => {
		const drivers = async () => (await getSchedule(db, DAY, DAY)).find((d) => d.id === 'd1')!.transfers.map((t) => t.drivers.map((s) => s.userId));
		await setDepartureStaff(db, 'ops', 'd1', 'driver_out', ['driver'], true);
		expect(await drivers()).toEqual([['driver'], ['driver']]);
		await setDepartureStaff(db, 'ops', 'd1', 'driver_back', ['both']);
		expect(await drivers()).toEqual([['driver'], ['both']]);
		await expect(setDepartureStaff(db, 'ops', 'd1', 'driver_out', ['guide'], true)).rejects.toThrow('not an active driver');
		await setDepartureStaff(db, 'ops', 'd1', 'driver_out', [], true);
		expect(await drivers()).toEqual([[], []]);
	});

	it('leaves a driver free between the transfers, but warns when two transfers overlap', async () => {
		await setDepartureStaff(db, 'ops', 'd1', 'driver_out', ['driver'], true); // 09:00 and 11:40
		await setDepartureStaff(db, 'ops', 'd2', 'driver_out', ['driver']); // 11:00
		const conflicts = async () => findConflicts(await getSchedule(db, DAY, DAY), []).map((c) => c.message);
		expect(await conflicts()).toEqual([]);
		await updateDeparture(db, 'ops', 'd2', { outTime: '11:30' });
		expect(await conflicts()).toEqual(['Driver: 11:40 transfer back (Rafting) overlaps 11:30 transfer there (Rafting)']);
		await updateDeparture(db, 'ops', 'd2', { outTime: '11:00' });
		for (const id of ['d1', 'd2']) await setDepartureStaff(db, 'ops', id, 'driver_out', [], true);
	});

	it('warns about overlaps and days off, but not about guiding and driving one departure', async () => {
		await setDepartureStaff(db, 'ops', 'd1', 'guide', ['both']);
		await setDepartureStaff(db, 'ops', 'd1', 'driver_out', ['both'], true);
		expect(findConflicts(await getSchedule(db, DAY, DAY), [])).toEqual([]);

		await setDepartureStaff(db, 'ops', 'd2', 'guide', ['both']);
		await setAvailability(db, 'both', DAY, false, null);
		const messages = findConflicts(await getSchedule(db, DAY, DAY), await listAvailability(db, DAY, DAY)).map((c) => c.message);
		expect(messages).toEqual(['Both is marked unavailable but has work', 'Both: 09:00 Rafting overlaps 11:00 Rafting']);
	});
});

describe('pickups', () => {
	const pickup = { time: '08:00', location: 'Hotel', mapsUrl: '', dropoff: '', pax: 2, notes: '' };
	const driver = user('driver', { isDriver: true });
	const both = user('both', { isDriver: true });
	const day = async () => (await getSchedule(db, DAY, DAY)).find((d) => d.id === 'd1')!;
	let id: string;
	beforeAll(async () => {
		const booking = await createBooking(db, 'ops', {
			status: 'confirmed', departureId: 'd1', requestedActivityId: null, requestedDate: null, contactName: 'Ana', contactPhone: '', contactEmail: '',
			pax: 2, channelId: 'web', totalCents: 0, paidCents: 0, commissionCents: null, notes: '',
		});
		id = await createPickup(db, 'ops', booking, pickup);
	});

	it('start the transfer there at the first stop', async () => {
		expect((await day()).transfers).toMatchObject([
			{ label: 'There', start: '08:00', end: '09:20', to: 'activity start' },
			{ label: 'Back', start: '11:40', end: '12:00', from: 'activity finish' },
		]);
	});

	it('are done by the drivers of the transfer, and nobody else', async () => {
		await setDepartureStaff(db, 'ops', 'd1', 'driver_out', ['driver']);
		await expect(setPickupStatus(db, both, id, 'completed')).rejects.toThrow('not assigned to you');
		await expect(setPickupStatus(db, driver, id, 'cancelled')).rejects.toThrow('not assigned to you');
		await setPickupStatus(db, driver, id, 'completed');
		await setPickupStatus(db, user('ops', { isOps: true }), id, 'scheduled');
	});

	it('can be split between two vans', async () => {
		await expect(assignPickup(db, 'ops', id, 'both')).rejects.toThrow('does not drive this transfer');
		await setDepartureStaff(db, 'ops', 'd1', 'driver_out', ['driver', 'both']);
		expect(openStops(await day())).toHaveLength(1);
		await assignPickup(db, 'ops', id, 'both');
		expect(openStops(await day())).toHaveLength(0);
		expect([stopsOf(await day(), 'driver').length, stopsOf(await day(), 'both').length]).toEqual([0, 1]);
		await expect(setPickupStatus(db, driver, id, 'completed')).rejects.toThrow('not assigned to you');

		// Taking a driver off the transfer opens their stops again.
		await setDepartureStaff(db, 'ops', 'd1', 'driver_out', ['driver']);
		expect(stopsOf(await day(), 'driver')).toMatchObject([{ driverId: null }]);
	});
});
