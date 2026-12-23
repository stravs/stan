import { and, asc, eq, gte, lte, or } from 'drizzle-orm';
import type { Db } from '../db/client';
import { availability, users } from '../db/schema';
import type { ScheduledDeparture } from './departures';

export const listStaff = (db: Db) =>
	db
		.select({ id: users.id, name: users.name, phone: users.phone, isGuide: users.isGuide, isDriver: users.isDriver })
		.from(users)
		.where(and(eq(users.active, true), or(eq(users.isGuide, true), eq(users.isDriver, true))))
		.orderBy(asc(users.name));

export const listAvailability = (db: Db, from: string, to: string) =>
	db.select().from(availability).where(and(gte(availability.date, from), lte(availability.date, to)));

export type Availability = Awaited<ReturnType<typeof listAvailability>>[number];

/** No row means "not reported". `available: null` removes the report. */
export async function setAvailability(db: Db, userId: string, date: string, available: boolean | null, note: string | null) {
	if (available === null) return db.delete(availability).where(and(eq(availability.userId, userId), eq(availability.date, date)));
	return db
		.insert(availability)
		.values({ userId, date, available, note })
		.onConflictDoUpdate({ target: [availability.userId, availability.date], set: { available, note } });
}

export type Conflict = { userId: string; name: string; date: string; message: string };

/** Overlapping work and work on days off. Warnings only; nothing is blocked. */
export function findConflicts(schedule: ScheduledDeparture[], days: Pick<Availability, 'userId' | 'date' | 'available'>[]): Conflict[] {
	type Job = { userId: string; name: string; date: string; start: string; end: string; label: string };
	const jobs: Job[] = schedule
		.filter((d) => d.status === 'scheduled')
		.flatMap((d) => [
			...d.guides.map((s) => ({ userId: s.userId, name: s.name, date: d.date, start: d.startTime, end: d.endTime, label: `${d.startTime} ${d.activity}` })),
			...d.transfers.flatMap((t) =>
				t.drivers
					// Guides who drive their own group already have that time covered.
					.filter((s) => !d.guides.some((g) => g.userId === s.userId))
					.map((s) => ({ userId: s.userId, name: s.name, date: d.date, start: t.start, end: t.end, label: `${t.start} transfer ${t.label.toLowerCase()} (${d.activity})` })),
			),
		]);

	const conflicts: Conflict[] = [];
	const off = new Set(days.filter((a) => !a.available).map((a) => `${a.userId} ${a.date}`));
	for (const [key, own] of Map.groupBy(jobs, (job) => `${job.userId} ${job.date}`)) {
		const { userId, name, date } = own[0];
		if (off.has(key)) conflicts.push({ userId, name, date, message: `${name} is marked unavailable but has work` });
		own.forEach((a, i) => {
			for (const b of own.slice(i + 1)) if (a.start < b.end && b.start < a.end) conflicts.push({ userId, name, date, message: `${name}: ${a.label} overlaps ${b.label}` });
		});
	}
	return conflicts;
}
