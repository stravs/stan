/** Quotes a cell and stops spreadsheets from running customer text as a formula. */
export function csvCell(value: unknown) {
	let text = value === null || value === undefined ? '' : String(value);
	const phoneOrNumber = /^[+-]?[\d\s()./-]+$/.test(text);
	if (/^[=+\-@\t\r]/.test(text) && !phoneOrNumber) text = `'${text}`;
	return /[",\n\r;]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// The BOM makes Excel read č, š and ž correctly.
export const toCsv = (header: string[], rows: unknown[][]) => `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`;
