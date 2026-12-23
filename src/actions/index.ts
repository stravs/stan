import type { ActionAPIContext } from 'astro:actions';
import { ActionError, defineAction } from 'astro:actions';
import { and, eq, ne } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/client';
import { activities, channels, DUTIES, users } from '../db/schema';
import { audit } from '../domain/audit';
import { createBooking, saveParticipants, updateBooking } from '../domain/bookings';
import { createDepartures, getSchedule, setDepartureStaff, updateDeparture } from '../domain/departures';
import { DomainError } from '../domain/errors';
import { canManage, type User } from '../domain/permissions';
import { assignPickup, createPickup, setPickupStatus, updatePickup } from '../domain/pickups';
import { setAvailability } from '../domain/staff';
import { auth, MIN_PASSWORD, setPassword } from '../lib/auth';
import { isDate } from '../lib/dates';
import { parseMoney } from '../lib/money';

// ---------------------------------------------------------------- helpers

/** Actions are public endpoints, so each one states who may call it. */
function action<S extends z.ZodType, R>(allowed: (user: User) => boolean, input: S, run: (input: z.output<S>, user: User) => Promise<R>) {
	return defineAction({
		input,
		handler: (async (data: z.output<S>, context: ActionAPIContext) => {
			const { user } = context.locals;
			if (!user) throw new ActionError({ code: 'UNAUTHORIZED', message: 'Your session has ended. Sign in again.' });
			if (!allowed(user)) throw new ActionError({ code: 'FORBIDDEN', message: 'You are not allowed to do this.' });
			try {
				return await run(data, user);
			} catch (error) {
				if (error instanceof DomainError) throw new ActionError({ code: error.code, message: error.message });
				throw error;
			}
		}) as any,
	});
}

const anyone = () => true;
const adminOnly = (user: User) => user.isAdmin;

