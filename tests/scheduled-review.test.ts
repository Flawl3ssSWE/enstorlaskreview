import { expect, test } from '@playwright/test';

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
