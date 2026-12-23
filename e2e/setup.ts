import { expect, test as setup } from '@playwright/test';

const state = (role: string) => `.auth/${role}.json`;

setup.setTimeout(40_000);

for (const role of ['admin', 'ops', 'guide', 'driver']) {
	setup(`sign in as ${role}`, async ({ page }) => {
		// Sign-in is limited to 3 tries in 10 seconds, so wait and retry when the limit hits.
		await expect(async () => {
			const response = await page.request.post('/api/auth/sign-in/email', { data: { email: `${role}@demo.test`, password: 'demo-password' }, headers: { Origin: new URL(setup.info().project.use.baseURL!).origin } });
			expect(response.status()).toBe(200);
		}).toPass({ intervals: [4000], timeout: 25_000 });
		await page.context().storageState({ path: state(role) });
	});
}
