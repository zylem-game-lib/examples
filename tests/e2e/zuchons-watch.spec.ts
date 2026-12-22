import { expect, test, type Locator, type Page } from '@playwright/test';
import type { createParticleSystem, ZylemRect, ZylemSprite, ZylemText, ZylemZone } from '@zylem/game-lib/entity';
import type { ZylemGameElement } from '@zylem/game-lib/web-components';
import type { Sprite } from 'three';
import { courses, readCourse } from '../../repo-actions/read-zuchons-watch-course';
import { characters } from '../../src/demos/zuchons-watch/characters';

const totalCoins = 12;
const gameHost = (page: Page) => page.locator('zylem-game[data-demo-id="zuchons-watch"]');

function textOf(host: Locator, name: string) {
	return host.evaluate((element, name) => {
		const entity = (element as ZylemGameElement).game?.getCurrentStage()?.getEntityByName(name) as ZylemText | undefined;
		return entity?.options.text;
	}, name);
}

async function entityCenter(host: Locator, name: string) {
	await expect.poll(() => host.evaluate((element, name) =>
		Boolean((element as ZylemGameElement).game?.getCurrentStage()?.getEntityByName(name)), name)).toBe(true);
	return host.evaluate((element, name) => {
		const entity = (element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName(name) as ZylemText | ZylemRect;
		const rect = entity.getScreenRect()!;
		const bounds = element.shadowRoot!.querySelector('canvas')!.getBoundingClientRect();
		return {
			x: bounds.left + bounds.width * (rect.left + rect.width / 2),
			y: bounds.top + bounds.height * (rect.top + rect.height / 2),
		};
	}, name);
}

async function buttonCenter(host: Locator, name: string) {
	await expect.poll(() => textOf(host, name)).toBeTruthy();
	return entityCenter(host, name);
}

async function interactive(host: Locator) {
	await expect.poll(() => host.evaluate(element => (element as ZylemGameElement).game?.isTransitioning())).toBe(false);
}

async function expectTitle(host: Locator) {
	await expect.poll(() => textOf(host, 'Zuchons')).toBe('Zuchons');
	await expect.poll(() => textOf(host, 'Start')).toContain('Play');
	await expect.poll(() => host.evaluate(element => {
		const stage = (element as ZylemGameElement).game?.getCurrentStage();
		const bg = stage?.wrappedStage?.scene?.scene.background as { getHexString?: () => string } | null | undefined;
		return bg?.getHexString ? '#' + bg.getHexString() : null;
	})).toBe('#0c1b3a');
	await interactive(host);
}

async function clickButton(page: Page, host: Locator, name: string) {
	await interactive(host);
	const { x, y } = await buttonCenter(host, name);
	await page.mouse.click(x, y);
}

async function clickEntity(page: Page, host: Locator, name: string) {
	await interactive(host);
	const { x, y } = await entityCenter(host, name);
	await page.mouse.click(x, y);
}

async function collapseEditorPanel(page: Page) {
	const panel = page.locator('zylem-editor').getByRole('button', { name: 'Panel', exact: true });
	if (await panel.isVisible() && (await panel.getAttribute('aria-pressed')) === 'true') {
		await panel.click();
	}
}

async function openCharacterSelect(page: Page) {
	const host = gameHost(page);
	await clickEntity(page, host, 'New game');
	await expect.poll(() => textOf(host, 'Heading')).toBe('Choose your Zuchon');
	await interactive(host);
	return host;
}

async function start(page: Page, characterId?: string) {
	const host = await openCharacterSelect(page);
	if (characterId) {
		await clickEntity(page, host, 'Card ' + characterId);
		await expect.poll(() => host.evaluate((element, id) =>
			((element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName('Card ' + id) as ZylemRect).options.strokeWidth,
		characterId)).toBe(3);
	}
	await clickButton(page, host, 'Start');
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
					performance.mark('beacon-loop-seconds', { detail: Math.round(this.buffer.duration) });
					this.addEventListener('ended', () => performance.mark('beacon-music-stop'), { once: true });
				} else {
					performance.mark('beacon-effect', { detail: args[1] ?? 0 });
				}
			}
			return start.apply(this, args);
		};
	});
}

test('the glove follows the mouse, curls on press and gives the native pointer back', async ({ page }) => {
	await page.goto('/demos/zuchons-quest');
	const host = await openCharacterSelect(page);
	const canvas = host.locator('canvas').first();
	const glove = host.locator('[data-zylem-cursor]');
	const { x, y } = await entityCenter(host, 'Card princess');
	await page.mouse.move(x, y);
	await expect(glove).toBeVisible();
	await expect(canvas).toHaveCSS('cursor', 'none');
	const bounds = (await glove.boundingBox())!;
	expect(bounds.width).toBeCloseTo(36);
	expect(Math.abs(bounds.x + 4 - x)).toBeLessThan(1);
	expect(Math.abs(bounds.y + 3 - y)).toBeLessThan(1);
	const pose = () => glove.evaluate(node => getComputedStyle(node).objectPosition);
	const pointing = await pose();
	await page.mouse.down();
	expect(await pose()).not.toBe(pointing);
	await page.mouse.up();
	expect(await pose()).toBe(pointing);
	await expect.poll(() => textOf(host, 'Character summary')).toContain('Floaty fall');
	await page.mouse.move(0, 0);
	await expect(glove).toHaveCount(0);
	await expect(canvas).not.toHaveCSS('cursor', 'none');
});

test('the bone spins over a covered stage load and the glove returns without moving', async ({ page }) => {
	await page.goto('/demos/zuchons-quest');
	const host = gameHost(page);
	await expectTitle(host);
	const { x, y } = await entityCenter(host, 'New game');
	await page.mouse.move(x, y);
	const cursor = host.locator('[data-zylem-cursor]');
	const pose = () => cursor.evaluate(node => getComputedStyle(node).objectPosition);
	const pointing = await pose();
	let resume!: () => void;
	const pending = new Promise<void>(resolve => { resume = resolve; });
	await page.route('**/beacon-run/zuchon-captain.png', async route => {
		await pending;
		await route.continue();
	});
	try {
		await page.mouse.click(x, y);
		await expect.poll(async () => (await cursor.boundingBox())?.width).toBe(32);
		const first = await pose();
		await expect.poll(pose).not.toBe(first);
		const bounds = (await cursor.boundingBox())!;
		expect(Math.abs(bounds.x + 16 - x)).toBeLessThan(1);
		expect(Math.abs(bounds.y + 16 - y)).toBeLessThan(1);
	} finally {
		resume();
	}
	await expect.poll(() => textOf(host, 'Heading')).toBe('Choose your Zuchon');
	await interactive(host);
	await expect.poll(pose).toBe(pointing);
});

test('title, character select and the chosen Zuchon each get a single music loop', async ({ page }) => {
	await trackAudio(page);
	await page.goto('/demos/zuchons-quest');
	await collapseEditorPanel(page);
	const host = gameHost(page);
	await expectTitle(host);
	// Returning to a visible tab before audio unlock must not queue a second title loop.
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
	// Unlock Web Audio without leaving the title in browsers that block autoplay.
	await page.keyboard.press('ArrowRight');
	const loops = () => page.evaluate(() => ({
		durations: performance.getEntriesByName('beacon-loop-seconds').map(mark => (mark as PerformanceMark).detail),
		stops: performance.getEntriesByName('beacon-music-stop').length,
	}));
	await expect.poll(loops).toEqual({ durations: [45], stops: 0 });
	await openCharacterSelect(page);
	await expect.poll(loops).toEqual({ durations: [45, 32], stops: 1 });
	await clickEntity(page, host, 'Card zoot-suit-rival');
	await expect.poll(() => textOf(host, 'Character summary')).toContain('Long coyote time');
	expect(await loops()).toEqual({ durations: [45, 32], stops: 1 });
	await clickButton(page, host, 'Start');
	await expect.poll(() => textOf(host, 'Course')).toBe('1 / Harbor Approach');
	await expect.poll(loops).toEqual({ durations: [45, 32, 36], stops: 2 });
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Heading')).toBe('You Win');
	await interactive(host);
	await expect.poll(loops).toEqual({ durations: [45, 32, 36], stops: 3 });
});

