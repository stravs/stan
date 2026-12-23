import { describe, expect, it } from 'vitest';
import { csvCell } from '../src/domain/csv';
import { canOpen, type User } from '../src/domain/permissions';
import { addDays, addMinutes, isDate, monthRange, today, weekStart } from '../src/lib/dates';
import { parseMoney, paymentStatus } from '../src/lib/money';

const user = (role: Partial<User>): User => ({ id: 'u', name: '', email: '', phone: null, isAdmin: false, isOps: false, isGuide: false, isDriver: false, active: true, ...role });

describe('permissions', () => {
	const managerPages = ['/bookings', '/bookings/new', '/bookings/export.csv', '/inquiries', '/transfers', '/activities', '/departures/new'];
	it.each(managerPages)('%s is closed to guides and drivers', (path) => {
		expect(canOpen(user({ isGuide: true, isDriver: true }), path)).toBe(false);
		expect(canOpen(user({ isOps: true }), path)).toBe(true);
	});
	it.each(['/reports', '/settings'])('%s is for administrators only', (path) => {
		expect(canOpen(user({ isOps: true }), path)).toBe(false);
		expect(canOpen(user({ isAdmin: true }), path)).toBe(true);
	});
	it('leaves shared pages open', () => {
		for (const path of ['/', '/calendar', '/team', '/departures/abc', '/account']) expect(canOpen(user({ isGuide: true }), path)).toBe(true);
	});
});

describe('dates', () => {
	it('uses the Ljubljana day, in summer and winter', () => {
		expect(today(new Date('2027-07-01T22:30:00Z'))).toBe('2027-07-02');
		expect(today(new Date('2027-01-01T22:30:00Z'))).toBe('2027-01-01');
	});
	it('steps over clock changes and month ends', () => {
		expect(addDays('2027-03-27', 2)).toBe('2027-03-29');
		expect(monthRange('2028-02-10')).toEqual({ from: '2028-02-01', to: '2028-02-29' });
		expect(monthRange('2027-12-31')).toEqual({ from: '2027-12-01', to: '2027-12-31' });
		expect(weekStart('2027-07-04')).toBe('2027-06-28');
		expect(addMinutes('09:30', 180)).toBe('12:30');
	});
	it('rejects impossible dates', () => {
		expect(isDate('2027-02-30')).toBe(false);
		expect(isDate('nonsense')).toBe(false);
	});
});

describe('money', () => {
	it('reads commas and points', () => {
		expect([parseMoney('12,5'), parseMoney('12.50'), parseMoney('12'), parseMoney('-1'), parseMoney('1.234')]).toEqual([1250, 1250, 1200, null, null]);
	});
	it('derives payment status', () => {
		expect([0, 50, 100].map((paidCents) => paymentStatus({ totalCents: 100, paidCents }))).toEqual(['unpaid', 'partial', 'paid']);
		expect(paymentStatus({ totalCents: 0, paidCents: 0 })).toBe('no price');
	});
});

it('keeps CSV cells from running as formulas, but leaves phone numbers alone', () => {
	expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`);
	expect(csvCell('+386 40 123 456')).toBe('+386 40 123 456');
	expect(csvCell('+cmd')).toBe("'+cmd");
	expect(csvCell('a, b')).toBe('"a, b"');
});
