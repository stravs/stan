import type { Db } from '../db/client';
import { auditLog } from '../db/schema';

/** Returns a statement, so it can run in the same batch as the change it records. */
export const audit = (db: Db, userId: string, entity: string, entityId: string, changes: Record<string, unknown>) =>
	db.insert(auditLog).values({ userId, entity, entityId, changes });

/** Changed fields as { field: [before, after] }. */
export function diff(before: Record<string, unknown>, after: Record<string, unknown>) {
	return Object.fromEntries(
		Object.entries(after)
			.filter(([key, value]) => value !== undefined && before[key] !== value)
			.map(([key, value]) => [key, [before[key], value]]),
	);
}
