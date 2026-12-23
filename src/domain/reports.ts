import { and, asc, eq, gte, lte, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { activities, bookings, channels, departures } from '../db/schema';

const LABELS = {
	activity: sql<string>`${activities.name}`,
	channel: sql<string>`${channels.name}`,
	departure: sql<string>`${departures.date} || ' ' || ${departures.startTime} || ' ' || ${activities.name}`,
	month: sql<string>`substr(${departures.date}, 1, 7)`,
};
export type ReportGroup = keyof typeof LABELS;
export const REPORT_GROUPS = Object.keys(LABELS) as ReportGroup[];

/** Confirmed bookings by departure date. */
export async function revenueReport(db: Db, from: string, to: string, group: ReportGroup) {
	const label = LABELS[group];
	return db
		.select({
			label,
			bookings: sql<number>`COUNT(*)`,
			pax: sql<number>`SUM(${bookings.pax})`,
			totalCents: sql<number>`SUM(${bookings.totalCents})`,
			paidCents: sql<number>`SUM(${bookings.paidCents})`,
			outstandingCents: sql<number>`SUM(MAX(${bookings.totalCents} - ${bookings.paidCents}, 0))`,
			commissionCents: sql<number>`SUM(${bookings.commissionCents})`,
		})
		.from(bookings)
		.innerJoin(departures, eq(departures.id, bookings.departureId))
		.innerJoin(activities, eq(activities.id, departures.activityId))
		.innerJoin(channels, eq(channels.id, bookings.channelId))
		.where(and(eq(bookings.status, 'confirmed'), gte(departures.date, from), lte(departures.date, to)))
		.groupBy(group === 'departure' ? departures.id : label)
		.orderBy(asc(label));
}