test('muting the title silences character select and gameplay until sound is enabled', async ({ page }) => {
	await trackAudio(page);
	const audio = () => page.evaluate(() => ({
		effects: performance.getEntriesByName('beacon-effect').length,
		music: performance.getEntriesByName('beacon-music').map(mark => (mark as PerformanceMark).detail as number),
		stops: performance.getEntriesByName('beacon-music-stop').length,
	}));
	await page.goto('/demos/zuchons-quest');
	await collapseEditorPanel(page);
	const host = gameHost(page);
	await expectTitle(host);
	await page.keyboard.press('ArrowRight');
	await expect.poll(audio).toEqual({ effects: 0, music: [0], stops: 0 });
	await page.keyboard.press('m', { delay: 120 });
	await expect.poll(audio).toEqual({ effects: 0, music: [0], stops: 1 });
	await start(page);
	await expect.poll(() => textOf(host, 'Sound')).toBe('Sound off');
	await page.keyboard.down('ArrowRight');
	try {
		await expect.poll(() => textOf(host, 'Coins')).toBe(`2/${totalCoins}`);
	} finally {
		await page.keyboard.up('ArrowRight');
	}
	expect(await audio()).toEqual({ effects: 0, music: [0], stops: 1 });

	await clickButton(page, host, 'Sound');
	await expect.poll(() => textOf(host, 'Sound')).toBe('Sound on');
	await expect.poll(audio).toEqual({ effects: 0, music: [0, 0], stops: 1 });
	// Up also reaches the game when the gallery editor has claimed Space.
	await page.keyboard.down('ArrowUp');
	try {
		await expect.poll(audio).toEqual({ effects: 1, music: [0, 0], stops: 1 });
	} finally {
		await page.keyboard.up('ArrowUp');
	}
	await clickButton(page, host, 'Sound');
	await expect.poll(audio).toEqual({ effects: 1, music: [0, 0], stops: 2 });
	await clickButton(page, host, 'Sound');
	await expect.poll(async () => (await audio()).music.at(2) ?? 0).toBeGreaterThan(0);
});

