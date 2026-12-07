import { expect, test, type Locator, type Page } from '@playwright/test';
import type { ZylemRect, ZylemSprite, ZylemText, ZylemZone } from '@zylem/game-lib/entity';
import type { ZylemGameElement } from '@zylem/game-lib/web-components';
import type { Sprite } from 'three';
import { readCourse } from '../../repo-actions/read-zuchons-watch-course';

const gameHost = (page: Page) => page.locator('zylem-game[data-demo-id="zuchons-watch"]');

async function blackCoverage(host: Locator) {
	const png = await host.locator('canvas').first().screenshot();
	return host.evaluate(async (_, data) => {
		const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob());
		const canvas = document.createElement('canvas');
		canvas.width = 64;
		canvas.height = 36;
		const ctx = canvas.getContext('2d')!;
		ctx.drawImage(bitmap, 0, 0, 64, 36);
		bitmap.close();
		const pixels = ctx.getImageData(0, 0, 64, 36).data;
		let black = 0;
		for (let i = 0; i < pixels.length; i += 4) {
			if (Math.max(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!) < 7) black++;
		}
		return black / (64 * 36);
	}, png.toString('base64'));
}

function textOf(host: Locator, name: string) {
	return host.evaluate((element, name) => {
		const entity = (element as ZylemGameElement).game?.getCurrentStage()?.getEntityByName(name) as ZylemText | undefined;
		return entity?.options.text;
	}, name);
}

