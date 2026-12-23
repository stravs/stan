import { drizzle } from 'drizzle-orm/d1';
import { Miniflare } from 'miniflare';
import { readdirSync, readFileSync } from 'node:fs';
import type { Db } from '../src/db/client';
import * as schema from '../src/db/schema';

/** A real in-memory D1 database with all migrations applied. */
export async function testDb() {
	const mf = new Miniflare({
		workers: [
			{
				config: { name: 'test', compatibilityDate: '2026-08-04', env: { DB: { type: 'd1', id: 'test' } }, manifest: { mainModule: 'index.js', modules: { 'index.js': { type: 'esm', contents: 'export default {}' } } } },

			} as never,
		],
	});
	const d1 = await mf.getD1Database('DB');
	for (const file of readdirSync('migrations').filter((f) => f.endsWith('.sql')).sort())
		for (const statement of readFileSync(`migrations/${file}`, 'utf8').split('--> statement-breakpoint')) await d1.prepare(statement).run();
	return { db: drizzle(d1 as never, { schema }) as unknown as Db, close: () => mf.dispose() };
}

export async function seedBasics(db: Db) {
	await db.insert(schema.users).values([
		{ id: 'ops', name: 'Ops', email: 'ops@example.test', isOps: true },
		{ id: 'guide', name: 'Guide', email: 'guide@example.test', isGuide: true },
		{ id: 'driver', name: 'Driver', email: 'driver@example.test', isDriver: true },
		{ id: 'both', name: 'Both', email: 'both@example.test', isDriver: true, isGuide: true },
	]);
	await db.insert(schema.activities).values({ id: 'raft', name: 'Rafting', durationMin: 180, defaultCapacity: 8, needsName: true, needsShoeSize: true });
	await db.insert(schema.channels).values({ id: 'web', name: 'Website', commissionPct: 20 });
	await db.insert(schema.departures).values([
		{ id: 'd1', activityId: 'raft', date: '2027-07-01', startTime: '09:00', endTime: '12:00', outTime: '09:00', backTime: '11:40', capacity: 8 },
		{ id: 'd2', activityId: 'raft', date: '2027-07-01', startTime: '11:00', endTime: '14:00', outTime: '11:00', backTime: '13:40', capacity: 8 },
	]);
}