const emptyToNull = (value: unknown) => (value === '' || value === undefined ? null : value);
const id = z.string().min(1).max(64);
const optionalId = z.preprocess(emptyToNull, id.nullable());
const text = (max: number) => z.string().trim().max(max);
const required = (label: string, max = 200) => z.string().trim().min(1, `${label} is required.`).max(max);
const int = (min: number, max: number) => z.coerce.number().int().min(min).max(max);
const optionalInt = (min: number, max: number) => z.preprocess(emptyToNull, z.coerce.number().int().min(min).max(max).nullable());
const date = z.string().refine(isDate, 'Enter a valid date.');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Enter a time as HH:MM.');
const money = z.string().transform((value, ctx) => {
	const cents = parseMoney(value === '' ? '0' : value);
	if (cents === null) ctx.addIssue({ code: 'custom', message: 'Enter an amount like 120.00.' });
	return cents ?? 0;
});
const mapsUrl = z
	.string()
	.trim()
	.max(500)
	.refine((value) => value === '' || /^https:\/\//.test(value), 'The map link must start with https://');

// ---------------------------------------------------------------- inputs

const bookingFields = {
	contactName: required('Name'),
	contactPhone: text(40),
	contactEmail: z.union([z.literal(''), z.email('Enter a valid email.')]),
	pax: int(1, 500),
	channelId: id,
	totalCents: money,
	paidCents: money,
	notes: text(2000),
};

const bookingInput = z
	.object({
		...bookingFields,
		status: z.enum(['inquiry', 'confirmed']),
		departureId: optionalId,
		requestedActivityId: optionalId,
		requestedDate: z.preprocess(emptyToNull, date.nullable()),
		commissionCents: z.union([z.literal('').transform(() => null), money]),
		allowOverbook: z.boolean().default(false),
		// New bookings only. Later changes go through the pickup forms.
		pickupPlace: text(200).default(''),
		pickupTime: z.union([z.literal(''), time]).default(''),
	})
	.refine((b) => !b.pickupPlace === !b.pickupTime, { message: 'Enter both the pickup place and time.', path: ['pickupTime'] })
	.refine((b) => b.status === 'inquiry' || b.departureId, { message: 'Choose a departure.', path: ['departureId'] });

const pickupInput = z.object({
	time,
	location: required('Location'),
	mapsUrl,
	dropoff: text(200),
	pax: int(1, 500),
	notes: text(1000),
});

const userInput = z.object({
	name: required('Name'),
	email: z.email('Enter a valid email.').transform((value) => value.toLowerCase()),
	phone: text(40),
	isAdmin: z.boolean(),
	isOps: z.boolean(),
	isGuide: z.boolean(),
	isDriver: z.boolean(),
});
const password = z.string().min(MIN_PASSWORD, `Use at least ${MIN_PASSWORD} characters.`).max(128);

async function ensureFree(taken: Promise<unknown>, message: string) {
	if (await taken) throw new DomainError('CONFLICT', message);
}

// ---------------------------------------------------------------- actions

export const server = {
	bookings: {
		create: action(canManage, bookingInput, async ({ allowOverbook, pickupPlace, pickupTime, ...input }, user) => ({
			id: await createBooking(
				db,
				user.id,
				input,
				allowOverbook,
				pickupPlace && input.status === 'confirmed' ? { location: pickupPlace, time: pickupTime } : undefined,
			),
		})),
		update: action(
			canManage,
			z.object({ id, expectedUpdatedAt: z.number(), booking: bookingInput }),
			async ({ id, expectedUpdatedAt, booking: { allowOverbook, commissionCents, pickupPlace: _place, pickupTime: _time, ...changes } }, user) => {
				await updateBooking(
					db,
					user.id,
					id,
					{ ...changes, ...(commissionCents === null ? {} : { commissionCents }) },
					{ allowOverbook, expectedUpdatedAt },
				);
				return { id };
			},
		),
		/** One cell of the reservation table. */
		updateField: action(
			canManage,
			z.object({ id, changes: z.object(bookingFields).partial().strict() }),
			({ id, changes }, user) => updateBooking(db, user.id, id, changes),
		),
		setStatus: action(canManage, z.object({ id, status: z.enum(['inquiry', 'confirmed', 'cancelled', 'closed']) }), ({ id, status }, user) =>
			updateBooking(db, user.id, id, { status }),
		),
		saveParticipants: action(
			canManage,
			z.object({
				id,
				participants: z
					.array(
						z.object({
							name: text(200),
							shoeSize: text(10),
							heightCm: optionalInt(50, 250),
							weightKg: optionalInt(5, 300),
							notes: text(500),
						}),
					)
					.max(500),
			}),
			({ id, participants }, user) => saveParticipants(db, user.id, id, participants),
		),
	},

	departures: {
		create: action(
			canManage,
			z
				.object({
					activityId: id,
					from: date,
					to: z.union([z.literal(''), date]),
					weekdays: z.array(int(1, 7)),
					times: z
						.string()
						.transform((value) => value.split(/[\s,]+/).filter(Boolean).map((t) => t.padStart(5, '0')))
						.pipe(z.array(time).min(1, 'Enter at least one time.').max(20)),
					capacity: int(1, 1000),
					isPrivate: z.boolean(),
					notes: text(2000),
				})
				.transform((d) => ({ ...d, to: d.to || d.from, weekdays: d.weekdays.length ? d.weekdays : [1, 2, 3, 4, 5, 6, 7] }))
				.refine((d) => d.to >= d.from && Date.parse(d.to) - Date.parse(d.from) <= 366 * 864e5, 'The end date must be after the start date, within a year.'),
			async (input, user) => {
				const ids = await createDepartures(db, user.id, input);
				return { next: ids.length === 1 ? `/departures/${ids[0]}` : `/calendar?view=week&date=${input.from}` };
			},
		),
		update: action(
			canManage,
			z
				.object({ id, date, startTime: time, endTime: time, outTime: time, backTime: time, capacity: int(1, 1000), isPrivate: z.boolean(), meetingPoint: text(300), notes: text(2000) })
				.refine((d) => d.endTime > d.startTime, 'The end time must be after the start time.')
				.refine((d) => d.backTime > d.outTime, 'The transfer back must leave after the transfer there.'),
			({ id, ...changes }, user) => updateDeparture(db, user.id, id, changes),
		),
		setStatus: action(canManage, z.object({ id, status: z.enum(['scheduled', 'cancelled']) }), ({ id, status }, user) =>
			updateDeparture(db, user.id, id, { status }),
		),
		setStaff: action(
			canManage,
			z.object({ id, duty: z.enum(DUTIES), staffIds: z.array(id).max(50), alsoBack: z.boolean().default(false) }),
			({ id, duty, staffIds, alsoBack }, user) => setDepartureStaff(db, user.id, id, duty, staffIds, alsoBack),
		),
		/** Choices for the booking form. */
		forDate: action(canManage, z.object({ date }), async ({ date }) =>
			(await getSchedule(db, date, date))
				.filter((d) => d.status === 'scheduled')
				.map((d) => ({ id: d.id, activityId: d.activityId, activity: d.activity, startTime: d.startTime, outTime: d.outTime, isPrivate: d.isPrivate, free: d.capacity - d.pax })),
		),
	},

	pickups: {
		create: action(canManage, pickupInput.extend({ bookingId: id }), ({ bookingId, ...input }, user) => createPickup(db, user.id, bookingId, input)),
		update: action(canManage, pickupInput.extend({ id }), ({ id, ...changes }, user) => updatePickup(db, user.id, id, changes)),
		assign: action(canManage, z.object({ id, driverId: optionalId }), ({ id, driverId }, user) => assignPickup(db, user.id, id, driverId)),
		setStatus: action(anyone, z.object({ id, status: z.enum(['scheduled', 'completed', 'cancelled']) }), ({ id, status }, user) =>
			setPickupStatus(db, user, id, status),
		),
	},

	availability: {
		set: action(
			anyone,
			z.object({ userId: id, date, state: z.enum(['available', 'unavailable', 'unknown']), note: text(200).default('') }),
			async ({ userId, date, state, note }, user) => {
				if (userId !== user.id && !canManage(user)) throw new DomainError('FORBIDDEN', 'You can only change your own availability.');
				await setAvailability(db, userId, date, state === 'unknown' ? null : state === 'available', note || null);
			},
		),
	},

	activities: {
		save: action(
			canManage,
			z.object({
				id: optionalId,
				name: required('Name'),
				durationMin: int(5, 1200),
				transferMin: int(1, 300),
				startPlace: text(300),
				finishPlace: text(300),
				defaultCapacity: int(1, 1000),
				defaultPriceCents: money,
				meetingPoint: text(300),
				needsName: z.boolean(),
				needsShoeSize: z.boolean(),
				needsHeight: z.boolean(),
				needsWeight: z.boolean(),
				active: z.boolean(),
			}).refine((a) => a.durationMin > 2 * a.transferMin, 'The duration must be longer than both transfers together.'),
			async ({ id, ...values }, user) => {
				await ensureFree(
					db.query.activities.findFirst({ where: and(eq(activities.name, values.name), ne(activities.id, id ?? '')) }),
					'An activity with this name already exists.',
				);
				const key = id ?? crypto.randomUUID();
				await db.batch([
					id ? db.update(activities).set(values).where(eq(activities.id, id)) : db.insert(activities).values({ ...values, id: key }),
					audit(db, user.id, 'activity', key, values),
				]);
			},
		),
	},

	admin: {
		saveChannel: action(
			adminOnly,
			z.object({ id: optionalId, name: required('Name'), commissionPct: int(0, 100), active: z.boolean() }),
			async ({ id, ...values }, user) => {
				await ensureFree(
					db.query.channels.findFirst({ where: and(eq(channels.name, values.name), ne(channels.id, id ?? '')) }),
					'A booking source with this name already exists.',
				);
				const key = id ?? crypto.randomUUID();
				await db.batch([
					id ? db.update(channels).set(values).where(eq(channels.id, id)) : db.insert(channels).values({ ...values, id: key }),
					audit(db, user.id, 'channel', key, values),
				]);
			},
		),
		createUser: action(adminOnly, userInput.extend({ password }), async ({ password, ...values }, user) => {
			await ensureFree(db.query.users.findFirst({ where: eq(users.email, values.email) }), 'A user with this email already exists.');
			const id = crypto.randomUUID();
			await db.batch([db.insert(users).values({ ...values, id }), audit(db, user.id, 'user', id, { created: true })]);
			await setPassword(id, password);
		}),
		updateUser: action(
			adminOnly,
			userInput.extend({ id, active: z.boolean(), password: z.union([z.literal(''), password]) }),
			async ({ id, password, ...values }, user) => {
				if (id === user.id && (!values.isAdmin || !values.active)) throw new DomainError('BAD_REQUEST', 'You cannot remove your own admin access.');
				await ensureFree(db.query.users.findFirst({ where: and(eq(users.email, values.email), ne(users.id, id)) }), 'A user with this email already exists.');
				await db.batch([
					db.update(users).set({ ...values, updatedAt: new Date() }).where(eq(users.id, id)),
					audit(db, user.id, 'user', id, { ...values, passwordReset: password !== '' }),
				]);
				if (password) await setPassword(id, password);
			},
		),
	},

	account: {
		changePassword: defineAction({
			input: z.object({ currentPassword: z.string().max(128), newPassword: password }),
			handler: async (body, context) => {
				try {
					await auth.api.changePassword({ body, headers: context.request.headers });
				} catch {
					throw new ActionError({ code: 'BAD_REQUEST', message: 'The current password is not correct.' });
				}
			},
		}),
	},
};
