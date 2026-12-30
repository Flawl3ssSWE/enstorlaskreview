import { waitForHydration } from './hydration';
import { expect, test } from '@playwright/test';

test('admin mode previews scheduled reviews and persists across navigation and reloads', async ({
	page
}) => {
	await page.setViewportSize({ width: 1280, height: 900 });
	await page.clock.setFixedTime(new Date('2099-06-14T21:59:30Z'));
	await page.goto('./');
	await waitForHydration(page);

	const logo = page.getByRole('button', { name: 'Växla adminläge med sju tryck' });
	const table = page.getByRole('link', { name: 'Tabell', exact: true });
	const create = page.getByRole('link', { name: 'Skapa', exact: true });
	const heading = page.getByRole('heading', { name: 'Schemalagd testläsk', exact: true });
	const card = page.getByRole('link').filter({ has: heading });
	await expect(create).toHaveCount(0);
	await expect(heading).toHaveCount(0);
	for (let press = 0; press < 6; press++) await logo.click();
	await expect(table).toHaveCount(0);
	await logo.click();
	await expect(logo).toHaveAttribute('aria-pressed', 'true');
	await expect(create).toHaveAttribute('href', /\/skapa\/$/);
	await expect(card.getByText('Opublicerad')).toBeVisible();
	const countdown = card.locator('time');
	await expect(countdown).toHaveAttribute('datetime', '2099-06-14T22:00:00.000Z');
	await expect(countdown).toHaveText('Publiceras om 30 sek');
	await page.clock.setFixedTime(new Date('2099-06-14T21:59:31Z'));
	await expect(countdown).toHaveText('Publiceras om 29 sek');

	await table.click();
	const row = page.getByRole('row').filter({ hasText: 'Schemalagd testläsk' });
	await expect(row.getByText('Opublicerad')).toBeVisible();
	await row.getByRole('link', { name: 'Schemalagd testläsk', exact: true }).click();
	await expect(heading).toBeVisible();
	await expect(page.getByText('Opublicerad')).toBeVisible();
	await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');
	await page.reload();
	await waitForHydration(page);
	await expect(logo).toHaveCount(0);
	await expect(heading).toBeVisible();

	await page.setViewportSize({ width: 320, height: 700 });
	const menu = page.getByRole('button', { name: 'Meny', exact: true });
	await menu.click();
	await expect(table).toBeVisible();
	await expect(create).toBeVisible();
	await page.keyboard.press('Escape');
	await page.getByRole('link', { name: 'Till startsidan', exact: true }).click();
	await expect(logo).toHaveAttribute('aria-pressed', 'true');
	for (let press = 0; press < 7; press++) await logo.click();
	await page.goto('schemalagd-testlask/');
	await expect(page.getByRole('heading', { name: 'Recensionen är planerad' })).toBeVisible();
	await page.goto('./');
	await waitForHydration(page);
	await expect(logo).toHaveAttribute('aria-pressed', 'false');
	await menu.click();
	await expect(table).toHaveCount(0);
	await expect(create).toHaveCount(0);
});

test('a review appears at Swedish midnight while static feeds wait for a build', async ({
	page,
	request
}) => {
	const slug = 'schemalagd-testlask';
	const name = 'Schemalagd testläsk';
	await page.clock.setFixedTime(new Date('2099-06-14T21:59:59Z'));
	await page.goto('./');
	await expect(page.getByRole('heading', { name: 'Testläsk', exact: true }).first()).toBeVisible();
	await expect(page.getByRole('heading', { name })).toHaveCount(0);
	await page.goto('testsoda/');
	await expect(page.locator(`a[href$="/${slug}/"]`)).toHaveCount(0);
	await page.goto(`${slug}/`);
	await waitForHydration(page);
	await expect(page.getByRole('heading', { name: 'Recensionen är planerad' })).toBeVisible();
	await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex, follow');

	await page.clock.setFixedTime(new Date('2099-06-14T22:00:00Z'));
	await page.evaluate(() => window.dispatchEvent(new Event('focus')));
	await expect(page.getByRole('heading', { name })).toBeVisible();
	await expect(page.getByText('Publicerad 15 juni 2099')).toBeVisible();
	await page.goto('testsoda/');
	await expect(page.locator(`a[href$="/${slug}/"]`)).toBeVisible();
	await page.goto('./');
	await expect(
		page
			.locator('main a')
			.filter({ has: page.getByRole('heading', { level: 2 }) })
			.first()
	).toContainText(name);
	await page.goto('table/');
	await expect(page.getByRole('link', { name, exact: true })).toBeVisible();
	await page.goto('statistik/');
	await expect(page.getByText(/7 publicerade recensioner/)).toBeVisible();
	for (const path of ['rss.xml', 'sitemap.xml'])
		expect(await (await request.get(path)).text()).not.toContain(slug);
});
