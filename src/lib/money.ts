export const formatMoney = (cents: number) =>
	new Intl.NumberFormat('en-IE', { style: 'currency', currency: 'EUR' }).format(cents / 100);

/** '12.50' or '12,50' to 1250. Returns null when not a valid non-negative amount. */
export function parseMoney(value: string) {
	const match = /^(\d{1,7})(?:[.,](\d{1,2}))?$/.exec(value.trim());
	return match ? Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0')) : null;
}

export const centsToInput = (cents: number) => (cents / 100).toFixed(2);

export function paymentStatus(b: { totalCents: number; paidCents: number }) {
	if (b.totalCents === 0) return 'no price';
	if (b.paidCents >= b.totalCents) return 'paid';
	return b.paidCents > 0 ? 'partial' : 'unpaid';
}
