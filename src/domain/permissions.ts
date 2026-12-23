import type { users } from '../db/schema';

export type User = Pick<
	typeof users.$inferSelect,
	'id' | 'name' | 'email' | 'phone' | 'isAdmin' | 'isOps' | 'isGuide' | 'isDriver' | 'active'
>;

export const canManage = (user: User) => user.isAdmin || user.isOps;
export const canSeeReports = (user: User) => user.isAdmin;

const PAGE_RULES: [prefix: string, allowed: (user: User) => boolean][] = [
	['/bookings', canManage],
	['/inquiries', canManage],
	['/activities', canManage],
	['/transfers', canManage],
	['/departures/new', canManage],
	['/reports', canSeeReports],
	['/settings', (user) => user.isAdmin],
];

/** Page-level gate. Pages open to everyone still limit their own data to the user. */
export function canOpen(user: User, path: string) {
	return PAGE_RULES.every(([prefix, allowed]) => !(path === prefix || path.startsWith(`${prefix}/`) || path.startsWith(`${prefix}.`)) || allowed(user));
}
