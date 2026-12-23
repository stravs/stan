// Dates are 'YYYY-MM-DD' strings and times 'HH:MM' strings, both in Ljubljana time.
const TZ = 'Europe/Ljubljana';

export const today = (now = new Date()) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ, dateStyle: 'short' }).format(now);

export const timeNow = (now = new Date()) =>
	new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(now);

export const isDate = (value: unknown): value is string =>
	typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && toIso(new Date(`${value}T00:00:00Z`)) === value;

/** The date from a query string, or `fallback` when missing or malformed. */
export const dateParam = (value: string | null, fallback = today()) => (isDate(value) ? value : fallback);

const toIso = (d: Date) => (Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10));

export function addDays(date: string, days: number) {
	const d = new Date(`${date}T00:00:00Z`);
	d.setUTCDate(d.getUTCDate() + days);
	return toIso(d);
}

/** 1 = Monday … 7 = Sunday */
export const weekday = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay() || 7;

export const weekStart = (date: string) => addDays(date, 1 - weekday(date));

export function monthRange(date: string) {
	const from = `${date.slice(0, 7)}-01`;
	const next = addDays(from, 32).slice(0, 7);
	return { from, to: addDays(`${next}-01`, -1) };
}

export function dateRange(from: string, to: string) {
	const days: string[] = [];
	for (let d = from; d <= to; d = addDays(d, 1)) days.push(d);
	return days;
}

export const formatDate = (date: string, options: Intl.DateTimeFormatOptions = { weekday: 'short', day: 'numeric', month: 'short' }) =>
	new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`));

export const formatTimestamp = (d: Date) =>
	new Intl.DateTimeFormat('en-GB', { timeZone: TZ, dateStyle: 'medium', timeStyle: 'short' }).format(d);

export function addMinutes(time: string, minutes: number) {
	const [h, m] = time.split(':').map(Number);
	const total = h * 60 + m + minutes;
	return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