test('both old links show the Zuchons title with its three portraits', async ({ page }) => {
	for (const slug of ['beacon-run', 'zuchons-watch']) {
		await page.goto(`/demos/${slug}?from=bookmark#play`);
		await expect(page).toHaveURL(/\/demos\/zuchons-quest\?from=bookmark#play$/);
		const host = gameHost(page);
		await expectTitle(host);
		for (const character of characters) {
			await expect.poll(() => host.evaluate((element, id) => {
				const stage = (element as ZylemGameElement).game?.getCurrentStage();
				return (stage?.getEntityByName('Portrait ' + id) as ZylemRect)?.options.image;
			}, character.id)).toContain(character.icon);
		}
		for (const name of ['Heading', 'Description', 'New game', 'Sound', 'Move controls', 'Touch controls', 'Title background', 'Title captain']) {
			expect(await textOf(host, name)).toBeUndefined();
		}
		await expect(page.getByText('Zuchons', { exact: true }).first()).toBeAttached();
	}
});

test('Harbor Approach reveals the coin and crab artwork before the first gameplay update', async ({ page }) => {
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await openCharacterSelect(page);
	const counts = { coins: 12, crabs: 1 };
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
	await clickButton(page, host, 'Start');
	expect(await firstFrame).toEqual({ opening: true, coins: [12], crabs: [8] });
});

test('the game draws the level actors and HUD icons at the sprite sheet frame ratio', async ({ page }) => {
	await page.goto('/demos/zuchons-quest');
	const host = await start(page);
	const ratios = await host.evaluate(element => {
		const stage = (element as ZylemGameElement).game!.getCurrentStage()!;
		const spriteRatio = (name: string) => {
			const entity = stage.getEntityByName(name) as ZylemSprite;
			const size = entity.group!.getObjectByProperty('isSprite', true)!.scale;
			return size.x / size.y;
		};
		const iconRatio = (name: string) => {
			const icon = stage.getEntityByName(name) as ZylemRect;
			return icon.getWidth() / icon.getHeight();
		};
		return {
			zuchon: [spriteRatio('Zuchon'), iconRatio('zuchon icon')],
			shared: [spriteRatio('shore-crab-1'), spriteRatio('coin-01'), iconRatio('coin icon')],
		};
	});
	for (const ratio of ratios.zuchon) expect(ratio).toBeCloseTo(1, 2);
	for (const ratio of ratios.shared) expect(ratio).toBeCloseTo((2172 / 8) / (724 / 2), 2);
});

test('the game leaves the transparent edge of a terrain tile clear', async ({ page }) => {
	await page.setViewportSize({ width: 1280, height: 720 });
	const host = page.locator('zylem-game[data-demo-id="zuchons-watch"]');
	const sampleGrass = async () => {
		await page.goto('/demos/zuchons-quest?screenshot');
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

async function approachCoyote(page: Page, character: CharacterId) {
	await trackAudio(page);
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await start(page, character);
	await host.evaluate(async element => {
		const game = (element as ZylemGameElement).game!;
		await game.pause();
		const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
		runner.setPosition(37.7, -8.5, 0);
		for (let i = 0; i < 3; i++) game.step(1 / 60);
	});
	expect(await textOf(host, 'Notice')).toBe('');
	await host.evaluate(element => {
		const game = (element as ZylemGameElement).game!;
		const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
		runner.setPosition(39.5, -9.25, 0);
		for (let i = 0; i < 6; i++) game.step(1 / 60);
	});
	const step = (frames: number) => host.evaluate((element, frames) => {
		const game = (element as ZylemGameElement).game!;
		for (let i = 0; i < frames; i++) game.step(1 / 60);
		return game.getCurrentStage()!.getEntityByName('Zuchon')!.getPosition()!.x;
	}, frames);
	return { host, step };
}

for (const { name, id } of characters) {
	const immune = id === 'zoot-suit-rival';
	test(`${name} ${immune ? 'keeps moving during' : 'is briefly stunned by'} the coyote howl after the pit`, async ({ page }) => {
		const { host, step } = await approachCoyote(page, id);
		expect(await textOf(host, 'Notice')).toBe(immune ? '' : 'Stunned!');
		await page.keyboard.down('ArrowRight');
		if (immune) {
			expect(await step(12)).toBeGreaterThan(40.2);
		} else {
			expect(await step(20)).toBeCloseTo(39.5, 1);
			expect(await step(30)).toBeGreaterThan(40.2);
		}
		await page.keyboard.up('ArrowRight');
		expect(await textOf(host, 'Lives')).toBe('3');
		expect(await textOf(host, 'Notice')).toBe('');
		// The start cue and a single howl play even when the runner is immune.
		expect(await page.evaluate(() => performance.getEntriesByName('beacon-effect')
			.filter(entry => (entry as PerformanceMark).detail === 0).length)).toBe(2);
		await reach(host, 'coyote-1');
		await step(3);
		expect(await textOf(host, 'Lives')).toBe('2');
	});
}

test('Down holds the low pose, releasing stands up, and a hit interrupts ducking', async ({ page }) => {
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await start(page);
	await host.evaluate(element => (element as ZylemGameElement).game!.pause());
	const pose = (ticks: number) => host.evaluate((element, ticks) => {
		const game = (element as ZylemGameElement).game!;
		for (let i = 0; i < ticks; i++) game.step(1 / 60);
		const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
		const map = (runner.group!.children[0] as Sprite).material.map!;
		return Math.round((1 - map.offset.y) / map.repeat.y - 1) * 6 + Math.round(map.offset.x * 6);
	}, ticks);

	await pose(20);
	await page.keyboard.down('ArrowDown');
	expect(await pose(60)).toBe(21);
	await page.keyboard.up('ArrowDown');
	expect(await pose(3)).toBe(22);
	expect(await pose(12)).toBeLessThan(6);
	await page.keyboard.down('s');
	expect(await pose(16)).toBe(21);
	await reach(host, 'harbor-spikes');
	expect(await pose(6)).toBeGreaterThanOrEqual(24);
	expect(await pose(10)).toBeLessThan(30);
	await page.keyboard.up('s');
	await pose(20);
	expect(await textOf(host, 'Lives')).toBe('2');
});

test('a low duck clears an overhead seagull until the player stands up', async ({ page }) => {
	await page.route('**/beacon-run/harbor-approach.tmj', async route => {
		const response = await route.fetch();
		const map = await response.json();
		const gull = map.layers.find((layer: { type: string }) => layer.type === 'objectgroup').objects
			.find((obj: { name: string }) => obj.name === 'seagull-1');
		gull.x = 5 * map.tilewidth;
		gull.y = 9.4 * map.tileheight;
		gull.properties.find((p: { name: string }) => p.name === 'radius').value = 0;
		await route.fulfill({ response, json: map });
	});
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await start(page);
	await host.evaluate(element => (element as ZylemGameElement).game!.pause());
	await page.keyboard.down('ArrowDown');
	await host.evaluate(element => {
		const game = (element as ZylemGameElement).game!;
		const stage = game.getCurrentStage()!;
		const player = stage.getEntityByName('Zuchon')!;
		for (let i = 0; i < 200; i++) {
			game.step(1 / 60);
			const gap = stage.getEntityByName('seagull-1')!.getPosition()!.y - player.getPosition()!.y;
			if (i > 30 && gap > 0.7) {
				player.setPosition(5, player.getPosition()!.y, 0);
				for (let f = 0; f < 3; f++) game.step(1 / 60);
				return;
			}
		}
		throw new Error('The gull did not fly overhead');
	});
	expect(await textOf(host, 'Lives')).toBe('3');
	await page.keyboard.up('ArrowDown');
	await host.evaluate(element => {
		const game = (element as ZylemGameElement).game!;
		for (let i = 0; i < 12; i++) game.step(1 / 60);
	});
	expect(await textOf(host, 'Lives')).toBe('2');
});

test('lifting beside a crate attaches it on frame 3 and releases it on throw frame 4', async ({ page }) => {
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await start(page);
	await host.evaluate(async element => {
		const game = (element as ZylemGameElement).game!;
		await game.pause();
		const stage = game.getCurrentStage()!;
		const box = stage.getEntityByName('box-1')!.getPosition()!;
		stage.getEntityByName('Zuchon')!.setPosition(box.x + 0.65, box.y + 0.5, 0);
		for (let i = 0; i < 24; i++) game.step(1 / 60);
	});
	const step = (count: number) => host.evaluate((element, count) => {
		const game = (element as ZylemGameElement).game!;
		for (let i = 0; i < count; i++) game.step(1 / 60);
		const stage = game.getCurrentStage()!;
		const runner = stage.getEntityByName('Zuchon') as ZylemSprite;
		const box = stage.getEntityByName('box-1') as ZylemSprite;
		const pos = box.getPosition()!;
		const map = (runner.group!.children[0] as Sprite).material.map!;
		return {
			dx: pos.x - runner.getPosition()!.x, y: pos.y, vx: box.getVelocity()!.x,
			row: Math.round((1 - map.offset.y) / map.repeat.y - 1),
		};
	}, count);
	const ground = await step(1);
	await page.keyboard.down('x');
	const reach = await step(7);
	await page.keyboard.up('x');
	expect(reach.row).toBe(5);
	expect(reach.y).toBeCloseTo(ground.y, 2);
	expect((await step(5)).dx).toBeCloseTo(-0.616, 2);
	const lifted = await step(24);
	expect(lifted.dx).toBeCloseTo(-0.545, 2);
	expect(lifted.y).toBeGreaterThan(ground.y + 0.2);
	await page.keyboard.down('x');
	const windup = await step(12);
	await page.keyboard.up('x');
	expect(windup.row).toBe(7);
	expect(windup.vx).toBeCloseTo(0);
	expect((await step(6)).vx).toBeLessThan(-7);
	expect((await step(16)).row).toBe(0);
});

async function landOnBox(host: Locator, name: string) {
	await host.evaluate(async (element, name) => {
		const game = (element as ZylemGameElement).game!;
		await game.pause();
		const stage = game.getCurrentStage()!;
		const box = stage.getEntityByName(name)!.getPosition()!;
		const runner = stage.getEntityByName('Zuchon') as ZylemSprite;
		runner.resetVelocity();
		runner.setPosition(box.x, box.y + 2.5, 0);
		for (let i = 0; i < 40; i++) game.step(1 / 60);
	}, name);
}

test('stomping a life urn releases a flame that grants one life only on contact', async ({ page }) => {
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await start(page);
	const step = (ticks: number, offset?: number) => host.evaluate(async (element, { ticks, offset }) => {
		const game = (element as ZylemGameElement).game!;
		await game.pause();
		const stage = game.getCurrentStage()!;
		const urn = stage.getEntityByName('life-urn-1')!;
		const player = stage.getEntityByName('Zuchon') as ZylemSprite;
		if (offset !== undefined) {
			const pos = urn.getPosition()!;
			player.resetVelocity();
			player.setPosition(pos.x + offset, pos.y + 0.3, 0);
		}
		for (let i = 0; i < ticks; i++) game.step(1 / 60);
		return (stage.getEntityByName('Lives') as ZylemText).options.text;
	}, { ticks, offset });
	expect(await step(30, 0)).toBe('3');
	await page.keyboard.down('ArrowUp');
	await step(10);
	await page.keyboard.up('ArrowUp');
	const bounced = await host.evaluate(element => {
		const game = (element as ZylemGameElement).game!;
		const player = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
		let falling = false;
		for (let tick = 0; tick < 70; tick++) {
			game.step(1 / 60);
			const vy = player.getVelocity()!.y;
			if (vy < -1) falling = true;
			if (falling && vy > 1) return true;
		}
		return false;
	});
	expect(bounced).toBe(true);
	await page.keyboard.down('ArrowLeft');
	await step(18);
	await page.keyboard.up('ArrowLeft');
	expect(await step(75)).toBe('3');
	expect(await step(10, 0)).toBe('4');
	expect(await step(90)).toBe('4');
});

test('a Zuchon can land on a box, lift it, and throw it through a crab', async ({ page }) => {
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await start(page, 'princess');
	await landOnBox(host, 'box-2');
	const step = (ticks: number) => host.evaluate((element, ticks) => {
		const game = (element as ZylemGameElement).game!;
		const stage = game.getCurrentStage()!;
		const effects = new Set<string>();
		for (let i = 0; i < ticks; i++) {
			game.step(1 / 60);
			for (const name of ['Wood chips', 'Box smoke']) {
				const system = stage.getEntityByName(name) as ReturnType<typeof createParticleSystem> | undefined;
				if (system?.isPlaying()) effects.add(name);
			}
		}
		const runner = stage.getEntityByName('Zuchon')!.getPosition()!;
		const box = stage.getEntityByName('box-2')?.getPosition();
		return { x: runner.x, height: box && box.y - runner.y, crab: !!stage.getEntityByName('shore-crab-1'), effects: [...effects] };
	}, ticks);
	expect((await step(1)).height).toBeLessThan(-0.8);
	await page.keyboard.down('x');
	const lifted = await step(36);
	await page.keyboard.up('x');
	expect(lifted.height).toBeCloseTo(-0.075, 1);
	expect(lifted.crab).toBe(true);
	expect(lifted.effects).toEqual([]);
	await step(2);
	await page.keyboard.down('x');
	const hit = await step(50);
	await page.keyboard.up('x');
	expect(hit.crab).toBe(false);
	expect(hit.effects).toEqual(['Wood chips', 'Box smoke']);
	expect(await textOf(host, 'Lives')).toBe('3');
});

test('dust is ready at entry, grows with speed and stops when jumping', async ({ page }) => {
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await start(page);
	await host.evaluate(element => (element as ZylemGameElement).game!.pause());
	const step = (ticks: number) => host.evaluate((element, ticks) => {
		const game = (element as ZylemGameElement).game!;
		for (let i = 0; i < ticks; i++) game.step(1 / 60);
		const stage = game.getCurrentStage()!;
		const burst = (name: string) => stage.getEntityByName(name) as ReturnType<typeof createParticleSystem>;
		const dust = ['Running dust', 'Running dust 2', 'Running dust 3', 'Running dust 4'].map(burst);
		return {
			ready: [...dust, burst('Wood chips'), burst('Box smoke')].every(effect => !!effect.getSystem()),
			puffs: dust.filter(effect => effect.isPlaying()).map(effect => ({
				...effect.getPosition()!, scale: effect.getSystem()!.scale.x,
			})),
			player: stage.getEntityByName('Zuchon')!.getPosition()!,
		};
	}, ticks);
	expect(await step(2)).toMatchObject({ ready: true, puffs: [] });
	await page.keyboard.down('ArrowRight');
	const walking = await step(7);
	expect(walking.puffs).toHaveLength(1);
	expect(walking.puffs[0]!.scale).toBeGreaterThan(0);
	expect(walking.puffs[0]!.scale).toBeLessThan(0.4);
	await page.keyboard.down('Shift');
	const running = await step(7);
	const sprint = running.puffs.find(puff => puff.scale > 0.9);
	expect(sprint).toBeDefined();
	expect(sprint!.x).toBeLessThan(running.player.x);
	expect(sprint!.y).toBeCloseTo(running.player.y - 0.56, 1);
	await page.keyboard.down('ArrowUp');
	expect((await step(23)).puffs).toHaveLength(0);
});

test('a thrown box can break an urn from a distance without claiming the flame', async ({ page }) => {
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await start(page);
	await host.evaluate(async element => {
		const game = (element as ZylemGameElement).game!;
		await game.pause();
		const stage = game.getCurrentStage()!;
		const box = stage.getEntityByName('box-1')!.getPosition()!;
		stage.getEntityByName('Zuchon')!.setPosition(box.x + 0.65, box.y + 0.5, 0);
	});
	const step = (ticks: number) => host.evaluate((element, ticks) => {
		const game = (element as ZylemGameElement).game!;
		for (let i = 0; i < ticks; i++) game.step(1 / 60);
	}, ticks);
	await step(24);
	for (const ticks of [36, 90]) {
		await page.keyboard.down('x');
		await step(ticks);
		await page.keyboard.up('x');
		await step(2);
	}
	expect(await host.evaluate(element => {
		const stage = (element as ZylemGameElement).game!.getCurrentStage()!;
		return !!stage.getEntityByName('box-1');
	})).toBe(false);
	expect(await textOf(host, 'Lives')).toBe('3');
	await page.keyboard.down('ArrowLeft');
	// The first movement tick can vary. Walk to the broken urn before checking the pickup.
	await host.evaluate(element => {
		const game = (element as ZylemGameElement).game!;
		const stage = game.getCurrentStage()!;
		const runner = stage.getEntityByName('Zuchon')!;
		const urnX = stage.getEntityByName('life-urn-1')!.getPosition()!.x;
		for (let i = 0; i < 60 && runner.getPosition()!.x > urnX; i++) game.step(1 / 60);
	});
	await page.keyboard.up('ArrowLeft');
	expect(await textOf(host, 'Lives')).toBe('4');
});

test('a missed throw leaves a reusable box that is harmless once it stops', async ({ page }) => {
	// Let a crab walk up to the first barrel after the box has settled against it.
	await page.route('**/beacon-run/harbor-approach.tmj', async route => {
		const response = await route.fetch();
		const map = await response.json();
		const crab = map.layers.find((l: { type: string }) => l.type === 'objectgroup').objects
			.find((o: { name: string }) => o.name === 'shore-crab-1');
		crab.x = 15 * map.tilewidth;
		crab.properties.find((p: { name: string }) => p.name === 'radius').value = 3;
		await route.fulfill({ response, json: map });
	});
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await start(page);
	await landOnBox(host, 'box-1');
	const step = (frames: number) => host.evaluate((element, frames) => {
		const game = (element as ZylemGameElement).game!;
		for (let i = 0; i < frames; i++) game.step(1 / 60);
		const stage = game.getCurrentStage()!;
		const box = stage.getEntityByName('box-1')?.getPosition();
		const crab = stage.getEntityByName('shore-crab-1')?.getPosition();
		return { boxX: box?.x, crabX: crab?.x };
	}, frames);
	await page.keyboard.down('x');
	await step(36);
	await page.keyboard.up('x');
	await step(2);
	await page.keyboard.down('x');
	const settled = await step(120);
	await page.keyboard.up('x');
	expect(settled.boxX).toBeGreaterThan(12);
	const later = await step(360);
	expect(later.boxX).toBeCloseTo(settled.boxX!, 1);
	expect(later.crabX).toBeDefined();
	await landOnBox(host, 'box-1');
	expect(await textOf(host, 'Box action')).toContain('Lift');
});

for (const character of characters) {
	test(`${character.name} slows down with a box and cannot sprint until throwing it`, async ({ page }) => {
		await page.goto('/demos/zuchons-quest?screenshot');
		const host = await start(page, character.id);
		await landOnBox(host, 'box-3');
		const advance = (frames: number) => host.evaluate((element, count) => {
			const game = (element as ZylemGameElement).game!;
			const stage = game.getCurrentStage()!;
			const player = stage.getEntityByName('Zuchon')!;
			const speeds: number[] = [];
			for (let i = 0; i < count; i++) {
				const x = player.getPosition()!.x;
				game.step(1 / 60);
				speeds.push((player.getPosition()!.x - x) * 60);
			}
			const runner = player.getPosition()!;
			const box = stage.getEntityByName('box-3')!.getPosition()!;
			// A single collision step can shorten the stride. Check steady speed and total travel.
			const speed = speeds.sort((a, b) => a - b)[Math.floor(count / 2)]!;
			const inFront = Math.abs(box.y - runner.y) < 0.26 && box.x > runner.x + 0.34 && box.x < runner.x + 0.7;
			return { x: runner.x, speed, inFront };
		}, frames);
		await page.keyboard.down('x');
		await advance(36);
		await page.keyboard.up('x');
		await page.keyboard.down('ArrowRight');
		const from = await advance(6);
		const walk = await advance(10);
		expect(walk.inFront).toBe(true);
		expect(walk.x - from.x).toBeGreaterThan(0.3);
		expect(walk.x - from.x).toBeLessThan(character.stats.walkSpeed * 0.8 / 6);
		await page.keyboard.down('Shift');
		const shift = await advance(2);
		const run = await advance(10);
		expect(run.inFront).toBe(true);
		expect(walk.speed).toBeCloseTo(character.stats.walkSpeed * 0.65, 2);
		expect(run.speed).toBeCloseTo(walk.speed, 2);
		expect(run.x - shift.x).toBeLessThan(character.stats.walkSpeed * 0.8 / 6);
		await page.keyboard.down('x');
		const released = await advance(32);
		const sprint = await advance(10);
		expect(sprint.x - released.x).toBeGreaterThan((walk.x - from.x) * 1.5);
	});
}

test('a carried box clears the plank from the side and cannot suspend a short jump', async ({ page }) => {
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await start(page, 'captain');
	await landOnBox(host, 'box-1');
	const step = (frames: number) => host.evaluate((element, frames) => {
		const game = (element as ZylemGameElement).game!;
		for (let i = 0; i < frames; i++) game.step(1 / 60);
		const stage = game.getCurrentStage()!;
		const runner = stage.getEntityByName('Zuchon')!.getPosition()!;
		const box = stage.getEntityByName('box-1')!.getPosition()!;
		return { x: runner.x, y: runner.y, bottom: box.y - 0.285 };
	}, frames);
	await page.keyboard.down('x');
	const ground = await step(32);
	await page.keyboard.up('x');
	await page.keyboard.down('ArrowLeft');
	await step(36);
	await page.keyboard.up('ArrowLeft');
	const under = await step(8);
	expect(under.x).toBeGreaterThan(6.5);
	expect(under.x).toBeLessThan(8.5);
	await page.keyboard.down('ArrowUp');
	const hop = await step(12);
	await page.keyboard.up('ArrowUp');
	expect(hop.bottom).toBeGreaterThan(ground.bottom + 1);
	expect((await step(90)).y).toBeCloseTo(ground.y, 1);
	await page.keyboard.down('ArrowUp');
	const landed = await step(90);
	await page.keyboard.up('ArrowUp');
	expect(landed.y).toBeCloseTo(ground.y + 3, 1);
	expect(await textOf(host, 'Box action')).toContain('Throw');
});

test('the game lets the runner jump through a floating plank and land on top', async ({ page }) => {
	await page.goto('/demos/zuchons-quest');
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

test('walking off a plank gives the Zuchon a quarter second for one audible jump', async ({ page }) => {
	await trackAudio(page);
	await page.goto('/demos/zuchons-quest');
	const host = await start(page);
	await host.evaluate(element => (element as ZylemGameElement).game!.pause());
	const jumpsHeard = () => page.evaluate(() => performance.getEntriesByName('beacon-effect')
		.filter(mark => Math.abs((mark as PerformanceMark).detail - 0.34) < 0.001).length);
	try {
		for (const { ticks, shouldJump } of [{ ticks: 15, shouldJump: true }, { ticks: 16, shouldJump: false }]) {
			const plankY = await host.evaluate(element => {
				const game = (element as ZylemGameElement).game!;
				const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
				runner.setPosition(31.8, -6, 0);
				for (let i = 0; i < 110; i++) game.step(1 / 60);
				return runner.getPosition()!.y;
			});
			expect(plankY).toBeCloseTo(-6.33, 1);
			await page.keyboard.down('ArrowRight');
			const pressY = await host.evaluate((element, { plankY, ticks }) => {
				const game = (element as ZylemGameElement).game!;
				const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
				// Time from the first downward movement over the lip, allowing for tiny contact corrections.
				const stillOnTop = () => runner.getPosition()!.y >= plankY - 0.02;
				for (let i = 0; i < 40 && stillOnTop(); i++) game.step(1 / 60);
				if (stillOnTop()) throw new Error('The Zuchon did not leave the plank');
				for (let i = 0; i < ticks; i++) game.step(1 / 60);
				return runner.getPosition()!.y;
			}, { plankY, ticks });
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
	await page.goto('/demos/zuchons-quest');
	const host = await start(page);
	await interactive(host);
	await page.keyboard.down('ArrowRight');
	try {
		const motion = await host.evaluate(async element => {
			const game = (element as ZylemGameElement).game!;
			await game.pause();
			const stage = game.getCurrentStage()!;
			const camera = stage.wrappedStage!.cameraRef!.camera;
			const runner = stage.getEntityByName('Zuchon') as ZylemSprite;
			// Flat ground near the middle of Harbor Approach, clear of both camera limits.
			runner.setPosition(29.0, -9.25, 0);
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
	await page.goto('/demos/zuchons-quest');
	const host = await start(page);
	await reach(host, 'coin-01');
	await expect.poll(() => textOf(host, 'Coins')).toBe(`1/${totalCoins}`);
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
	await expect.poll(() => textOf(host, 'Coins')).toBe(`2/${totalCoins}`);
});

test('replaying an edited Creator level keeps the moved coin and renamed gate playable', async ({ page }) => {
	const level = await readCourse('harbor-approach', {
		assets: {
			'copper-coast-tiles.png': '/beacon-run/copper-coast-tiles.png',
			'quest-props.png': '/beacon-run/quest-props.png',
		},
	});
	const coin = level.entities.find(e => e.name === 'coin-01')!;
	coin.pose.position!.x += 0.5;
	level.entities.find(e => e.name === 'harbor-gate')!.name = 'edited-gate';

	await page.goto('/demos/zuchons-quest');
	const host = await start(page);
	const position = await host.evaluate(async (element, document) => {
		const stage = (element as ZylemGameElement).game!.getCurrentStage()!;
		stage.playLevel(document);
		await stage.whenLevelReady();
		return (stage.getEntityByName('coin-01') as ZylemSprite).getPosition()!;
	}, level);
	expect(position.x).toBeCloseTo(coin.pose.position!.x);
	await reach(host, 'coin-01');
	await expect.poll(() => textOf(host, 'Coins')).toBe(`1/${totalCoins}`);
	await reach(host, 'edited-gate');
	await expect.poll(() => textOf(host, 'Heading')).toBe('You Win');
});

function hundredths(time: string | undefined) {
	const match = time?.match(/(\d+):(\d\d)\.(\d\d)$/);
	if (!match) throw new Error('Expected minutes, seconds and hundredths, received ' + time);
	return Number(match[1]) * 6000 + Number(match[2]) * 100 + Number(match[3]);
}

test('the Zuchon pause menu freezes play, changes sound, resumes and confirms quitting', async ({ page }) => {
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await start(page);
	const menu = page.getByRole('dialog', { name: 'Pause menu' });
	await page.keyboard.press('Escape', { delay: 100 });
	await expect(menu).toBeVisible();
	const time = await textOf(host, 'Time');
	await page.keyboard.press('ArrowDown');
	await page.keyboard.press('Enter');
	await menu.getByRole('button', { name: 'Sound on' }).click();
	await expect(menu.getByRole('button', { name: 'Sound off' })).toBeVisible();
	await page.keyboard.press('Escape');
	expect(await textOf(host, 'Time')).toBe(time);
	await menu.getByRole('button', { name: 'Resume' }).click();
	await expect(menu).toBeHidden();
	await expect.poll(() => textOf(host, 'Time')).not.toBe(time);
	await expect.poll(() => textOf(host, 'Sound')).toBe('Sound off');
	await clickButton(page, host, 'Pause');
	await menu.getByRole('button', { name: 'Quit', exact: true }).click();
	await menu.getByRole('button', { name: 'Quit to title' }).click();
	await expectTitle(host);
	await expect(menu).toBeHidden();
});

test('the course timer counts play time and records the split on You Win', async ({ page }) => {
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await start(page);
	await host.evaluate(element => (element as ZylemGameElement).game!.pause());
	const initial = hundredths(await textOf(host, 'Time'));
	await host.evaluate(element => {
		const game = (element as ZylemGameElement).game!;
		for (let i = 0; i < 180; i++) game.step(1 / 60);
	});
	const after = hundredths(await textOf(host, 'Time'));
	expect(after - initial).toBe(300);
	await host.evaluate(element => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
	expect(hundredths(await textOf(host, 'Time'))).toBe(after);
	await host.evaluate(element => (element as ZylemGameElement).game!.resume());
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Heading')).toBe('You Win');
	expect(hundredths(await textOf(host, 'Split 1'))).toBeGreaterThanOrEqual(after);
});

test('clearing Harbor Approach opens You Win and replay starts fresh', async ({ page }) => {
	await page.goto('/demos/zuchons-quest');
	const host = await start(page);
	await reach(host, 'coin-01');
	await expect.poll(() => textOf(host, 'Coins')).toBe(`1/${totalCoins}`);
	await reach(host, 'harbor-spikes');
	await expect.poll(() => textOf(host, 'Lives')).toBe('2');
	await recover(host);
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Heading')).toBe('You Win');
	expect(await textOf(host, 'Final coins')).toBe(`1 / ${totalCoins} coins`);
	const splits = await Promise.all(courses.map((_, i) => textOf(host, 'Split ' + (i + 1))));
	expect(splits.map(hundredths).every(time => time > 0)).toBe(true);
	expect(hundredths(await textOf(host, 'Total time'))).toBe(splits.map(hundredths).reduce((a, b) => a + b));
	await clickButton(page, host, 'Back to title');
	await expectTitle(host);
	await openCharacterSelect(page);
	await clickButton(page, host, 'Start');
	await expect.poll(() => textOf(host, 'Course')).toBe('1 / Harbor Approach');
	await expect.poll(() => textOf(host, 'Coins')).toBe(`0/${totalCoins}`);
	expect(await textOf(host, 'Lives')).toBe('3');
});

test('last life in Harbor Approach opens Game Over and Enter replays', async ({ page }) => {
	await page.goto('/demos/zuchons-quest');
	const host = gameHost(page);
	await expectTitle(host);
	await page.keyboard.press('Enter', { delay: 120 });
	await expect.poll(() => textOf(host, 'Heading')).toBe('Choose your Zuchon');
	await interactive(host);
	await page.keyboard.press('Enter', { delay: 120 });
	await expect.poll(() => textOf(host, 'Course')).toBe('1 / Harbor Approach');
	await reach(host, 'coin-01');
	await expect.poll(() => textOf(host, 'Coins')).toBe(`1/${totalCoins}`);
	for (const remaining of [2, 1]) {
		await reach(host, 'undertow');
		await expect.poll(() => textOf(host, 'Lives')).toBe(String(remaining));
		await recover(host);
	}
	await reach(host, 'undertow');
	await expect.poll(() => textOf(host, 'Heading')).toBe('Game Over');
	expect(await textOf(host, 'Final coins')).toBe(`1 / ${totalCoins} coins`);
	await interactive(host);
	await page.keyboard.press('Enter', { delay: 120 });
	await expect.poll(() => textOf(host, 'Heading')).toBe('Choose your Zuchon');
	await interactive(host);
	await page.keyboard.press('Enter', { delay: 120 });
	await expect.poll(() => textOf(host, 'Course')).toBe('1 / Harbor Approach');
	expect(await textOf(host, 'Lives')).toBe('3');
	expect(await textOf(host, 'Coins')).toBe(`0/${totalCoins}`);
	await page.reload();
	await expectTitle(host);
});

test('the native menu responds to touch in the mobile playfield', async ({ browser }) => {
	const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
		userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 5) AppleWebKit/537.36 Chrome/134.0.0.0 Mobile Safari/537.36' });
	try {
		await page.goto('/demos/zuchons-quest');
		const host = gameHost(page);
		await expectTitle(host);
		const button = await entityCenter(host, 'New game');
		await page.touchscreen.tap(button.x, button.y);
		await expect.poll(() => textOf(host, 'Heading')).toBe('Choose your Zuchon');
		await interactive(host);
		await expect(host.locator('[data-zylem-cursor]')).toHaveCount(0);
		const sound = await buttonCenter(host, 'Sound');
		await page.touchscreen.tap(sound.x, sound.y);
		await expect.poll(() => textOf(host, 'Sound')).toBe('Sound off');
		const card = await entityCenter(host, 'Card princess');
		await page.touchscreen.tap(card.x, card.y);
		await expect.poll(() => host.evaluate(element =>
			((element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName('Card princess') as ZylemRect)
				.options.strokeWidth)).toBe(3);
		const startBtn = await buttonCenter(host, 'Start');
		await page.touchscreen.tap(startBtn.x, startBtn.y);
		await expect.poll(() => textOf(host, 'Course'), { timeout: 12000 }).toBe('1 / Harbor Approach');
		const activeSheet = await host.evaluate(element =>
			(element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName('Zuchon')!.options.sheet?.file);
		expect(activeSheet).toContain('zuchon-princess.png');
		await interactive(host);
		await landOnBox(host, 'box-2');
		await host.evaluate(element => (element as ZylemGameElement).game!.resume());
		const boxButton = page.getByRole('button', { name: 'Box', exact: true });
		await expect.poll(() => textOf(host, 'Box action')).toContain('Lift');
		await boxButton.tap();
		await expect.poll(() => textOf(host, 'Box action')).toContain('Throw');
		await boxButton.tap();
		await expect.poll(() => host.evaluate(element =>
			(element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName('shore-crab-1') === null)).toBe(true);
	} finally { await page.close(); }
});

test('character select can retry an unavailable Tiled course', async ({ page }) => {
	let available = false;
	await page.route('**/beacon-run/harbor-approach.tmj', route => available ?
		route.continue() : route.fulfill({ status: 503, body: 'Unavailable' }));
	await page.goto('/demos/zuchons-quest');
	const host = await openCharacterSelect(page);
	await clickButton(page, host, 'Start');
	await expect.poll(() => textOf(host, 'Notice')).toContain('Try again');
	await expect.poll(async () => (await host.locator('[data-zylem-cursor]').boundingBox())?.width).toBe(36);
	available = true;
	await clickButton(page, host, 'Start');
	await expect.poll(() => textOf(host, 'Course')).toBe('1 / Harbor Approach');
	await expect.poll(() => textOf(host, 'Coins')).toBe(`0/${totalCoins}`);
});

test('the HUD counts coins from Harbor Approach', async ({ page, request }) => {
	const maps = await Promise.all(courses.map(async name =>
		(await request.get('/beacon-run/' + name + '.tmj')).json()));
	expect(maps).toHaveLength(1);
	expect(maps[0].width).toBe(48);
	const objects = maps[0].layers.find((layer: { type: string }) => layer.type === 'objectgroup').objects;
	const withProperty = (name: string, value: string) => objects.filter((object: {
		properties?: { name: string; value: unknown }[];
	}) => object.properties?.some(p => p.name === name && p.value === value));
	const total = withProperty('entityType', 'beacon-coin').length;
	expect(total).toBe(totalCoins);
	await page.goto('/demos/zuchons-quest');
	const host = await start(page);
	expect(await textOf(host, 'Coins')).toBe('0/' + total);
});

test('character select shows only Captain, Princess, and Zoot Suit Rival and remembers selection across runs', async ({ page }) => {
	await page.goto('/demos/zuchons-quest');
	await collapseEditorPanel(page);
	const host = await openCharacterSelect(page);

	const selectedCharacter = () => host.evaluate(element =>
		(element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName('Card captain')
			? (['captain', 'princess', 'zoot-suit-rival'] as const)
				.find(id => ((element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName('Card ' + id) as ZylemRect).options.strokeWidth === 3)
			: null);
	const preview = (id: string) => host.evaluate((element, id) => {
		const stage = (element as ZylemGameElement).game!.getCurrentStage()!;
		const portrait = stage.getEntityByName('Preview ' + id) as ZylemSprite;
		const sprite = portrait.group!.getObjectByProperty('isSprite', true) as Sprite;
		const { offset } = sprite.material.map!;
		return {
			sheet: portrait.options.sheet!.file,
			column: Math.round(offset.x * 6),
			row: 3 - Math.round(offset.y * 4),
		};
	}, id);
	const courseHeroAssets = (column: number) => host.evaluate(async (element, column) => {
		const stage = (element as ZylemGameElement).game!.getCurrentStage()!;
		const runner = stage.getEntityByName('Zuchon') as ZylemSprite;
		const icon = stage.getEntityByName('zuchon icon') as ZylemRect;
		const sheet = new Image();
		sheet.src = '/beacon-run/ui/zuchon-portraits-animated.png';
		await sheet.decode();
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = 24;
		const ctx = canvas.getContext('2d')!;
		ctx.imageSmoothingEnabled = false;
		ctx.drawImage(sheet, column * 64, 0, 64, 64, 0, 0, 24, 24);
		return {
			sheet: runner.options.sheet?.file,
			size: [icon.getWidth(), icon.getHeight()],
			restingFace: icon.options.image === canvas.toDataURL(),
		};
	}, column);

	// Removed characters should not exist on character select.
	for (const removed of ['green-astronaut', 'pachuca', 'purple-astronaut']) {
		expect(await host.evaluate((element, id) =>
			(element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName('Card ' + id), removed)).toBeNull();
	}

	await expect.poll(selectedCharacter).toBe('captain');
	await expect.poll(() => textOf(host, 'Character summary')).toContain('Breaks blocks');
	for (const [id, column] of [['captain', 0], ['princess', 3], ['zoot-suit-rival', 1]] as const) {
		const { x, y } = await entityCenter(host, 'Card ' + id);
		await page.mouse.move(x, y);
		await expect.poll(() => preview(id)).toEqual({
			sheet: expect.stringContaining('zuchon-portraits-animated.png'), column, row: 3,
		});
		await page.mouse.move(x, y - 110);
		await expect.poll(async () => (await preview(id)).row).not.toBe(3);
	}
	expect(await selectedCharacter()).toBe('captain');
	// Navigate single 1x3 row by keyboard: Captain -> Princess -> Zoot Suit Rival -> wraps to Captain.
	await page.keyboard.press('ArrowRight', { delay: 80 });
	await expect.poll(selectedCharacter).toBe('princess');
	await expect.poll(async () => (await preview('princess')).row).toBe(3);
	await expect.poll(() => textOf(host, 'Character summary')).toContain('Floaty fall');
	await page.keyboard.press('ArrowRight', { delay: 80 });
	await expect.poll(selectedCharacter).toBe('zoot-suit-rival');
	await expect.poll(() => textOf(host, 'Character summary')).toContain('Long coyote time');
	await page.keyboard.press('ArrowRight', { delay: 80 });
	await expect.poll(selectedCharacter).toBe('captain');

	// Click Princess card and start with Enter.
	await clickEntity(page, host, 'Card princess');
	await expect.poll(selectedCharacter).toBe('princess');
	await page.keyboard.press('Enter', { delay: 120 });
	await expect.poll(() => textOf(host, 'Course')).toBe('1 / Harbor Approach');
	await interactive(host);

	const harborAssets = await courseHeroAssets(3);
	expect(harborAssets.sheet).toContain('zuchon-princess.png');
	expect(harborAssets.size).toEqual([24, 24]);
	expect(harborAssets.restingFace).toBe(true);

	// Returning through the title keeps Princess selected for the next run.
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Heading')).toBe('You Win');
	await interactive(host);
	await page.keyboard.press('Enter', { delay: 120 });
	await expectTitle(host);
	await openCharacterSelect(page);
	await expect.poll(selectedCharacter).toBe('princess');

	await clickEntity(page, host, 'Card zoot-suit-rival');
	await expect.poll(selectedCharacter).toBe('zoot-suit-rival');
	await clickButton(page, host, 'Start');
	await expect.poll(() => textOf(host, 'Course')).toBe('1 / Harbor Approach');
	await interactive(host);
	const replayAssets = await courseHeroAssets(1);
	expect(replayAssets.sheet).toContain('zuchon-zoot-suit-rival.png');
	expect(replayAssets.restingFace).toBe(true);
});

async function measureHorizontalSpeed(page: Page, host: Locator, moveKey: string, run: boolean) {
	await host.evaluate(async element => {
		const game = (element as ZylemGameElement).game!;
		await game.pause();
		const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
		runner.resetVelocity();
		runner.setPosition(2.4, -9.25, 0);
		for (let i = 0; i < 12; i++) game.step(1 / 60);
	});
	await page.keyboard.down(moveKey);
	if (run) await page.keyboard.down('Shift');
	try {
		return await host.evaluate(element => {
			const game = (element as ZylemGameElement).game!;
			const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
			for (let i = 0; i < 4; i++) game.step(1 / 60);
			// Measure steady speed over half a second. Individual physics ticks
			// can be shortened by contact with the seams between terrain tiles.
			const speeds: number[] = [];
			for (let i = 0; i < 30; i++) {
				const x = runner.getPosition()!.x;
				game.step(1 / 60);
				speeds.push((runner.getPosition()!.x - x) * 60);
			}
			return speeds.sort((a, b) => a - b)[15]!;
		});
	} finally {
		if (run) await page.keyboard.up('Shift');
		await page.keyboard.up(moveKey);
	}
}

test('Shift run boosts speed, and Zoot Suit Rival has wider walk-run variance and longer coyote time', async ({ page }) => {
	await page.goto('/demos/zuchons-quest?screenshot');
	const captainHost = await start(page, 'captain');
	const captainWalk = await measureHorizontalSpeed(page, captainHost, 'ArrowRight', false);
	const captainRun = await measureHorizontalSpeed(page, captainHost, 'ArrowRight', true);
	const captainShiftD = await measureHorizontalSpeed(page, captainHost, 'd', true);
	expect(captainRun).toBeGreaterThan(captainWalk * 1.25);
	expect(Math.abs(captainShiftD - captainRun)).toBeLessThan(0.25);

	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await start(page, 'zoot-suit-rival');
	const walk = await measureHorizontalSpeed(page, host, 'ArrowRight', false);
	const run = await measureHorizontalSpeed(page, host, 'ArrowRight', true);
	expect(walk).toBeLessThan(captainWalk * 0.92);
	expect(run).toBeGreaterThan(captainRun * 1.08);
	expect(run / walk).toBeGreaterThan((captainRun / captainWalk) * 1.25);

	// Longer coyote time (0.36s): still jumps after 20 ticks (0.333s) off the plank lip where Captain failed at 16 ticks.
	await host.evaluate(element => (element as ZylemGameElement).game!.pause());
	try {
		const plankY = await host.evaluate(element => {
			const game = (element as ZylemGameElement).game!;
			const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
			runner.setPosition(31.8, -6, 0);
			for (let i = 0; i < 110; i++) game.step(1 / 60);
			return runner.getPosition()!.y;
		});
		await page.keyboard.down('ArrowRight');
		const pressY = await host.evaluate((element, plankY) => {
			const game = (element as ZylemGameElement).game!;
			const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
			const stillOnTop = () => runner.getPosition()!.y >= plankY - 0.02;
			for (let i = 0; i < 45 && stillOnTop(); i++) game.step(1 / 60);
			if (stillOnTop()) throw new Error('Runner did not leave the plank');
			for (let i = 0; i < 20; i++) game.step(1 / 60);
			return runner.getPosition()!.y;
		}, plankY);
		await page.keyboard.down('ArrowUp');
		const afterY = await host.evaluate(element => {
			const game = (element as ZylemGameElement).game!;
			for (let i = 0; i < 5; i++) game.step(1 / 60);
			return (game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite).getPosition()!.y;
		});
		expect(afterY).toBeGreaterThan(pressY);
	} finally {
		await page.keyboard.up('ArrowUp');
		await page.keyboard.up('ArrowRight');
		await host.evaluate(element => (element as ZylemGameElement).game!.resume());
	}
});

test('Captain breaks blocks and pushes barrels, while Princess does neither', async ({ page }) => {
	async function testBarrelAndBlock(id: string) {
		await page.goto('/demos/zuchons-quest?screenshot');
		const host = await start(page, id);
		await host.evaluate(async element => {
			const game = (element as ZylemGameElement).game!;
			await game.pause();
			const stage = game.getCurrentStage()!;
			const runner = stage.getEntityByName('Zuchon') as ZylemSprite;
			runner.resetVelocity();
			runner.setPosition(12.5, -9.25, 0);
			for (let i = 0; i < 15; i++) game.step(1 / 60);
		});
		const barrelBefore = await host.evaluate(element =>
			(element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName('harbor-barrel-1')!.getPosition()!.x);
		await page.keyboard.down('ArrowRight');
		let barrelAfter: number;
		try {
			barrelAfter = await host.evaluate(element => {
				const game = (element as ZylemGameElement).game!;
				for (let i = 0; i < 45; i++) game.step(1 / 60);
				return game.getCurrentStage()!.getEntityByName('harbor-barrel-1')!.getPosition()!.x;
			});
		} finally {
			await page.keyboard.up('ArrowRight');
		}

		await host.evaluate(element => {
			const game = (element as ZylemGameElement).game!;
			const stage = game.getCurrentStage()!;
			const runner = stage.getEntityByName('Zuchon') as ZylemSprite;
			runner.resetVelocity();
			runner.setPosition(26.4, -9.25, 0);
			for (let i = 0; i < 15; i++) game.step(1 / 60);
		});
		await page.keyboard.down('ArrowRight');
		let blockRemains: boolean;
		try {
			blockRemains = await host.evaluate(element => {
				const game = (element as ZylemGameElement).game!;
				for (let i = 0; i < 35; i++) game.step(1 / 60);
				return game.getCurrentStage()!.getEntityByName('harbor-block-1') !== null;
			});
		} finally {
			await page.keyboard.up('ArrowRight');
			await host.evaluate(element => (element as ZylemGameElement).game!.resume());
		}
		return { barrelMoved: barrelAfter - barrelBefore, blockRemains };
	}

	const captain = await testBarrelAndBlock('captain');
	expect(captain.barrelMoved).toBeGreaterThan(0.5);
	expect(captain.blockRemains).toBe(false);

	const princess = await testBarrelAndBlock('princess');
	expect(Math.abs(princess.barrelMoved)).toBeLessThan(0.01);
	expect(princess.blockRemains).toBe(true);
});

test('Princess floats while holding Jump descending and bounces off shore crabs from above without losing a life', async ({ page }) => {
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await start(page, 'princess');

	async function measureFallDistance(holdJump: boolean) {
		await host.evaluate(async element => {
			const game = (element as ZylemGameElement).game!;
			await game.pause();
			const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
			runner.resetVelocity();
			runner.setPosition(3.2, -2.5, 0);
			// Step past coyote time (0.25s = 15 frames) so holding Jump tests floaty fall rather than a coyote jump.
			for (let i = 0; i < 16; i++) game.step(1 / 60);
		});
		if (holdJump) await page.keyboard.down('ArrowUp');
		try {
			return await host.evaluate(element => {
				const game = (element as ZylemGameElement).game!;
				const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
				const startY = runner.getPosition()!.y;
				for (let i = 0; i < 20; i++) game.step(1 / 60);
				return startY - runner.getPosition()!.y;
			});
		} finally {
			if (holdJump) await page.keyboard.up('ArrowUp');
		}
	}

	const normalFall = await measureFallDistance(false);
	const floatFall = await measureFallDistance(true);
	expect(floatFall).toBeLessThan(normalFall * 0.6);

	// Drop onto shore-crab-1 from above: Princess bounces upward and keeps all 3 lives.
	const bounceResult = await host.evaluate(element => {
		const game = (element as ZylemGameElement).game!;
		const stage = game.getCurrentStage()!;
		const runner = stage.getEntityByName('Zuchon') as ZylemSprite;
		const crab = stage.getEntityByName('shore-crab-1') as ZylemSprite;
		const crabPos = crab.getPosition()!;
		runner.resetVelocity();
		runner.setPosition(crabPos.x, crabPos.y + 1.4, 0);
		let minY = Infinity;
		let bouncedY = -Infinity;
		let sawMin = false;
		for (let i = 0; i < 55; i++) {
			game.step(1 / 60);
			const y = runner.getPosition()!.y;
			if (!sawMin) {
				if (y <= minY) minY = y;
				else { sawMin = true; bouncedY = y; }
			} else {
				bouncedY = Math.max(bouncedY, y);
			}
		}
		return { minY, bouncedY };
	});
	expect(bounceResult.bouncedY).toBeGreaterThan(bounceResult.minY + 1.5);
	expect(await textOf(host, 'Lives')).toBe('3');

	// Grounded sideways contact with the crab still hurts Princess.
	await host.evaluate(element => {
		const game = (element as ZylemGameElement).game!;
		const stage = game.getCurrentStage()!;
		const runner = stage.getEntityByName('Zuchon') as ZylemSprite;
		const crab = stage.getEntityByName('shore-crab-1') as ZylemSprite;
		const crabPos = crab.getPosition()!;
		runner.resetVelocity();
		runner.setPosition(crabPos.x - 1.2, -9.25, 0);
		for (let i = 0; i < 20; i++) game.step(1 / 60);
	});
	await page.keyboard.down('ArrowRight');
	try {
		await host.evaluate(element => {
			const game = (element as ZylemGameElement).game!;
			for (let i = 0; i < 30; i++) game.step(1 / 60);
		});
	} finally {
		await page.keyboard.up('ArrowRight');
		await host.evaluate(element => (element as ZylemGameElement).game!.resume());
	}
	await expect.poll(() => textOf(host, 'Lives')).toBe('2');
});
