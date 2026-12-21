import { expect, test } from '@playwright/test';

const basePath = process.env.BASE_PATH ?? '';

test('soda statistics show comparable nutrient records and linked price extremes without JavaScript', async ({
	browser
}) => {
	const context = await browser.newContext({ javaScriptEnabled: false });
	const page = await context.newPage();
	await page.goto(`http://127.0.0.1:4173${basePath}/statistik/`);
	await expect(page.getByRole('region', { name: 'Överblick', exact: true })).toContainText(
		'Recenserade produkter'
	);
	await expect(page.getByRole('heading', { name: 'Högst literpris', exact: true })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Överblick', exact: true })).toContainText(
		'Totalt spenderat'
	);
	const brands = page.getByRole('table', {
		name: 'Genomsnittliga priser och volym per krona för varje märke'
	});
	await expect(brands.getByRole('rowheader')).toHaveText(['Pripps Blå', 'Testläsk']);
	await expect(brands.getByRole('row').filter({ hasText: 'Pripps Blå' })).toContainText('–');
	await expect(page.getByText('Per förpackning', { exact: true })).toHaveCount(0);
	await expect(page.getByRole('region', { name: 'Överblick' })).toContainText('6,4 st');
	await expect(page.getByRole('region', { name: 'Med eller utan socker?' })).toContainText(
		'1 av 1'
	);
	const caffeine = page.getByRole('region', { name: 'Mest koffein', exact: true });
	await expect(caffeine).toContainText('32 mg/100 ml');
	await expect(
		caffeine.getByRole('link', { name: 'Testläsk', exact: true }).first()
	).toHaveAttribute('href', `${basePath}/testsoda/`);
	await expect(page.getByRole('region', { name: 'Mest protein' })).toContainText('6,06 g/100 ml');
	await expect(page.getByRole('region', { name: 'Mest kolhydrater' })).toContainText('0 g/100 ml');
	await expect(page.getByRole('region', { name: 'Innehållstoppen', exact: true })).toContainText(
		'Kolhydrater är inte samma sak som socker'
	);
	await context.close();
});

test('brand comparisons sort numerically and expose the current direction', async ({ page }) => {
	await page.goto('statistik/');
	const table = page.getByRole('table', {
		name: 'Genomsnittliga priser och volym per krona för varje märke'
	});
	await table.getByRole('button', { name: 'Recensioner', exact: true }).click();
	await expect(table.getByRole('rowheader')).toHaveText(['Testläsk', 'Pripps Blå']);
	await expect(
		table.getByRole('columnheader', { name: 'Recensioner', exact: true })
	).toHaveAttribute('aria-sort', 'ascending');
	await table.getByRole('button', { name: 'Recensioner', exact: true }).click();
	await expect(table.getByRole('rowheader')).toHaveText(['Pripps Blå', 'Testläsk']);
	await expect(
		table.getByRole('columnheader', { name: 'Recensioner', exact: true })
	).toHaveAttribute('aria-sort', 'descending');
});

test('statistics overview and nutrient sections fit mobile and desktop in both themes', async ({
	page
}, testInfo) => {
	await page.goto('statistik/');
	for (const width of [375, 1280]) {
		await page.setViewportSize({ width, height: 900 });
		for (const theme of ['dark', 'light']) {
			const toggle = page.getByRole('button', { name: 'Mörkt läge', exact: true });
			if ((await toggle.getAttribute('aria-pressed')) !== String(theme === 'dark'))
				await toggle.click();
			await expect(
				page.getByRole('region', { name: 'Innehållstoppen', exact: true })
			).toBeVisible();
			expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
				true
			);
			await page.screenshot({
				path: testInfo.outputPath(`statistics-${theme}-${width}.png`),
				fullPage: true
			});
		}
	}
});
