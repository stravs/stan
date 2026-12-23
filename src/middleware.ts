import { defineMiddleware } from 'astro:middleware';
import { eq } from 'drizzle-orm';
import { db } from './db/client';
import { users } from './db/schema';
import { canOpen } from './domain/permissions';
import { DomainError } from './domain/errors';
import { auth } from './lib/auth';

const PUBLIC = /^\/(login$|api\/auth\/|_astro\/|_image)/;

export const onRequest = defineMiddleware(async (context, next) => {
	const path = context.url.pathname.replace(/(.)\/$/, '$1');
	if (PUBLIC.test(path)) return next();

	const session = await auth.api.getSession({ headers: context.request.headers });
	// Read the user fresh, so role changes and deactivation apply at once.
	const user = session && (await db.query.users.findFirst({ where: eq(users.id, session.user.id) }));
	if (!user?.active) {
		if (path.startsWith('/_actions/')) return Response.json({ type: 'AstroActionError', code: 'UNAUTHORIZED', status: 401, message: 'Your session has ended. Sign in again.' }, { status: 401 });
		return context.redirect('/login');
	}
	context.locals.user = user;

	if (!canOpen(user, path)) return new Response('You do not have access to this page.', { status: 403 });

	try {
		const response = await next();
		response.headers.set('Cache-Control', 'private, no-store');
		return response;
	} catch (error) {
		if (error instanceof DomainError) return new Response(error.message, { status: error.code === 'NOT_FOUND' ? 404 : 403 });
		throw error;
	}
});
