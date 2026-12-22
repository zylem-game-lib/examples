import { expect, test } from '@playwright/test';
import type { ZylemRect } from '@zylem/game-lib/entity';
import type { ZylemGameElement } from '@zylem/game-lib/web-components';

for (const [id, theme] of [
	['basic-ball', 'orbit'],
	['ricochet', 'orbit'],
	['fps', 'foundry'],
	['asteroids', 'breeze'],
	['breakout', 'breeze'],
	['robotron', 'breeze'],
	['space-invaders', 'breeze'],
] as const) {
	test(`${id} uses the ${theme} menu and returns to play`, async ({ page }) => {
		await page.goto('/demos/' + id + '?screenshot');
		const game = page.locator('zylem-game');
		const ui = game.locator('[data-game-ui]');
		await expect(ui).toHaveAttribute('data-game-ui', theme);
		await expect(page.locator('[data-demo-loading-overlay]')).toBeHidden();
		await ui.getByRole('button', { name: 'Menu' }).click();
		const dialog = ui.getByRole('dialog');
		await expect(dialog).toBeVisible();
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
	});
}

test('options can be cancelled or applied and restart creates one fresh game', async ({ page }) => {
	await page.goto('/demos/ricochet?screenshot');
	const game = page.locator('zylem-game');
	const ui = game.locator('[data-game-ui]');
	await expect(ui).toBeAttached();
	await expect(page.locator('[data-demo-loading-overlay]')).toBeHidden();
	const original = await game.evaluateHandle(element => (element as ZylemGameElement).game);
	await game.focus();
	await page.keyboard.press('Escape');
	const dialog = ui.getByRole('dialog');
	const options = dialog.getByRole('button', { name: 'Options' });
	const hints = dialog.getByRole('checkbox', { name: 'Hints' });
	await options.click();
	await hints.uncheck();
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await options.click();
	await expect(hints).toBeChecked();
	await hints.uncheck();
	await dialog.getByRole('checkbox', { name: 'FPS' }).check();
	await dialog.getByRole('button', { name: 'OK' }).click();
	await dialog.getByRole('button', { name: 'Resume' }).click();
	await expect(ui.getByText('Ricochet', { exact: true })).toBeHidden();
	await expect(ui.locator('aside output')).toHaveText(/\d+ FPS/);
	await page.keyboard.press('Escape');
	await dialog.getByRole('button', { name: 'Restart' }).click();
	await expect.poll(() => game.evaluate((element, previous) =>
		(element as ZylemGameElement).game !== previous, original)).toBe(true);
	await expect(ui).toHaveCount(1);
	await expect(ui.getByRole('button', { name: 'Menu' })).toBeVisible();
});

test('Pong uses the Breeze court controls', async ({ page }) => {
	await page.goto('/demos/pong?screenshot');
	const ui = page.locator('zylem-game [data-game-ui=breeze]');
	await expect(ui).toBeAttached();
	await expect(page.locator('[data-demo-loading-overlay]')).toBeHidden();
	await page.keyboard.press('Escape');
	await ui.getByRole('button', { name: 'Options' }).click();
	await ui.getByRole('checkbox', { name: 'Key hints' }).uncheck();
	await ui.getByRole('radio', { name: 'Green' }).check();
	await ui.getByRole('button', { name: 'OK' }).click();
	await ui.getByRole('button', { name: 'Resume' }).click();
	await expect(ui.getByRole('dialog')).toBeHidden();
	await page.keyboard.press('Escape');
	await ui.getByRole('button', { name: 'Options' }).click();
	await expect(ui.getByRole('radio', { name: 'Green' })).toBeChecked();
	await expect(ui.getByRole('checkbox', { name: 'Key hints' })).not.toBeChecked();
});

test.describe('touch menu', () => {
	test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

	test('one tap opens Pong without activating New match beneath the finger', async ({ page }) => {
		await page.goto('/demos/pong');
		const game = page.locator('zylem-game');
		await expect(game.locator('[data-game-ui=breeze]')).toBeAttached();
		await expect(page.locator('[data-demo-loading-overlay]')).toBeHidden();
		const point = await game.evaluate(element => {
			const stage = (element as ZylemGameElement).game!.getCurrentStage()!;
			const menu = stage.getEntityByName('Menu button') as ZylemRect;
			const rect = menu.getScreenRect()!;
			const canvas = element.shadowRoot!.querySelector('canvas')!.getBoundingClientRect();
			return {
				x: canvas.left + canvas.width * (rect.left + rect.width / 2),
				y: canvas.top + canvas.height * (rect.top + rect.height / 2),
			};
		});
		await page.touchscreen.tap(point.x, point.y);
		const dialog = game.getByRole('dialog', { name: 'Pong menu' });
		await dialog.getByRole('button', { name: 'Options' }).tap();
		await expect(dialog.getByRole('slider', { name: 'Volume' })).toBeVisible();
	});
});
