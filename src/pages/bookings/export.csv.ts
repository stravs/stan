import type { APIRoute } from 'astro';
import { db } from '../../db/client';
import { listBookings } from '../../domain/bookings';
import { toCsv } from '../../domain/csv';
import { centsToInput, paymentStatus } from '../../lib/money';
import { filterFrom } from './_filter';

const HEADER = ['Date', 'Time', 'Activity', 'Status', 'Name', 'Phone', 'Email', 'People', 'Missing details', 'Pickup', 'Source', 'Total', 'Paid', 'Payment', 'Commission', 'Notes', 'ID'];

export const GET: APIRoute = async ({ url }) => {
	const filter = filterFrom(url.searchParams);
	const { rows, truncated } = await listBookings(db, filter);
	// A silently cut-off export is worse than none.
	if (truncated) return new Response('More than 1000 reservations. Choose a shorter period.', { status: 400 });
	const csv = toCsv(
		HEADER,
		rows.map((r) => [
			r.date,
			r.startTime,
			r.activity,
			r.status,
			r.contactName,
			r.contactPhone,
			r.contactEmail,
			r.pax,
			r.missing,
			r.pickup,
			r.channel,
			centsToInput(r.totalCents),
			centsToInput(r.paidCents),
			paymentStatus(r),
			centsToInput(r.commissionCents),
			r.notes,
			r.id,
		]),
	);
	return new Response(csv, {
		headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="reservations-${filter.from}-${filter.to}.csv"` },
	});
};
