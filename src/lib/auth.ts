import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { betterAuth } from 'better-auth';
import { eq } from 'drizzle-orm';
import { env } from 'cloudflare:workers';
import { db } from '../db/client';
import { accounts, rateLimits, sessions, users, verifications } from '../db/schema';

const DAY = 60 * 60 * 24;
export const MIN_PASSWORD = 10;

export const auth = betterAuth({
	secret: env.BETTER_AUTH_SECRET,
	database: drizzleAdapter(db, {
		provider: 'sqlite',
		schema: { user: users, session: sessions, account: accounts, verification: verifications, rateLimit: rateLimits },
	}),
	// Accounts are created by an administrator on the Settings page.
	emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: MIN_PASSWORD },
	session: { expiresIn: 60 * DAY, updateAge: DAY },
	// Worker memory is not shared between instances, so limits live in the database.
	rateLimit: { enabled: true, storage: 'database' },
	advanced: { ipAddress: { ipAddressHeaders: ['cf-connecting-ip'] } },
});

/** Creates the login or replaces its password, and signs the user out everywhere. */
export async function setPassword(userId: string, password: string) {
	const ctx = await auth.$context;
	const hash = await ctx.password.hash(password);
	const existing = (await ctx.internalAdapter.findAccounts(userId)).find((a) => a.providerId === 'credential');
	if (existing) await ctx.internalAdapter.updatePassword(userId, hash);
	else await ctx.internalAdapter.linkAccount({ userId, providerId: 'credential', accountId: userId, password: hash });
	await db.delete(sessions).where(eq(sessions.userId, userId));
}
