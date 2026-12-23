import { expect, test } from '@playwright/test';
import { open, state } from './helpers';

test.describe('operations', () => {
	test.use({ storageState: state('ops') });

	test('edits a cell in the reservation table', async ({ page }) => {
		const note = `note ${Date.now()}`;
		await open(page, '/bookings');
		const cell = page.getByLabel(/^Notes for/).first();
		await cell.fill(note);
		const saved = page.waitForResponse(/bookings\.updateField/);
		await cell.press('Enter');
		expect((await saved).ok()).toBe(true);
		await page.reload();
		await expect(page.getByLabel(/^Notes for/).first()).toHaveValue(note);
	});

	test('shows why a cell was not saved', async ({ page }) => {
		await open(page, '/bookings');
		const cell = page.getByLabel(/^People for/).first();
		await cell.fill('400');
		await cell.press('Enter');
		await expect(page.getByRole('alert')).toContainText('Not enough free places');
	});

	test('hides a column and remembers it', async ({ page }) => {
		await open(page, '/bookings');
		await page.getByText('Columns').click();
		await page.getByRole('checkbox', { name: 'Phone' }).uncheck();
		await expect(page.getByRole('columnheader', { name: 'Phone' })).toHaveCount(0);
		await open(page, '/bookings');
		await expect(page.getByRole('columnheader', { name: 'Phone' })).toHaveCount(0);
	});

	test('exports CSV', async ({ page }) => {
		const response = await page.request.get('/bookings/export.csv');
		expect(response.headers()['content-type']).toContain('text/csv');
		expect(await response.text()).toContain('Date,Time,Activity');
	});

	test('confirms an inquiry', async ({ page }) => {
		const name = `Inquiry ${Date.now()}`;
		await open(page, '/bookings/new?inquiry');
		await page.getByLabel('Name').fill(name);
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('heading', { name })).toBeVisible();
		await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
		await page.getByText('Confirmed', { exact: true }).click();
		await page.getByLabel('Departure').selectOption({ index: 1 });
		const saved = page.waitForResponse(/bookings\.update/);
		await page.getByRole('button', { name: 'Save' }).click();
		expect((await saved).ok()).toBe(true);
		await expect(page.getByRole('heading', { name: 'Participants' })).toBeVisible();
	});

	test('keeps the departure when only a note changes', async ({ page }) => {
		await open(page, '/bookings/booking-30');
		const departure = await page.getByLabel('Departure').inputValue();
		expect(departure).not.toBe('');
		await page.getByLabel('Notes').first().fill('only a note');
		const saved = page.waitForResponse(/bookings\.update/);
		await page.getByRole('button', { name: 'Save', exact: true }).click();
		expect((await saved).ok()).toBe(true);
		await open(page, '/bookings/booking-30');
		await expect(page.getByLabel('Departure')).toHaveValue(departure);
	});

	test('assigns a guide', async ({ page }) => {
		await open(page, '/');
		await page.getByRole('link', { name: /Lake kayaking/ }).last().click();
		await page.getByRole('checkbox', { name: 'Eva Guide' }).check();
		await page.getByRole('button', { name: 'Save guides' }).click();
		await page.waitForLoadState();
		await expect(page.getByRole('checkbox', { name: 'Eva Guide' })).toBeChecked();
	});
});

test.describe('administrator', () => {
	test.use({ storageState: state('admin') });

	test('plans transfers there and back', async ({ page }) => {
		const day = new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10);
		await open(page, `/departures/new?date=${day}`);
		await page.getByLabel('Activity').selectOption({ label: 'Rafting Sava' });
		await page.getByLabel('Start times').fill('09:00');
		await page.getByLabel('Private group').check();
		await page.getByRole('button', { name: 'Create' }).click();
		await expect(page.getByRole('article').filter({ hasText: 'Around Bled → Demo river entry, about 09:20' })).toBeVisible();
		await expect(page.getByRole('article').filter({ hasText: 'Demo river exit → Around Bled, about 12:00' })).toBeVisible();

		// Moving the start takes both transfers with it.
		await page.getByText('Edit departure').click();
		await page.getByLabel('Start', { exact: true }).fill('10:00');
		await page.getByLabel('Start', { exact: true }).blur();
		await expect(page.getByLabel('Van leaves for the way back')).toHaveValue('12:40');
		await page.getByRole('button', { name: 'Save', exact: true }).click();
		await expect(page.getByRole('article').filter({ hasText: 'Demo river exit → Around Bled, about 13:00' })).toBeVisible();

		// It needs a van once it has people.
		await open(page, `/transfers?date=${day}`);
		await expect(page.getByText('No transfers on this day')).toBeVisible();
		await page.goBack();
		await page.getByRole('link', { name: '+ Reservation' }).last().click();
		await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
		await page.getByLabel('Name').fill('Transfer Test');
		await page.getByLabel('Pickup place').fill('Transfer Hotel');
		await page.getByLabel(/^Pickup time/).fill('09:30');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('heading', { name: /Transfer Test/ })).toBeVisible();

		await open(page, `/transfers?date=${day}`);
		await expect(page.getByText('2 of 2 still need a driver')).toBeVisible();
		await expect(page.getByRole('link', { name: 'Transfer Hotel' })).toHaveCount(2); // Collected there, dropped off there.
		const there = page.locator('article').first();
		await there.getByRole('checkbox', { name: 'Tone Driver' }).check();
		await there.getByRole('button', { name: 'Save drivers' }).click();
		await expect(page.getByText('Every transfer has a driver.')).toBeVisible();
	});

	test('sees revenue, and a new user can sign in until deactivated', async ({ page, playwright, baseURL }) => {
		await open(page, '/reports');
		await expect(page.getByRole('row', { name: /^Total/ })).toContainText('€');

		const email = `new${Date.now()}@demo.test`;
		await open(page, '/settings');
		await page.getByText('+ New person').click();
		const form = page.locator('form[data-action="admin.createUser"]');
		await form.getByLabel('Name').fill('New Person');
		await form.getByLabel('Email').fill(email);
		await form.getByLabel('Password').fill('first-password');
		await form.getByLabel('Guide').check();
		await form.getByRole('button', { name: 'Save' }).click();
		await expect(page.locator(`input[value="${email}"]`)).toHaveCount(1);

		const other = await playwright.request.newContext({ baseURL, storageState: undefined, extraHTTPHeaders: { Origin: new URL(baseURL!).origin } });
		await expect(async () => {
			expect((await other.post('/api/auth/sign-in/email', { data: { email, password: 'first-password' } })).status()).toBe(200);
		}).toPass({ intervals: [4000], timeout: 20_000 });
		expect((await other.get('/', { maxRedirects: 0 })).status()).toBe(200);

		const row = page.locator('details', { has: page.locator(`input[value="${email}"]`) });
		await row.locator('summary').click();
		await row.getByLabel('Active').uncheck();
		await row.getByRole('button', { name: 'Save' }).click();
		await expect(row.getByText('Inactive')).toBeVisible();
		expect((await other.get('/', { maxRedirects: 0 })).status()).toBe(302);
	});
});
