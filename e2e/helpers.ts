import type { Page } from '@playwright/test';

export const state = (role: string) => `.auth/${role}.json`;

/** Interactive components work only after their script has loaded. */
export async function open(page: Page, path: string) {
	await page.goto(path);
	await page.waitForFunction(() => !document.querySelector('astro-island[ssr]'));
}

export const noSidewaysScroll = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
