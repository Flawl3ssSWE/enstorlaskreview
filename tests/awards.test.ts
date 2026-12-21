import { expect, test } from '@playwright/test';

test('awards link to qualifying reviews and respect publication dates', async ({ page }) => {
	await page.goto('./');
	await page.getByRole('link', { name: 'Utmärkelser' }).click();
	await expect(page).toHaveTitle('Utmärkelser – En Stor Läsk Review');
	const category = page.locator('section').filter({ hasText: 'Kylskåpsklassikern' });
	await expect(category.locator('a[href$="/testsoda/"]')).toContainText('Alex');
	await expect(page.locator('a[href$="/schemalagd-testlask/"]')).toHaveCount(0);
	await page.setViewportSize({ width: 320, height: 680 });
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
	await page.clock.setFixedTime(new Date('2099-06-15T00:00:00Z'));
	await page.reload();
	await expect(category.locator('a[href$="/schemalagd-testlask/"]')).toHaveCount(1);
});
