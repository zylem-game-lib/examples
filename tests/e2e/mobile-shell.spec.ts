import { expect, test } from '@playwright/test';
import type { ZylemGameElement } from '@zylem/game-lib/web-components';

test.describe('mobile examples shell', () => {
	test.beforeEach(async ({ page }, testInfo) => {
		test.skip(
			!testInfo.project.name.includes('Mobile'),
			'Mobile shell coverage only',
		);

		await page.goto('/');
	});

	test('shows the mobile shell with bottom bar and hidden desktop chrome', async ({
		page,
	}) => {
		await expect(page.locator('[data-mobile-shell]')).toBeVisible();
		await expect(page.locator('[data-mobile-demo-button]')).toBeVisible();
		await expect(page.locator('[data-mobile-editor-button]')).toBeVisible();
		await expect(page.locator('[data-side-panel]')).toHaveCount(0);
		await expect(page.locator('[data-viewport-controls]')).toHaveCount(0);

		const editor = page.locator('zylem-editor');
		await expect(editor.locator('#zylem-editor-toggle')).toHaveCount(0);
	});

	test('opens the demo drawer and closes it when the active tile is tapped', async ({
		page,
	}) => {
		const drawer = page.locator('[data-mobile-demo-drawer]');
		const demoButton = page.locator('[data-mobile-demo-button]');

		await expect(drawer).toHaveAttribute('data-state', 'closed');
		await demoButton.click();
		await expect(drawer).toHaveAttribute('data-state', 'open');

		const search = page.locator('[data-mobile-demo-search]');
		await expect(search).toBeVisible();
		await search.fill('empty');

		const emptyGameTile = page.locator('[data-mobile-demo-card="empty-game"]');
		await expect(emptyGameTile).toBeVisible();
		await emptyGameTile.click();

		await expect(page).toHaveURL(/\/demos\/empty-game$/);
		await expect(drawer).toHaveAttribute('data-state', 'closed');

		await demoButton.click();
		await expect(drawer).toHaveAttribute('data-state', 'open');
		await emptyGameTile.click();
		await expect(drawer).toHaveAttribute('data-state', 'closed');
	});

	test('opens the editor from the bottom bar', async ({ page }) => {
		const editor = page.locator('zylem-editor');

		const toggleButton = page.getByRole('button', { name: 'Toggle Zylem editor' });
		const toolbar = editor.getByRole('toolbar');
		await toggleButton.click();
		await expect(toolbar).toBeVisible();

		await toggleButton.click();
		await expect(toolbar).toBeHidden();
	});

	test('loads direct demo routes with the drawer closed', async ({ page }) => {
		await page.goto('/demos/empty-game');

		await expect(page.locator('[data-mobile-demo-drawer]')).toHaveAttribute(
			'data-state',
			'closed',
		);
		await expect(page.locator('zylem-game[data-demo-id="empty-game"]')).toBeVisible();
	});

	test('hides the menu on rotation and restores portrait without restarting the game', async ({
		page,
	}) => {
		const portrait = page.viewportSize()!;
		const landscape = { width: portrait.height, height: portrait.width };
		await page.goto('/demos/empty-game');

		const shell = page.locator('[data-mobile-shell]');
		const bottomBar = page.locator('[data-mobile-bottom-bar]');
		const drawer = page.locator('[data-mobile-demo-drawer]');
		const game = page.locator('zylem-game[data-demo-id="empty-game"]');
		await expect(game).toBeVisible();
		await expect.poll(() => game.evaluate(element =>
			Boolean((element as ZylemGameElement).game))).toBe(true);
		const originalGame = await game.evaluateHandle(element => ({
			element,
			game: (element as ZylemGameElement).game,
		}));

		await page.locator('[data-mobile-demo-button]').click();
		await expect(drawer).toHaveAttribute('data-state', 'open');
		await page.setViewportSize(landscape);

		await expect(shell).toHaveAttribute('data-mobile-landscape', 'true');
		await expect(shell).toHaveAttribute('data-mobile-menu-hidden', 'true');
		await expect(bottomBar).toBeHidden();
		await expect(drawer).toHaveAttribute('data-state', 'closed');
		await expect(page.getByRole('button', { name: 'Show menu', exact: true })).toBeVisible();
		await expect.poll(() => game.evaluate(element => {
			const bounds = element.getBoundingClientRect();
			return {
				x: Math.round(bounds.x),
				y: Math.round(bounds.y),
				width: Math.round(bounds.width),
				height: Math.round(bounds.height),
			};
		})).toEqual({ x: 0, y: 0, ...landscape });
		expect(await game.evaluate((element, original) =>
			element === original.element &&
			(element as ZylemGameElement).game === original.game, originalGame)).toBe(true);

		await page.setViewportSize(portrait);
		await expect(shell).toHaveAttribute('data-mobile-landscape', 'false');
		await expect(bottomBar).toBeVisible();
		await expect(page.locator('[data-mobile-menu-toggle]')).toBeHidden();
		expect(await game.evaluate((element, original) =>
			element === original.element &&
			(element as ZylemGameElement).game === original.game, originalGame)).toBe(true);
		await originalGame.dispose();
	});

	test('opens direct landscape demos with a reachable menu toggle', async ({ page }) => {
		const portrait = page.viewportSize()!;
		await page.setViewportSize({ width: portrait.height, height: portrait.width });
		await page.goto('/demos/empty-game');

		const bottomBar = page.locator('[data-mobile-bottom-bar]');
		const drawer = page.locator('[data-mobile-demo-drawer]');
		const menuToggle = page.locator('[data-mobile-menu-toggle]');
		await expect(page.locator('zylem-game[data-demo-id="empty-game"]')).toBeVisible();
		await expect(bottomBar).toBeHidden();
		await expect(menuToggle).toHaveAccessibleName('Show menu');
		await expect(menuToggle).toHaveAttribute('aria-expanded', 'false');

		await menuToggle.click();
		await expect(bottomBar).toBeVisible();
		await expect(menuToggle).toHaveAccessibleName('Hide menu');
		await expect(menuToggle).toHaveAttribute('aria-expanded', 'true');
		await page.locator('[data-mobile-demo-button]').click();
		await expect(drawer).toHaveAttribute('data-state', 'open');

		// Browser toolbars can change the available height without a rotation.
		await page.setViewportSize({ width: portrait.height, height: portrait.width - 20 });
		await expect(bottomBar).toBeVisible();
		await expect(drawer).toHaveAttribute('data-state', 'open');
		await expect(menuToggle).toHaveAttribute('aria-expanded', 'true');

		await menuToggle.click();
		await expect(bottomBar).toBeHidden();
		await expect(drawer).toHaveAttribute('data-state', 'closed');
		await expect(menuToggle).toHaveAccessibleName('Show menu');
		await expect(page.getByRole('button', { name: 'Toggle Zylem editor' })).toBeHidden();
	});

	test('keeps landscape browsing available until a demo is selected', async ({ page }) => {
		const portrait = page.viewportSize()!;
		await page.setViewportSize({ width: portrait.height, height: portrait.width });

		const bottomBar = page.locator('[data-mobile-bottom-bar]');
		await expect(bottomBar).toBeVisible();
		await expect(page.locator('[data-mobile-menu-toggle]')).toBeHidden();
		await page.locator('[data-mobile-demo-button]').click();
		await page.locator('[data-mobile-demo-search]').fill('empty');
		await page.locator('[data-mobile-demo-card="empty-game"]').click();

		await expect(page).toHaveURL(/\/demos\/empty-game$/);
		await expect(page.locator('zylem-game[data-demo-id="empty-game"]')).toBeVisible();
		await expect(bottomBar).toBeHidden();
		await expect(page.getByRole('button', { name: 'Show menu', exact: true })).toBeVisible();
	});
});

test('keeps desktop navigation visible in a landscape viewport', async ({ page }, testInfo) => {
	test.skip(testInfo.project.name.includes('Mobile'), 'Desktop shell coverage only');
	await page.setViewportSize({ width: 1280, height: 720 });
	await page.goto('/demos/empty-game');

	await expect(page.locator('[data-side-panel]')).toBeVisible();
	await expect(page.locator('[data-viewport-controls]')).toBeVisible();
	await expect(page.locator('[data-mobile-shell]')).toHaveCount(0);
	await expect(page.locator('[data-mobile-menu-toggle]')).toHaveCount(0);
});
