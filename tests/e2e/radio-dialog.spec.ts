import { expect, test } from '@playwright/test';

test('Radio Dialog accepts keyboard and pointer choices and replays without stacking panels', async ({ page }) => {
	await page.goto('/demos/radio-dialog');
	const game = page.locator('zylem-game[data-demo-id="radio-dialog"]');
	const button = (name: string) => game.getByRole('button', { name, exact: true });
	const message = game.locator('[data-dialog-element="message"]');

	await expect(game.getByRole('img', { name: 'Nova wearing a headset' })).toBeVisible();
	await expect(game.getByRole('img', { name: 'Radio signal' })).toBeVisible();
	await expect(message).toContainText('on the line.');
	await game.focus();
	await page.keyboard.press('Enter');
	await expect(message).toContainText('to the tower?');
	await page.keyboard.press('ArrowRight');
	await expect(button('Send a team')).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(message).toContainText('missing drone.');

	await button('Replay').click();
	await button('Next').click();
	await button('Patch me in').click();
	await expect(message).toContainText('from tomorrow.');
	await expect(game.locator('[data-zylem-dialog]')).toHaveCount(1);
});
