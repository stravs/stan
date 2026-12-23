// Replaces all data in the LOCAL development database with made-up demo data.
// Stop the dev server first. Usage: npm run seed
import { hashPassword } from 'better-auth/crypto';
import { globSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { addDays, addMinutes, today } from '../src/lib/dates.ts';

const files = globSync('.cloudflare/state/**/d1/**/*.sqlite').filter((f) => !f.endsWith('metadata.sqlite'));
if (files.length !== 1) throw new Error(`Expected one local database, found ${files.length}. Run "npm run db:migrate" first.`);
const db = new DatabaseSync(files[0]);

const insert = (table: string, row: Record<string, string | number | null>) =>
	db.prepare(`INSERT INTO ${table} (${Object.keys(row).join(', ')}) VALUES (${Object.keys(row).map(() => '?').join(', ')})`).run(...Object.values(row));
const now = Date.now();
const password = await hashPassword('demo-password');

db.exec('BEGIN');
for (const table of ['audit_log', 'pickups', 'participants', 'bookings', 'departure_staff', 'departures', 'availability', 'channels', 'activities', 'rate_limits', 'verifications', 'sessions', 'accounts', 'users'])
	db.exec(`DELETE FROM ${table}`);

const people: [id: string, name: string, roles: string[]][] = [
	['admin', 'Maja Admin', ['is_admin']],
	['ops', 'Luka Office', ['is_ops']],
	['guide', 'Nejc Guide', ['is_guide']],
	['guide2', 'Eva Guide', ['is_guide']],
	['driver', 'Tone Driver', ['is_driver']],
	['both', 'Sara Both', ['is_guide', 'is_driver']],
];
people.forEach(([id, name, roles], i) => {
	insert('users', { id, name, email: `${id}@demo.test`, phone: `+386 40 000 00${i}`, email_verified: 0, active: 1, created_at: now, updated_at: now, ...Object.fromEntries(roles.map((r) => [r, 1])) });
	insert('accounts', { id: `account-${id}`, account_id: id, provider_id: 'credential', user_id: id, password, created_at: now, updated_at: now });
});

const activities: ({ id: string; name: string; duration_min: number; default_capacity: number; default_price_cents: number } & Record<string, string | number>)[] = [
	{ id: 'raft', name: 'Rafting Sava', duration_min: 180, transfer_min: 20, start_place: 'Demo river entry', finish_place: 'Demo river exit', default_capacity: 16, default_price_cents: 4500, needs_shoe_size: 1, needs_name: 1 },
	{ id: 'canyon', name: 'Canyoning', duration_min: 210, transfer_min: 25, start_place: 'Demo canyon car park', finish_place: 'Demo canyon car park', default_capacity: 8, default_price_cents: 7500, needs_shoe_size: 1, needs_height: 1, needs_weight: 1, needs_name: 1 },
	{ id: 'kayak', name: 'Lake kayaking', duration_min: 120, transfer_min: 10, start_place: 'Demo lake beach', finish_place: 'Demo lake beach', default_capacity: 10, default_price_cents: 3500 },
];
// Canyoning has no meeting point, so everyone there needs a pickup place.
const meetingPoint = (activity: string) => (activity === 'canyon' ? '' : 'Demo bus station, Bled');
for (const a of activities) insert('activities', { needs_height: 0, needs_weight: 0, needs_shoe_size: 0, needs_name: 0, ...a, meeting_point: meetingPoint(a.id), active: 1 });
for (const [id, name, commission_pct] of [['web', 'Website', 0], ['phone', 'Phone', 0], ['gyg', 'GetYourGuide', 25], ['viator', 'Viator', 25], ['hotel', 'Demo Hotel', 10]] as const)
	insert('channels', { id, name, commission_pct, active: 1 });

const names = ['Ana Kovač', 'Tom Becker', 'Julia Rossi', 'Peter Novak', 'Emma Clark', 'Žiga Zupan', 'Marie Dubois', 'Jan de Vries'];
const channels = ['web', 'phone', 'gyg', 'viator', 'hotel'];
let n = 0;
for (let offset = -7; offset <= 21; offset++) {
	const date = addDays(today(), offset);
	for (const [activity, start] of [['raft', '09:00'], ['canyon', '10:00'], ['raft', '14:00'], ['kayak', '17:00']] as const) {
		const a = activities.find((x) => x.id === activity)!;
		const departure = `${date}-${start.replace(':', '')}`;
		insert('departures', { id: departure, activity_id: activity, date, start_time: start, end_time: addMinutes(start, a.duration_min), out_time: start, back_time: addMinutes(start, a.duration_min - Number(a.transfer_min)), capacity: a.default_capacity, meeting_point: meetingPoint(activity) });
		if (start === '09:00') insert('departure_staff', { departure_id: departure, user_id: 'guide', duty: 'guide' });
		// The 14:00 rafting has nobody for the way back on every other day, so there is something to fix.
		const driver = start === '10:00' ? 'both' : 'driver';
		insert('departure_staff', { departure_id: departure, user_id: driver, duty: 'driver_out' });
		if (start === '09:00' && offset % 2 === 0) insert('departure_staff', { departure_id: departure, user_id: 'both', duty: 'driver_out' });
		if (start !== '14:00' || offset % 2) insert('departure_staff', { departure_id: departure, user_id: driver, duty: 'driver_back' });
		if (start === '10:00') insert('departure_staff', { departure_id: departure, user_id: 'both', duty: 'guide' });
		if (start === '14:00' && offset % 2) insert('departure_staff', { departure_id: departure, user_id: 'guide2', duty: 'guide' });
		for (let i = 0; i < 2; i++) {
			n++;
			const pax = 2 + (n % 3);
			const total = pax * a.default_price_cents;
			const id = `booking-${n}`;
			insert('bookings', {
				id, status: 'confirmed', departure_id: departure, contact_name: names[n % names.length], contact_phone: n % 7 ? `+386 41 000 ${String(n).padStart(3, '0')}` : '',
				pax, channel_id: channels[n % 5], total_cents: total, paid_cents: [total, 0, total / 2][n % 3], commission_cents: ['gyg', 'viator'].includes(channels[n % 5]) ? total / 4 : 0, created_at: now, updated_at: now,
			});
			for (let p = 0; p < pax - (n % 2); p++)
				insert('participants', { id: `${id}-${p}`, booking_id: id, position: p, name: `${names[(n + p) % names.length].split(' ')[0]} Demo`, shoe_size: String(37 + ((n + p) % 9)), height_cm: 160 + ((n * 7 + p) % 35), weight_kg: 55 + ((n * 5 + p) % 40) });
			if (i === 0 || (activity === 'canyon' && offset % 3))
				insert('pickups', { id: `pickup-${n}`, booking_id: id, time: addMinutes(start, i ? -25 : -35), location: i ? 'Demo Camping, Zaka' : 'Demo Hotel, Bled', dropoff: n % 4 ? '' : 'Demo Pizzeria, Bled', pax });
		}
	}
}
insert('bookings', { id: 'inquiry-1', status: 'inquiry', requested_activity_id: 'raft', requested_date: addDays(today(), 5), contact_name: 'Demo Company', contact_email: 'group@demo.test', pax: 24, channel_id: 'phone', notes: 'Team building, wants a private group', created_at: now, updated_at: now });
insert('availability', { user_id: 'guide2', date: addDays(today(), 1), available: 0, note: null });
db.exec('COMMIT');
console.log(`Seeded ${n} bookings. Sign in as admin@demo.test, ops@, guide@, driver@ or both@demo.test with "demo-password".`);
