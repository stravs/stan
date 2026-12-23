import { sql } from 'drizzle-orm';
import { check, index, integer, primaryKey, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

const id = () =>
	text('id')
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID());
const timestamp = (name: string) => integer(name, { mode: 'timestamp_ms' });
const now = () => new Date();
const flag = (name: string) => integer(name, { mode: 'boolean' }).notNull().default(false);

// ---------------------------------------------------------------- users & auth

export const users = sqliteTable('users', {
	id: id(),
	name: text('name').notNull(),
	email: text('email').notNull().unique(),
	emailVerified: flag('email_verified'),
	image: text('image'),
	phone: text('phone'),
	isAdmin: flag('is_admin'),
	isOps: flag('is_ops'),
	isGuide: flag('is_guide'),
	isDriver: flag('is_driver'),
	active: integer('active', { mode: 'boolean' }).notNull().default(true),
	createdAt: timestamp('created_at').notNull().$defaultFn(now),
	updatedAt: timestamp('updated_at').notNull().$defaultFn(now),
});

// The next four tables are owned by better-auth.
export const sessions = sqliteTable(
	'sessions',
	{
		id: id(),
		token: text('token').notNull().unique(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		expiresAt: timestamp('expires_at').notNull(),
		ipAddress: text('ip_address'),
		userAgent: text('user_agent'),
		createdAt: timestamp('created_at').notNull(),
		updatedAt: timestamp('updated_at').notNull(),
	},
	(t) => [index('sessions_user').on(t.userId)],
);

export const accounts = sqliteTable(
	'accounts',
	{
		id: id(),
		accountId: text('account_id').notNull(),
		providerId: text('provider_id').notNull(),
		userId: text('user_id')
			.notNull()
			.references(() => users.id, { onDelete: 'cascade' }),
		accessToken: text('access_token'),
		refreshToken: text('refresh_token'),
		idToken: text('id_token'),
		accessTokenExpiresAt: timestamp('access_token_expires_at'),
		refreshTokenExpiresAt: timestamp('refresh_token_expires_at'),
		scope: text('scope'),
		password: text('password'),
		createdAt: timestamp('created_at').notNull(),
		updatedAt: timestamp('updated_at').notNull(),
	},
	(t) => [uniqueIndex('accounts_provider').on(t.providerId, t.accountId), index('accounts_user').on(t.userId)],
);

export const verifications = sqliteTable('verifications', {
	id: id(),
	identifier: text('identifier').notNull(),
	value: text('value').notNull(),
	expiresAt: timestamp('expires_at').notNull(),
	createdAt: timestamp('created_at').notNull(),
	updatedAt: timestamp('updated_at').notNull(),
});

export const rateLimits = sqliteTable('rate_limits', {
	id: id(),
	key: text('key').notNull().unique(),
	count: integer('count').notNull(),
	lastRequest: integer('last_request').notNull(),
});

// ---------------------------------------------------------------- operations
// Operational dates ('YYYY-MM-DD') and times ('HH:MM') are Ljubljana wall-clock values.

export const availability = sqliteTable(
	'availability',
	{
		userId: text('user_id')
			.notNull()
			.references(() => users.id),
		date: text('date').notNull(),
		available: integer('available', { mode: 'boolean' }).notNull(),
		note: text('note'),
	},
	(t) => [primaryKey({ columns: [t.userId, t.date] })],
);

export const activities = sqliteTable('activities', {
	id: id(),
	name: text('name').notNull().unique(),
	durationMin: integer('duration_min').notNull(),
	defaultCapacity: integer('default_capacity').notNull(),
	defaultPriceCents: integer('default_price_cents').notNull().default(0),
	meetingPoint: text('meeting_point').notNull().default(''),
	// Every activity has a transfer from around Bled to startPlace, and from finishPlace back.
	// People without a pickup of their own join at the meeting point.
	transferMin: integer('transfer_min').notNull().default(20),
	startPlace: text('start_place').notNull().default(''),
	finishPlace: text('finish_place').notNull().default(''),
	needsName: flag('needs_name'),
	needsShoeSize: flag('needs_shoe_size'),
	needsHeight: flag('needs_height'),
	needsWeight: flag('needs_weight'),
	active: integer('active', { mode: 'boolean' }).notNull().default(true),
});

export const departures = sqliteTable(
	'departures',
	{
		id: id(),
		activityId: text('activity_id')
			.notNull()
			.references(() => activities.id),
		date: text('date').notNull(),
		startTime: text('start_time').notNull(),
		endTime: text('end_time').notNull(),
		// When the transfers leave: from Bled after the last pickup, and from the finish place.
		outTime: text('out_time').notNull(),
		backTime: text('back_time').notNull(),
		capacity: integer('capacity').notNull(),
		isPrivate: flag('is_private'),
		status: text('status', { enum: ['scheduled', 'cancelled'] })
			.notNull()
			.default('scheduled'),
		meetingPoint: text('meeting_point').notNull().default(''),
		notes: text('notes').notNull().default(''),
	},
	(t) => [
		index('departures_date').on(t.date, t.startTime),
		check('departures_capacity', sql`${t.capacity} > 0`),
		check('departures_times', sql`${t.endTime} > ${t.startTime}`),
	],
);

export const DUTIES = ['guide', 'driver_out', 'driver_back'] as const;
export type Duty = (typeof DUTIES)[number];

export const departureStaff = sqliteTable(
	'departure_staff',
	{
		departureId: text('departure_id')
			.notNull()
			.references(() => departures.id),
		userId: text('user_id')
			.notNull()
			.references(() => users.id),
		duty: text('duty', { enum: DUTIES }).notNull(),
	},
	(t) => [primaryKey({ columns: [t.departureId, t.userId, t.duty] }), index('departure_staff_user').on(t.userId)],
);

export const channels = sqliteTable('channels', {
	id: id(),
	name: text('name').notNull().unique(),
	commissionPct: integer('commission_pct').notNull().default(0),
	active: integer('active', { mode: 'boolean' }).notNull().default(true),
});

export const BOOKING_STATUSES = ['inquiry', 'confirmed', 'cancelled', 'closed'] as const;

// Capacity is enforced by triggers in migrations/0001_capacity_triggers.sql.
export const bookings = sqliteTable(
	'bookings',
	{
		id: id(),
		status: text('status', { enum: BOOKING_STATUSES }).notNull(),
		departureId: text('departure_id').references(() => departures.id),
		requestedActivityId: text('requested_activity_id').references(() => activities.id),
		requestedDate: text('requested_date'),
		contactName: text('contact_name').notNull(),
		contactPhone: text('contact_phone').notNull().default(''),
		contactEmail: text('contact_email').notNull().default(''),
		pax: integer('pax').notNull(),
		channelId: text('channel_id')
			.notNull()
			.references(() => channels.id),
		totalCents: integer('total_cents').notNull().default(0),
		paidCents: integer('paid_cents').notNull().default(0),
		commissionCents: integer('commission_cents').notNull().default(0),
		notes: text('notes').notNull().default(''),
		// Set per write, not a lasting permission: see saveBooking().
		allowOverbook: flag('allow_overbook'),
		createdAt: timestamp('created_at').notNull().$defaultFn(now),
		updatedAt: timestamp('updated_at').notNull().$defaultFn(now),
	},
	(t) => [
		index('bookings_departure').on(t.departureId),
		index('bookings_status').on(t.status, t.requestedDate),
		check('bookings_pax', sql`${t.pax} > 0`),
		check('bookings_money', sql`${t.totalCents} >= 0 AND ${t.paidCents} >= 0 AND ${t.commissionCents} >= 0`),
		check('bookings_confirmed_departure', sql`${t.status} <> 'confirmed' OR ${t.departureId} IS NOT NULL`),
	],
);

export const participants = sqliteTable(
	'participants',
	{
		id: id(),
		bookingId: text('booking_id')
			.notNull()
			.references(() => bookings.id),
		position: integer('position').notNull(),
		name: text('name').notNull().default(''),
		shoeSize: text('shoe_size').notNull().default(''),
		heightCm: integer('height_cm'),
		weightKg: integer('weight_kg'),
		notes: text('notes').notNull().default(''),
	},
	(t) => [index('participants_booking').on(t.bookingId)],
);

// Date and departure come from the booking.
export const pickups = sqliteTable(
	'pickups',
	{
		id: id(),
		bookingId: text('booking_id')
			.notNull()
			.references(() => bookings.id),
		time: text('time').notNull(),
		location: text('location').notNull(),
		mapsUrl: text('maps_url').notNull().default(''),
		// Empty means the same place as the pickup.
		dropoff: text('dropoff').notNull().default(''),
		pax: integer('pax').notNull(),
		// Which van, when the transfer has several drivers. Empty means any of them.
		driverId: text('driver_id').references(() => users.id),
		status: text('status', { enum: ['scheduled', 'completed', 'cancelled'] })
			.notNull()
			.default('scheduled'),
		// The booking moved, so the time must be checked again.
		needsReview: flag('needs_review'),
		notes: text('notes').notNull().default(''),
	},
	(t) => [
		index('pickups_booking').on(t.bookingId),
		index('pickups_driver').on(t.driverId),
		check('pickups_pax', sql`${t.pax} > 0`),
	],
);

export const auditLog = sqliteTable(
	'audit_log',
	{
		id: id(),
		at: timestamp('at').notNull().$defaultFn(now),
		userId: text('user_id').references(() => users.id),
		entity: text('entity').notNull(),
		entityId: text('entity_id').notNull(),
		changes: text('changes', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
	},
	(t) => [index('audit_entity').on(t.entity, t.entityId, t.at)],
);
