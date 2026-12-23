import { defineConfig, devices } from '@playwright/test';

// Uses the local demo data: run "npm run seed" first. The tests add bookings to it.
const baseURL = process.env.BASE_URL ?? 'http://localhost:4350';

export default defineConfig({
	testDir: 'e2e',
	use: { baseURL, trace: 'retain-on-failure' },
	webServer: process.env.BASE_URL ? undefined : { command: 'npx astro dev --port 4350', url: `${baseURL}/login`, reuseExistingServer: true },
	projects: [
		{ name: 'setup', testMatch: 'setup.ts' },
		{ name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: 'mobile.spec.ts', dependencies: ['setup'] },
		{ name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }, testMatch: 'desktop.spec.ts', dependencies: ['setup'] },
	],
});
