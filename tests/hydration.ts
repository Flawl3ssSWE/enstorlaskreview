import type { Page } from '@playwright/test';

// A static page can finish loading before Svelte attaches its event handlers.
export async function waitForHydration(page: Page) {
	await page.locator('main[data-hydrated="true"]').waitFor({ state: 'attached' });
}
