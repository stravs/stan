import { expect, test } from '@playwright/test';
import { noSidewaysScroll, open, state } from './helpers';

test.describe('signed out', () => {
	test('is sent to sign in, and a wrong password is refused', async ({ page }) => {
		await page.goto('/bookings');
		await expect(page).toHaveURL(/\/login$/);
		await page.getByLabel('Email').fill('nobody@demo.test');
		await page.getByLabel('Password').fill('wrong-password');
		await page.getByRole('button', { name: 'Sign in' }).click();
		await expect(page.getByRole('alert')).toBeVisible();
		expect((await page.request.post('/_actions/bookings.updateField', { data: {} })).status()).toBe(401);
	});
});

test.describe('operations', () => {
	test.use({ storageState: state('ops') });

	test('adds a booking, participants and a pickup from the phone', async ({ page }) => {
		const name = `Test ${Date.now()}`;
		await open(page, '/');
		await page.getByRole('link', { name: '+ Add' }).click();
		await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
		await page.getByLabel('Departure').selectOption({ index: 4 });
		await page.getByLabel('Name').fill(name);
		await page.getByLabel('People').fill('2');
		await expect(page.getByLabel('Total €')).toHaveValue('70.00');
		await page.getByLabel('Pickup place').fill('First Hotel');
		await page.getByLabel(/^Pickup time/).fill('16:05');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('heading', { name })).toBeVisible();
		await expect(page.getByText('16:05 First Hotel · 2 · scheduled')).toBeVisible();

		await page.getByText('+ Add pickup').click();
		const form = page.locator('form[data-action="pickups.create"]');
		await form.getByLabel('Time').fill('16:15');
		await form.getByLabel('Pickup place').fill('Test Hotel');
		await form.getByLabel('Drop-off place').fill('Test Pizzeria');
		await form.getByRole('button', { name: 'Add pickup' }).click();
		await expect(page.getByText('16:15 Test Hotel → back to Test Pizzeria · 2 · scheduled')).toBeVisible();
	});

	test('refuses a booking over capacity until overbooking is chosen', async ({ page }) => {
		await open(page, '/bookings/new');
		await page.getByLabel('Departure').selectOption({ index: 2 });
		await page.getByLabel('Name').fill('Too Many');
		await page.getByLabel('People').fill('9');
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('alert')).toContainText('Not enough free places');
		await expect(page.getByRole('button', { name: 'Overbook anyway' })).toBeVisible();
	});

	test('keeps typed data and says so when the connection drops', async ({ page, context }) => {
		await open(page, '/bookings/new');
		await page.getByLabel('Departure').selectOption({ index: 1 });
		await page.getByLabel('Name').fill('Offline Guest');
		await context.setOffline(true);
		await page.getByRole('button', { name: 'Save' }).click();
		await expect(page.getByRole('alert')).toContainText('Not saved. No connection');
		await expect(page.getByLabel('Name')).toHaveValue('Offline Guest');
	});

	for (const path of ['/', '/calendar', '/calendar?view=month', '/bookings', '/bookings/new', '/bookings/booking-20', '/inquiries', '/transfers', '/team', '/activities', '/account'])
		test(`${path} fits the screen`, async ({ page }) => {
			await open(page, path);
			expect(await noSidewaysScroll(page)).toBe(true);
		});
});

test.describe('driver', () => {
	test.use({ storageState: state('driver') });

	test('completes and reopens a pickup', async ({ page }) => {
		await open(page, '/');
		const card = page.locator('article').first();
		await expect(card.getByRole('link', { name: 'Navigate' })).toBeVisible();
		await card.getByRole('button', { name: 'Done' }).click();
		await expect(card.getByText('✓ Done')).toBeVisible();
		await page.reload();
		await card.getByRole('button', { name: 'Undo' }).click();
		await expect(card.getByRole('button', { name: 'Done' })).toBeVisible();
	});

	test('cannot open office pages or call office actions', async ({ page }) => {
		for (const path of ['/bookings', '/bookings/export.csv', '/bookings/booking-1', '/reports', '/settings', '/transfers', '/activities', '/departures/new'])
			expect((await page.request.get(path)).status(), path).toBe(403);
		const response = await page.request.post('/_actions/bookings.updateField', { data: { id: 'booking-1', changes: { notes: 'x' } } });
		expect(response.status()).toBe(403);
	});
});

test.describe('installed app', () => {
	test.use({ storageState: state('driver') });
	test.skip(!process.env.PREVIEW, 'The service worker runs only in the built app.');

	test('shows the last Today page without a connection, until sign-out', async ({ page, context }) => {
		await page.goto('/');
		await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
		await page.reload();
		await context.setOffline(true);
		await page.reload();
		await expect(page.getByText('No connection. You see the last loaded version')).toBeVisible();
		await expect(page.locator('article').first()).toBeVisible();
	});
});

test.describe('guide', () => {
	test.use({ storageState: state('guide') });

	test('sees own departures and sizes, but no money, phone numbers or other departures', async ({ page }) => {
		await open(page, '/');
		await page.getByRole('link', { name: /Rafting Sava/ }).first().click();
		await expect(page.getByText('Shoes:')).toBeVisible();
		const html = await page.content();
		expect(html).not.toContain('€');
		expect(html).not.toContain('+386 41');
		const day = new URL((await page.locator('header a').first().getAttribute('href'))!, 'http://x').searchParams.get('date');
		expect((await page.request.get(`/departures/${day}-1000`)).status()).toBe(403);
	});
});