async function buttonCenter(host: Locator, name: string) {
	await expect.poll(() => textOf(host, name)).toBeTruthy();
	return host.evaluate((element, name) => {
		const button = (element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName(name) as ZylemText;
		const rect = button.getScreenRect()!;
		const bounds = element.shadowRoot!.querySelector('canvas')!.getBoundingClientRect();
		return {
			x: bounds.left + bounds.width * (rect.left + rect.width / 2),
			y: bounds.top + bounds.height * (rect.top + rect.height / 2),
		};
	}, name);
}

async function interactive(host: Locator) {
	await expect.poll(() => host.evaluate(element => (element as ZylemGameElement).game?.isTransitioning())).toBe(false);
}

async function clickButton(page: Page, host: Locator, name: string) {
	await interactive(host);
	const { x, y } = await buttonCenter(host, name);
	await page.mouse.click(x, y);
}

async function start(page: Page) {
	const host = gameHost(page);
	await clickButton(page, host, 'New game');
	await expect.poll(() => textOf(host, 'Course')).toBe('1 / Harbor Approach');
	await interactive(host);
	return host;
}

async function reach(host: Locator, name: string) {
	await interactive(host);
	await host.evaluate((element, name) => {
		const stage = (element as ZylemGameElement).game!.getCurrentStage()!;
		const runner = stage.getEntityByName('Zuchon') as ZylemSprite;
		const entity = stage.getEntityByName(name) as ZylemZone | ZylemSprite;
		const { x, y, z } = entity.getPosition()!;
		runner.setPosition(x, y, z);
	}, name);
}

async function recover(host: Locator) {
	await host.evaluate(async element => {
		const game = (element as ZylemGameElement).game!;
		await game.pause();
		for (let frame = 0; frame < 85; frame++) game.step(1 / 60);
		await game.resume();
	});
}

async function trackAudio(page: Page) {
	await page.addInitScript(() => {
		const start = AudioBufferSourceNode.prototype.start;
		AudioBufferSourceNode.prototype.start = function (...args: Parameters<typeof start>) {
			// Howler unlocks audio with a single silent sample before the first game sound.
			if (this.buffer && this.buffer.length > 1) {
				if (this.loop) {
					performance.mark('beacon-music', { detail: args[1] ?? 0 });
					this.addEventListener('ended', () => performance.mark('beacon-music-stop'), { once: true });
				} else {
					performance.mark('beacon-effect', { detail: args[1] ?? 0 });
				}
			}
			return start.apply(this, args);
		};
	});
}

test('the game can start muted and resume its music alongside gameplay effects', async ({ page }) => {
	await trackAudio(page);
	const audio = () => page.evaluate(() => ({
		effects: performance.getEntriesByName('beacon-effect').length,
		music: performance.getEntriesByName('beacon-music').map(mark => (mark as PerformanceMark).detail as number),
		stops: performance.getEntriesByName('beacon-music-stop').length,
	}));
	await page.goto('/demos/zuchons-watch');
	const host = gameHost(page);
	await expect.poll(() => textOf(host, 'Sound')).toBe('Sound on');
	await page.keyboard.press('m', { delay: 120 });
	await expect.poll(() => textOf(host, 'Sound')).toBe('Sound off');
	await start(page);
	await page.keyboard.down('ArrowRight');
	try {
		await expect.poll(() => textOf(host, 'Coins')).toBe('2/36');
	} finally {
		await page.keyboard.up('ArrowRight');
	}
	expect(await audio()).toEqual({ effects: 0, music: [], stops: 0 });

	await clickButton(page, host, 'Sound');
	await expect.poll(() => textOf(host, 'Sound')).toBe('Sound on');
	await expect.poll(audio).toEqual({ effects: 0, music: [0], stops: 0 });
	// Up also reaches the game when the gallery editor has claimed Space.
	await page.keyboard.down('ArrowUp');
	try {
		await expect.poll(audio).toEqual({ effects: 1, music: [0], stops: 0 });
	} finally {
		await page.keyboard.up('ArrowUp');
	}
	await clickButton(page, host, 'Sound');
	await expect.poll(audio).toEqual({ effects: 1, music: [0], stops: 1 });
	await clickButton(page, host, 'Sound');
	await expect.poll(async () => (await audio()).music.at(1) ?? 0).toBeGreaterThan(0);
});

test('the original game link opens the renamed title and gallery entry', async ({ page }) => {
	await page.goto('/demos/beacon-run?from=bookmark#play');
	await expect(page).toHaveURL(/\/demos\/zuchons-watch\?from=bookmark#play$/);
	await expect.poll(() => textOf(gameHost(page), 'Heading')).toBe("Zuchon's Watch");
	await expect(page.getByText("Zuchon's Watch", { exact: true }).first()).toBeAttached();
});

test('both courses reveal the coin and crab artwork before the first gameplay update', async ({ page }) => {
	await page.goto('/demos/zuchons-watch?screenshot');
	const host = gameHost(page);
	await expect.poll(() => textOf(host, 'New game')).toBeTruthy();
	for (const { enter, ...counts } of [
		{ enter: () => clickButton(page, host, 'New game'), coins: 12, crabs: 1 },
		{ enter: () => reach(host, 'harbor-gate'), coins: 24, crabs: 3 },
	]) {
		const firstFrame = host.evaluate(async (element, counts) => {
			const game = (element as ZylemGameElement).game!;
			const outgoing = game.getCurrentStage();
			let stage = game.getCurrentStage();
			while (!stage || stage === outgoing) {
				await new Promise(requestAnimationFrame);
				stage = game.getCurrentStage();
			}
			await stage.whenLevelReady();
			const frame = (name: string) => {
				const actor = stage.getEntityByName(name) as ZylemSprite;
				const face = actor.group!.getObjectByProperty('isSprite', true) as Sprite;
				const { x, y } = face.material.map!.offset;
				return Math.round(x * 8) + (1 - Math.round(y * 2)) * 8;
			};
			return {
				opening: game.isTransitioning(),
				coins: [...new Set(Array.from({ length: counts.coins }, (_, i) => frame('coin-' + String(i + 1).padStart(2, '0'))))],
				crabs: [...new Set(Array.from({ length: counts.crabs }, (_, i) => frame('shore-crab-' + (i + 1))))],
			};
		}, counts);
		await enter();
		expect(await firstFrame).toEqual({ opening: true, coins: [12], crabs: [8] });
	}
});

test('the game draws the level actors and HUD icons at the sprite sheet frame ratio', async ({ page }) => {
	await page.goto('/demos/zuchons-watch');
	const host = await start(page);
	const ratios = await host.evaluate(element => {
		const stage = (element as ZylemGameElement).game!.getCurrentStage()!;
		const actors = ['Zuchon', 'shore-crab-1', 'coin-01'].map(name => {
			const entity = stage.getEntityByName(name) as ZylemSprite;
			const size = entity.group!.getObjectByProperty('isSprite', true)!.scale;
			return size.x / size.y;
		});
		const icons = ['zuchon icon', 'coin icon'].map(name => {
			const icon = stage.getEntityByName(name) as ZylemRect;
			return icon.getWidth() / icon.getHeight();
		});
		return [...actors, ...icons];
	});
	expect(ratios).toHaveLength(5);
	for (const ratio of ratios) expect(ratio).toBeCloseTo((2172 / 8) / (724 / 2), 2);
});

test('the game leaves the transparent edge of a terrain tile clear', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	const host = page.locator('zylem-game[data-demo-id="zuchons-watch"]');
	const sampleGrass = async () => {
		await page.goto('/demos/zuchons-watch?screenshot');
		await start(page);
		const { edge, leaves } = await host.evaluate(async element => {
			const game = (element as ZylemGameElement).game!;
			await game.pause();
			const camera = game.getCurrentStage()!.wrappedStage!.cameraRef!.camera;
			const canvas = element.shadowRoot!.querySelector('canvas')!.getBoundingClientRect();
			// The bush at (0, -9) leaves the top of its map cell transparent.
			const top = camera.position.clone().set(0.2, -9, 0).project(camera);
			const unit = canvas.height * camera.projectionMatrix.elements[5] / 2;
			const x = Math.round(canvas.x + (1 + top.x) * canvas.width / 2);
			const y = Math.floor(canvas.y + (1 - top.y) * canvas.height / 2);
			const edge = { x, y: y - 1, width: Math.ceil(0.6 * unit), height: 4 };
			return { edge, leaves: { ...edge, y: y + Math.round(0.75 * unit) } };
		});
		return {
			edge: await page.screenshot({ clip: edge }),
			leaves: await page.screenshot({ clip: leaves }),
		};
	};
	const withGrass = await sampleGrass();

	await page.route('**/beacon-run/harbor-approach.tmj', async route => {
		const response = await route.fetch();
		const map = await response.json();
		const terrain = map.layers.find((layer: { type: string }) => layer.type === 'tilelayer');
		terrain.data[9 * terrain.width] = 0;
		await route.fulfill({ response, json: map });
	});
	const withoutGrass = await sampleGrass();
	expect(withGrass.leaves.equals(withoutGrass.leaves), 'the leaves should cover the backdrop').toBe(false);
	expect(withGrass.edge.equals(withoutGrass.edge), 'the transparent edge should match the backdrop').toBe(true);
});

test('the game lets the runner jump through a floating crate and land on top', async ({ page }) => {
	await page.goto('/demos/zuchons-watch');
	const host = await start(page);
	const ground = await host.evaluate(async element => {
		const game = (element as ZylemGameElement).game!;
		await game.pause();
		const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
		runner.setPosition(7.5, -9.25, 0);
		for (let frame = 0; frame < 20; frame++) game.step(1 / 60);
		return runner.getPosition()!.y;
	});
	expect(ground).toBeCloseTo(-9.33, 1);
	await page.keyboard.down('ArrowUp');
	try {
		const heights = await host.evaluate(element => {
			const game = (element as ZylemGameElement).game!;
			const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
			return Array.from({ length: 90 }, () => {
				game.step(1 / 60);
				return runner.getPosition()!.y;
			});
		});
		expect(Math.max(...heights)).toBeGreaterThan(ground + 3.05);
		for (const height of heights.slice(-10)) expect(height).toBeCloseTo(ground + 3, 1);
	} finally {
		await page.keyboard.up('ArrowUp');
		await host.evaluate(element => (element as ZylemGameElement).game!.resume());
	}
});

test('walking off a crate gives the Zuchon a quarter second for one audible jump', async ({ page }) => {
	await trackAudio(page);
	await page.goto('/demos/zuchons-watch');
	const host = await start(page);
	await host.evaluate(element => (element as ZylemGameElement).game!.pause());
	const jumpsHeard = () => page.evaluate(() => performance.getEntriesByName('beacon-effect')
		.filter(mark => Math.abs((mark as PerformanceMark).detail - 0.34) < 0.001).length);
	try {
		for (const { ticks, shouldJump } of [{ ticks: 15, shouldJump: true }, { ticks: 16, shouldJump: false }]) {
			const crateY = await host.evaluate(element => {
				const game = (element as ZylemGameElement).game!;
				const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
				runner.setPosition(31.8, -6, 0);
				for (let i = 0; i < 110; i++) game.step(1 / 60);
				return runner.getPosition()!.y;
			});
			expect(crateY).toBeCloseTo(-6.33, 1);
			await page.keyboard.down('ArrowRight');
			const pressY = await host.evaluate((element, { crateY, ticks }) => {
				const game = (element as ZylemGameElement).game!;
				const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
				// Time from the first downward movement over the lip, allowing for tiny contact corrections.
				const stillOnTop = () => runner.getPosition()!.y >= crateY - 0.02;
				for (let i = 0; i < 40 && stillOnTop(); i++) game.step(1 / 60);
				if (stillOnTop()) throw new Error('The Zuchon did not leave the crate');
				for (let i = 0; i < ticks; i++) game.step(1 / 60);
				return runner.getPosition()!.y;
			}, { crateY, ticks });
			const cuesBefore = await jumpsHeard();
			await page.keyboard.down('ArrowUp');
			const afterY = await host.evaluate(element => {
				const game = (element as ZylemGameElement).game!;
				for (let i = 0; i < 5; i++) game.step(1 / 60);
				return (game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite).getPosition()!.y;
			});
			await page.keyboard.up('ArrowUp');
			await page.keyboard.up('ArrowRight');
			expect(afterY > pressY).toBe(shouldJump);
			expect(await jumpsHeard() - cuesBefore).toBe(shouldJump ? 1 : 0);
		}
	} finally {
		await page.keyboard.up('ArrowUp');
		await page.keyboard.up('ArrowRight');
		await host.evaluate(element => (element as ZylemGameElement).game!.resume());
	}
});

test('the game camera follows the visible runner between physics ticks', async ({ page }) => {
	await page.goto('/demos/zuchons-watch');
	const host = await start(page);
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
	await interactive(host);
	await page.keyboard.down('ArrowRight');
	try {
		const motion = await host.evaluate(async element => {
			const game = (element as ZylemGameElement).game!;
			await game.pause();
			const stage = game.getCurrentStage()!;
			const camera = stage.wrappedStage!.cameraRef!.camera;
			const runner = stage.getEntityByName('Zuchon') as ZylemSprite;
			// The flat ground at the checkpoint is well clear of both camera limits.
			runner.setPosition(34.6, -9.25, 0);
			for (let frame = 0; frame < 8; frame++) game.step(1 / 60);

			const startX = camera.position.x;
			const offsets: number[] = [];
			for (let frame = 0; frame < 32; frame++) {
				game.step(1 / 120);
				offsets.push(runner.group!.position.x - camera.position.x);
			}
			const travel = camera.position.x - startX;
			await game.resume();
			return { travel, drift: Math.max(...offsets) - Math.min(...offsets) };
		});
		expect(motion.travel).toBeGreaterThan(1);
		expect(motion.drift).toBeLessThan(0.001); // world units
	} finally {
		await page.keyboard.up('ArrowRight');
	}
});

test('opening the level tools keeps the side view, tiles and live actors', async ({ page }) => {
	await page.goto('/demos/zuchons-watch');
	const host = await start(page);
	await reach(host, 'coin-01');
	await expect.poll(() => textOf(host, 'Coins')).toBe('1/36');
	await host.evaluate(element => (element as ZylemGameElement).game!.pause());
	const scene = () => host.evaluate(element => {
		const stage = (element as ZylemGameElement).game!.getCurrentStage()!;
		const runtime = stage.wrappedStage!;
		const camera = runtime.cameraManagerRef!.primaryCamera!.camera;
		const world = runtime.scene!.scene;
		const visible = new Set<string>();
		world.traverseVisible(object => visible.add(object.uuid));
		const tilemap = world.getObjectByName('level-tilemap');
		return {
			camera: camera.uuid, pose: camera.matrixWorld.toArray(), projection: camera.projectionMatrix.toArray(),
			tiles: tilemap?.children.filter(mesh => visible.has(mesh.uuid)).map(mesh => mesh.uuid),
			actors: ['Zuchon', 'shore-crab-1', 'coin-02'].map(name => {
				const actor = stage.getEntityByName(name) as ZylemSprite | null;
				const sprite = actor?.group?.getObjectByProperty('isSprite', true);
				return sprite && visible.has(sprite.uuid) ? actor!.uuid : null;
			}),
			collected: stage.getEntityByName('coin-01') === null,
		};
	});
	const before = await scene();
	expect(before.actors).not.toContain(null);
	expect(before.tiles?.length).toBeGreaterThan(0);
	expect(before.collected).toBe(true);
	const editor = page.locator('zylem-editor');
	const toolbar = editor.getByRole('toolbar', { name: 'Common toolbar' });
	const mesh = toolbar.getByRole('button', { name: 'Level Mesh', exact: true });
	if (!(await mesh.isVisible())) await editor.locator('#zylem-editor-toggle').click();
	for (const mode of ['Level Mesh', 'Map Navigation', 'Decoration', 'Stage Editor']) {
		// Leave the previous button so its hover tooltip closes between tool changes.
		await page.mouse.move(0, 0);
		const button = toolbar.getByRole('button', { name: mode, exact: true });
		await button.click();
		await expect(button).toHaveAttribute('aria-pressed', 'true');
		await expect.poll(scene, { timeout: 3000 }).toEqual(before);
	}
	await host.evaluate(element => (element as ZylemGameElement).game!.resume());
	await reach(host, 'coin-02');
	await expect.poll(() => textOf(host, 'Coins')).toBe('2/36');
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
	await interactive(host);
	await host.evaluate(element => (element as ZylemGameElement).game!.pause());
	const coast = await scene();
	expect(coast.collected).toBe(false);
	expect(coast.actors).not.toContain(null);
	expect(coast.tiles?.length).toBeGreaterThan(0);
	expect(coast.tiles).not.toEqual(before.tiles);
	await mesh.click();
	await expect(mesh).toHaveAttribute('aria-pressed', 'true');
	await expect.poll(scene).toEqual(coast);
});

test('replaying an edited Creator level keeps the moved coin and renamed gate playable', async ({ page }) => {
	const level = await readCourse('harbor-approach', {
		assets: { 'copper-coast-tiles.png': '/beacon-run/copper-coast-tiles.png' },
	});
	const coin = level.entities.find(e => e.name === 'coin-01')!;
	coin.pose.position!.x += 0.5;
	level.entities.find(e => e.name === 'harbor-gate')!.name = 'edited-gate';

	await page.goto('/demos/zuchons-watch');
	const host = await start(page);
	const position = await host.evaluate(async (element, document) => {
		const stage = (element as ZylemGameElement).game!.getCurrentStage()!;
		stage.playLevel(document);
		await stage.whenLevelReady();
		return (stage.getEntityByName('coin-01') as ZylemSprite).getPosition()!;
	}, level);
	expect(position.x).toBeCloseTo(coin.pose.position!.x);
	await reach(host, 'coin-01');
	await expect.poll(() => textOf(host, 'Coins')).toBe('1/36');
	await reach(host, 'edited-gate');
	await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
});

test('coins and lives cross the harbor gate, the lighthouse wins, and replay starts fresh', async ({ page }) => {
	await page.goto('/demos/zuchons-watch');
	const host = await start(page);
	await reach(host, 'coin-01');
	await expect.poll(() => textOf(host, 'Coins')).toBe('1/36');
	await reach(host, 'harbor-spikes');
	await expect.poll(() => textOf(host, 'Lives')).toBe('2');
	await recover(host);
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
	expect(await textOf(host, 'Lives')).toBe('2');
	await reach(host, 'coin-01');
	await expect.poll(() => textOf(host, 'Coins')).toBe('2/36');
	await reach(host, 'trail-flag');
	await expect.poll(() => textOf(host, 'Notice')).toBe('Checkpoint reached');
	await reach(host, 'undertow');
	await expect.poll(() => textOf(host, 'Lives')).toBe('1');
	await recover(host);
	const respawnX = await host.evaluate(element =>
		((element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite).getPosition()!.x);
	expect(respawnX).toBeCloseTo(35.5, 1);
	await reach(host, 'lighthouse-door');
	await expect.poll(() => textOf(host, 'Heading')).toBe('You Win');
	expect(await textOf(host, 'Final coins')).toBe('2 / 36 coins');
	await clickButton(page, host, 'Play again');
	await expect.poll(() => textOf(host, 'Coins')).toBe('0/36');
	expect(await textOf(host, 'Lives')).toBe('3');
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
	await reach(host, 'coin-01');
	await expect.poll(() => textOf(host, 'Coins')).toBe('1/36');
});

for (const level of [1, 2]) {
	test('last life in level ' + level + ' opens Game Over and Enter replays', async ({ page }) => {
		await page.goto('/demos/zuchons-watch');
		const host = gameHost(page);
		await expect.poll(() => textOf(host, 'New game')).toBeTruthy();
		await page.keyboard.press('Enter', { delay: 120 });
		await expect.poll(() => textOf(host, 'Course')).toBe('1 / Harbor Approach');
		if (level === 2) {
			await reach(host, 'harbor-gate');
			await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
		}
		await reach(host, 'coin-01');
		await expect.poll(() => textOf(host, 'Coins')).toBe('1/36');
		for (const remaining of [2, 1]) {
			await reach(host, 'undertow');
			await expect.poll(() => textOf(host, 'Lives')).toBe(String(remaining));
			await recover(host);
		}
		await reach(host, 'undertow');
		await expect.poll(() => textOf(host, 'Heading')).toBe('Game Over');
		expect(await textOf(host, 'Final coins')).toBe('1 / 36 coins');
		await interactive(host);
		await page.keyboard.press('Enter', { delay: 120 });
		await expect.poll(() => textOf(host, 'Course')).toBe('1 / Harbor Approach');
		expect(await textOf(host, 'Lives')).toBe('3');
		expect(await textOf(host, 'Coins')).toBe('0/36');
	});
}

test('the native menu responds to touch in the mobile playfield', async ({ browser }) => {
	const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
		userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 5) AppleWebKit/537.36 Chrome/134.0.0.0 Mobile Safari/537.36' });
	try {
		await page.goto('/demos/zuchons-watch');
		const host = gameHost(page);
		const sound = await buttonCenter(host, 'Sound');
		await page.touchscreen.tap(sound.x, sound.y);
		await expect.poll(() => textOf(host, 'Sound')).toBe('Sound off');
		const button = await buttonCenter(host, 'New game');
		await page.touchscreen.tap(button.x, button.y);
		await expect.poll(() => textOf(host, 'Course')).toBe('1 / Harbor Approach');
	} finally { await page.close(); }
});

test('the title can retry an unavailable Tiled course', async ({ page }) => {
	let available = false;
	await page.route('**/beacon-run/harbor-approach.tmj', route => available ?
		route.continue() : route.fulfill({ status: 503, body: 'Unavailable' }));
	await page.goto('/demos/zuchons-watch');
	const host = gameHost(page);
	await clickButton(page, host, 'New game');
	await expect.poll(() => textOf(host, 'Notice')).toContain('Try again');
	available = true;
	await start(page);
	await expect.poll(() => textOf(host, 'Coins')).toBe('0/36');
});

test('the HUD counts both Tiled courses and Copper Coast is twice as long as Harbor Approach', async ({ page, request }) => {
	const maps = await Promise.all(['harbor-approach', 'copper-coast'].map(async name =>
		(await request.get('/beacon-run/' + name + '.tmj')).json()));
	expect(maps[0].width).toBe(48);
	expect(maps[1].width * maps[1].tilewidth).toBe(2 * maps[0].width * maps[0].tilewidth);
	let total = 0;
	for (const map of maps) {
		const objects = map.layers.find((layer: { type: string }) => layer.type === 'objectgroup').objects;
		const withProperty = (name: string, value: string) => objects.filter((object: {
			properties?: { name: string; value: unknown }[];
		}) => object.properties?.some(p => p.name === name && p.value === value));
		total += withProperty('entityType', 'beacon-coin').length;
		const [gate] = withProperty('action', 'finish');
		const [approach] = withProperty('action', 'preload');
		expect(gate.x / map.tilewidth).toBeGreaterThan(map.width - 7);
		expect((gate.x - approach.x) / map.tilewidth).toBeGreaterThan(10);
	}
	await page.goto('/demos/zuchons-watch');
	const host = await start(page);
	expect(await textOf(host, 'Coins')).toBe('0/' + total);
});

test('the gate freezes gameplay, animates the Zuchon, and covers a delayed Copper Coast load in black', async ({ page }) => {
	let harborRequests = 0;
	let coastRequests = 0;
	let release!: () => void;
	const held = new Promise<void>(resolve => { release = resolve; });
	page.on('request', request => {
		if (request.url().endsWith('/harbor-approach.tmj')) harborRequests++;
	});
	await page.route('**/beacon-run/copper-coast.tmj', async route => {
		coastRequests++;
		await held;
		await route.continue();
	});
	await page.addInitScript(() => {
		const overlay = '[data-demo-loading-overlay]';
		new MutationObserver(changes => {
			for (const change of changes) for (const node of change.addedNodes) {
				if (node instanceof Element && (node.matches(overlay) || node.querySelector(overlay)))
					performance.mark('gallery-loading-bar');
			}
		}).observe(document, { childList: true, subtree: true });
	});
	try {
		// Capture just the game surface when checking for a solid black frame.
		await page.goto('/demos/zuchons-watch?screenshot');
		const host = gameHost(page);
		await expect.poll(() => textOf(host, 'New game')).toBeTruthy();
		await expect.poll(() => harborRequests).toBe(1);
		expect(coastRequests).toBe(0);
		await host.evaluate(element => {
			const game = (element as ZylemGameElement).game!;
			let active = false;
			function recordTransition() {
				if (game.isTransitioning() && !active) performance.mark('stage-blend');
				active = game.isTransitioning();
				requestAnimationFrame(recordTransition);
			}
			recordTransition();
		});
		const blends = () => page.evaluate(() => performance.getEntriesByName('stage-blend').length);
		await start(page);
		expect(await blends()).toBe(1);
		expect(coastRequests).toBe(0);
		await reach(host, 'coast-ahead');
		await expect.poll(() => coastRequests).toBe(1);
		// Keep the real incoming render loop alive behind black after it has built the scene.
		await host.evaluate(element => {
			const outgoing = (element as ZylemGameElement).game!.getCurrentStage()!;
			const proto = Object.getPrototypeOf(outgoing) as typeof outgoing;
			const load = proto.load;
			proto.load = async function (...args) {
				proto.load = load;
				await load.apply(this, args);
				performance.mark('coast-built');
				await new Promise<void>(resolve => window.addEventListener('reveal-coast', () => resolve(), { once: true }));
			};
		});
		await reach(host, 'harbor-gate');
		const motion = await host.evaluate(async element => {
			const game = (element as ZylemGameElement).game!;
			const stage = game.getCurrentStage()!;
			while (!game.isTransitioning()) await new Promise(requestAnimationFrame);
			const hero = stage.getEntityByName('Zuchon') as ZylemSprite;
			const crab = stage.getEntityByName('shore-crab-1') as ZylemSprite;
			const sprite = hero.group!.getObjectByProperty('isSprite', true) as Sprite;
			const frames = new Set<number>();
			const start = performance.now();
			const origin = hero.getPosition()!;
			const crabX = crab.getPosition()!.x;
			let travel = 0;
			while (performance.now() - start < 950) {
				await new Promise(requestAnimationFrame);
				frames.add(sprite.material.map!.offset.x);
				const position = hero.getPosition()!;
				travel = Math.max(travel, Math.abs(position.x - origin.x), Math.abs(position.y - origin.y),
					Math.abs(crab.getPosition()!.x - crabX));
			}
			return { travel, frames: frames.size };
		});
		expect(motion.travel).toBeLessThan(0.01);
		expect(motion.frames).toBeGreaterThan(1);
		expect(await blackCoverage(host)).toBeGreaterThan(0.99);
		expect(await textOf(host, 'Course')).toBe('1 / Harbor Approach');
		release();
		await expect.poll(() => page.evaluate(() => performance.getEntriesByName('coast-built').length)).toBe(1);
		expect(await blackCoverage(host)).toBeGreaterThan(0.99);
		await page.keyboard.down('ArrowRight');
		try {
			const opening = await host.evaluate(async element => {
				const game = (element as ZylemGameElement).game!;
				window.dispatchEvent(new Event('reveal-coast'));
				while (!game.getCurrentStage()) await new Promise(requestAnimationFrame);
				const hero = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
				const origin = hero.getPosition()!;
				let travel = 0;
				while (game.isTransitioning()) {
					const position = hero.getPosition()!;
					travel = Math.max(travel, Math.abs(position.x - origin.x), Math.abs(position.y - origin.y));
					await new Promise(requestAnimationFrame);
				}
				return { travel, spawnX: origin.x };
			});
			expect(opening.travel).toBeLessThan(0.01);
			await expect.poll(() => host.evaluate(element => {
				const hero = (element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
				return hero.getPosition()!.x;
			})).toBeGreaterThan(opening.spawnX + 0.1);
		} finally { await page.keyboard.up('ArrowRight'); }
		await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
		await expect.poll(blends).toBe(2);
		expect(coastRequests).toBe(1);
		expect(await page.evaluate(() => performance.getEntriesByName('gallery-loading-bar').length)).toBe(0);
		await page.goto('/demos/empty-game');
		await expect.poll(() => page.evaluate(() => performance.getEntriesByName('gallery-loading-bar').length))
			.toBeGreaterThan(0);
	} finally { release(); }
});

test('the harbor gate can retry after Copper Coast fails to load', async ({ page }) => {
	let available = false;
	await page.route('**/beacon-run/copper-coast.tmj', route => available ?
		route.continue() : route.fulfill({ status: 503, body: 'Unavailable' }));
	await page.goto('/demos/zuchons-watch');
	const host = await start(page);
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Notice')).toContain('retry');
	expect(await textOf(host, 'Lives')).toBe('3');
	available = true;
	await reach(host, 'coin-08');
	await expect.poll(() => textOf(host, 'Coins')).toBe('1/36');
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
	expect(await textOf(host, 'Coins')).toBe('1/36');
});
