import { waitForHydration } from './hydration';
import { openEditorTools } from './review-editor-helpers';
import { expect, test } from '@playwright/test';

test('rating help opens on hover and keyboard focus and dismisses with Escape', async ({
	page
}) => {
	await page.goto('testsoda/');
	await waitForHydration(page);
	const help = page.getByRole('button', { name: 'Om sötma', exact: true });
	const tooltip = page.getByRole('tooltip').filter({ hasText: 'Hur söt är läsken?' });
	await expect(tooltip).toBeHidden();
	await help.hover();
	await expect(tooltip).toBeVisible();
	await expect(tooltip).toContainText('Sötmabalans:');
	await page.mouse.move(0, 0);
	await expect(tooltip).toBeHidden();
	await help.focus();
	await expect(tooltip).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(tooltip).toBeHidden();
	await expect(help).toHaveAttribute('aria-expanded', 'false');
});

test('help fits the mobile viewport and dismisses when tapping outside', async ({ page }) => {
	await page.setViewportSize({ width: 375, height: 812 });
	await page.goto('testsoda/');
	await waitForHydration(page);
	await page.getByRole('button', { name: 'Om sötma', exact: true }).click();
	const tooltip = page.getByRole('tooltip').filter({ hasText: 'Hur söt är läsken?' });
	await expect(tooltip).toBeVisible();
	const bounds = (await tooltip.boundingBox())!;
	expect(bounds.x).toBeGreaterThanOrEqual(0);
	expect(bounds.x + bounds.width).toBeLessThanOrEqual(375);
	expect(bounds.y).toBeGreaterThanOrEqual(0);
	expect(bounds.y + bounds.height).toBeLessThanOrEqual(812);
	await page.getByRole('heading', { level: 1 }).click();
	await expect(tooltip).toBeHidden();
});

test('generator keeps labelled inputs and their rating descriptions', async ({ page }) => {
	await page.goto('skapa/');
	await openEditorTools(page);
	await page.getByRole('button', { name: 'Visa hela formuläret', exact: true }).click();
	await page.getByText('Stället (valfritt)', { exact: true }).click();
	await page.getByText('Avancerade inställningar', { exact: true }).click();
	const sweetness = page.getByRole('radiogroup', { name: 'Sötma', exact: true });
	await expect(sweetness).toHaveAccessibleDescription(
		/1 = ingen märkbar sötma, 3 = tydligt söt, 5 = mycket söt/
	);
	await expect(page.locator('#profile-sweetness-help')).toBeVisible();
	await expect(page.locator('#tasting-mouthfeel-help')).toBeVisible();
	await expect(sweetness.getByRole('radio')).toHaveCount(5);
	await sweetness.getByText('4', { exact: true }).click();
	await expect(sweetness.getByRole('radio', { name: '4' })).toBeChecked();
	const guide = page.locator('#extra-value details');
	await guide.locator('summary').click();
	await expect(guide).toContainText('Fyll i pris och volym');
	await page.locator('#review-1-price').fill('12,5');
	await page.locator('#review-1-volume').selectOption('500');
	await expect(guide).toContainText('25 kr/l');
	await page.locator('#review-1-volume').selectOption('250');
	await expect(guide).toContainText('50 kr/l');
	await expect(page.locator('#extra-value input:checked')).toHaveCount(0);
	await page.getByLabel('Betygsätt stället också').check();
	await expect(guide).toContainText('Barpris');
	await expect(page.locator('#venue-service-3')).toBeChecked();
});
