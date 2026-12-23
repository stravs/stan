import { BOOKING_STATUSES } from '../../db/schema';
import type { BookingFilter } from '../../domain/bookings';
import { addDays, dateParam, today } from '../../lib/dates';

/** Shared by the reservation page and its CSV export, so both show the same rows. */
export function filterFrom(params: URLSearchParams): BookingFilter & { from: string; to: string } {
	const from = dateParam(params.get('from'), today());
	return {
		from,
		to: dateParam(params.get('to'), addDays(from, 30)),
		activityId: params.get('activity') || undefined,
		status: BOOKING_STATUSES.find((s) => s === params.get('status')),
		channelId: params.get('channel') || undefined,
		q: params.get('q')?.trim() || undefined,
	};
}
