import { expect, test, type Locator, type Page } from '@playwright/test';
import type { createParticleSystem, ZylemRect, ZylemSprite, ZylemText, ZylemZone } from '@zylem/game-lib/entity';
import type { ZylemGameElement } from '@zylem/game-lib/web-components';
import type { Sprite } from 'three';
import { courses, readCourse } from '../../repo-actions/read-zuchons-watch-course';
import { characters, type CharacterId } from '../../src/demos/zuchons-watch/characters';

const totalCoins = 12 + 24 + 8 * 7;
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

async function expectTitle(host: Locator, winners: CharacterId[] = []) {
	await expect.poll(() => host.evaluate((element, ids) => {
		const stage = (element as ZylemGameElement).game?.getCurrentStage();
		if (!stage?.getEntityByName('Zuchons Quest')) return;
		// Sample each title texture separately so overlapping sprites can't hide a color error.
		const sample = document.createElement('canvas');
		sample.width = sample.height = 32;
		const ctx = sample.getContext('2d', { willReadFrequently: true })!;
		const layers = ['Title background', 'Zuchons Quest', ...ids.map(id => 'Title ' + id)];
		return layers.map(name => {
			const sprite = stage.getEntityByName(name) as ZylemSprite;
			const layer = sprite?.group?.children[0] as Sprite | undefined;
			const image = layer?.material.map?.image as CanvasImageSource | undefined;
			if (!sprite?.group?.visible || !layer?.visible || !image) return;
			ctx.clearRect(0, 0, 32, 32);
			ctx.drawImage(image, 0, 0, 32, 32);
			const { data } = ctx.getImageData(0, 0, 32, 32);
			const inColor = data.some((r, i) => i % 4 === 0 && data[i + 3]! > 128 &&
				(Math.abs(r - data[i + 1]!) > 10 || Math.abs(r - data[i + 2]!) > 10));
			return [sprite.options.images?.[0]?.file.split('/').pop(), inColor];
		});
	}, characters.map(c => c.id))).toEqual([
		['quest-background.png', characters.every(c => winners.includes(c.id))], ['quest-logo.png', true],
		...characters.map(({ id }) => [`quest-${id}.png`, winners.includes(id)]),
	]);
	await interactive(host);
}

async function expectFittedTitle(host: Locator) {
	const bounds = await host.evaluate(element => {
		const stage = (element as ZylemGameElement).game!.getCurrentStage()!;
		const camera = stage.wrappedStage!.cameraRef!.camera;
		const group = (stage.getEntityByName('Title background') as ZylemSprite).group!;
		const corner = (x: number, y: number) => group.localToWorld(group.position.clone().set(x, y, 0)).project(camera);
		const topLeft = corner(-724, 543);
		const bottomRight = corner(724, -543);
		return [topLeft.x, topLeft.y, bottomRight.x, bottomRight.y];
	});
	expect(bounds[0]).toBeCloseTo(-bounds[2]!, 4);
	expect(bounds[1]).toBeCloseTo(1, 4);
	expect(bounds[3]).toBeCloseTo(-1, 4);
	expect(bounds[2]).toBeLessThanOrEqual(1.0001);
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
	await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
	await interactive(host);
	expect(await loops()).toEqual({ durations: [45, 32, 36], stops: 2 });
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

test('both old links show the grayscale cast and landscape with a color logo', async ({ page }) => {
	for (const slug of ['beacon-run', 'zuchons-watch']) {
		await page.goto(`/demos/${slug}?from=bookmark#play`);
		await expect(page).toHaveURL(/\/demos\/zuchons-quest\?from=bookmark#play$/);
		const host = gameHost(page);
		await expectTitle(host);
		await expectFittedTitle(host);
		for (const name of ['Heading', 'Description', 'New game', 'Sound', 'Move controls', 'Touch controls']) {
			expect(await textOf(host, name)).toBeUndefined();
		}
		await expect(page.getByText('Zuchons Quest', { exact: true }).first()).toBeAttached();
	}
});

test('the first two courses reveal the coin and crab artwork before the first gameplay update', async ({ page }) => {
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await openCharacterSelect(page);
	for (const { enter, ...counts } of [
		{ enter: () => clickButton(page, host, 'Start'), coins: 12, crabs: 1 },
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
	const immune = id === 'zoot-suit-rival' || id === 'pachuca';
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

test('running kicks up dust at the feet and jumping leaves it behind', async ({ page }) => {
	await page.goto('/demos/zuchons-quest?screenshot');
	const host = await start(page);
	await host.evaluate(element => (element as ZylemGameElement).game!.pause());
	const step = (ticks: number) => host.evaluate((element, ticks) => {
		const game = (element as ZylemGameElement).game!;
		for (let i = 0; i < ticks; i++) game.step(1 / 60);
		const stage = game.getCurrentStage()!;
		const dust = stage.getEntityByName('Running dust') as ReturnType<typeof createParticleSystem> | undefined;
		return { dust: dust?.isPlaying() ? dust.getPosition() : null, player: stage.getEntityByName('Zuchon')!.getPosition()! };
	}, ticks);
	await page.keyboard.down('ArrowRight');
	expect((await step(10)).dust).toBeNull();
	await page.keyboard.down('Shift');
	const running = await step(9);
	expect(running.dust).toBeTruthy();
	expect(running.dust!.x).toBeLessThan(running.player.x);
	expect(running.dust!.y).toBeCloseTo(running.player.y - 0.56, 1);
	await page.keyboard.down('ArrowUp');
	expect((await step(23)).dust).toBeNull();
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
	await step(42);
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
	await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
});

async function finishFromCopperCoast(host: Locator) {
	const courses = [
		"3 / Captain's Cove", '4 / Lighthouse Pier', '5 / Swing Street', '6 / Jazz Row',
		'7 / Crown Gardens', '8 / Rose Terrace', '9 / Lunar Lookout', '10 / Station Deck',
	];
	await reach(host, 'lighthouse-door');
	for (const course of courses) {
		await expect.poll(() => textOf(host, 'Course')).toBe(course);
		await interactive(host);
		await expect.poll(() => host.evaluate(element => {
			const stage = (element as ZylemGameElement).game!.getCurrentStage();
			return Boolean(stage?.getEntityByName('Zuchon') && stage.getEntityByName('coin-01'));
		})).toBe(true);
		await reach(host, 'course-exit');
	}
}

function hundredths(time: string | undefined) {
	const match = time?.match(/(\d+):(\d\d)\.(\d\d)$/);
	if (!match) throw new Error('Expected minutes, seconds and hundredths, received ' + time);
	return Number(match[1]) * 6000 + Number(match[2]) * 100 + Number(match[3]);
}

test('the course timer counts play time and resets at the next gate', async ({ page }) => {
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
	await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
	expect(hundredths(await textOf(host, 'Time'))).toBeLessThan(100);
});

test('coins and lives carry through the lunar finale and replay starts fresh', async ({ page }) => {
	test.setTimeout(90_000);
	await page.goto('/demos/zuchons-quest');
	const host = await start(page);
	await reach(host, 'coin-01');
	await expect.poll(() => textOf(host, 'Coins')).toBe(`1/${totalCoins}`);
	await reach(host, 'harbor-spikes');
	await expect.poll(() => textOf(host, 'Lives')).toBe('2');
	await recover(host);
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
	expect(await textOf(host, 'Lives')).toBe('2');
	await reach(host, 'coin-01');
	await expect.poll(() => textOf(host, 'Coins')).toBe(`2/${totalCoins}`);
	await reach(host, 'trail-flag');
	await expect.poll(() => textOf(host, 'Notice')).toBe('Checkpoint reached');
	await reach(host, 'undertow');
	await expect.poll(() => textOf(host, 'Lives')).toBe('1');
	await recover(host);
	const respawnX = await host.evaluate(element =>
		((element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite).getPosition()!.x);
	expect(respawnX).toBeCloseTo(35.5, 1);
	await finishFromCopperCoast(host);
	await expect.poll(() => textOf(host, 'Heading')).toBe('You Win');
	expect(await textOf(host, 'Final coins')).toBe(`2 / ${totalCoins} coins`);
	const splits = await Promise.all(courses.map((_, i) => textOf(host, 'Split ' + (i + 1))));
	expect(splits.map(hundredths).every(time => time > 0)).toBe(true);
	expect(hundredths(await textOf(host, 'Total time'))).toBe(splits.map(hundredths).reduce((a, b) => a + b));
	await clickButton(page, host, 'Back to title');
	await expectTitle(host, ['captain']);
	await openCharacterSelect(page);
	await clickButton(page, host, 'Start');
	await expect.poll(() => textOf(host, 'Course')).toBe('1 / Harbor Approach');
	await expect.poll(() => textOf(host, 'Coins')).toBe(`0/${totalCoins}`);
	expect(await textOf(host, 'Lives')).toBe('3');
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
	await reach(host, 'coin-01');
	await expect.poll(() => textOf(host, 'Coins')).toBe(`1/${totalCoins}`);
});

for (const level of [1, 2]) {
	test('last life in level ' + level + ' opens Game Over and Enter replays', async ({ page }) => {
		await page.goto('/demos/zuchons-quest');
		const host = gameHost(page);
		await expectTitle(host);
		await page.keyboard.press('Enter', { delay: 120 });
		await expect.poll(() => textOf(host, 'Heading')).toBe('Choose your Zuchon');
		await interactive(host);
		await page.keyboard.press('Enter', { delay: 120 });
		await expect.poll(() => textOf(host, 'Course')).toBe('1 / Harbor Approach');
		if (level === 2) {
			await reach(host, 'harbor-gate');
			await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
		}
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
}

test('the native menu responds to touch in the mobile playfield', async ({ browser }) => {
	const page = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
		userAgent: 'Mozilla/5.0 (Linux; Android 13; Pixel 5) AppleWebKit/537.36 Chrome/134.0.0.0 Mobile Safari/537.36' });
	try {
		await page.goto('/demos/zuchons-quest');
		const host = gameHost(page);
		await expectTitle(host);
		await expectFittedTitle(host);
		const button = await entityCenter(host, 'New game');
		await page.touchscreen.tap(button.x, button.y);
		await expect.poll(() => textOf(host, 'Heading')).toBe('Choose your Zuchon');
		await interactive(host);
		await expect(host.locator('[data-zylem-cursor]')).toHaveCount(0);
		const sound = await buttonCenter(host, 'Sound');
		await page.touchscreen.tap(sound.x, sound.y);
		await expect.poll(() => textOf(host, 'Sound')).toBe('Sound off');
		const card = await entityCenter(host, 'Card pachuca');
		await page.touchscreen.tap(card.x, card.y);
		await expect.poll(() => host.evaluate(element =>
			((element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName('Card pachuca') as ZylemRect)
				.options.strokeWidth)).toBe(3);
		const startBtn = await buttonCenter(host, 'Start');
		await page.touchscreen.tap(startBtn.x, startBtn.y);
		await expect.poll(() => textOf(host, 'Course'), { timeout: 12000 }).toBe('1 / Harbor Approach');
		const activeSheet = await host.evaluate(element =>
			(element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName('Zuchon')!.options.sheet?.file);
		expect(activeSheet).toContain('zuchon-pachuca.png');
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

test('the HUD counts all ten Tiled courses and Copper Coast is twice as long as Harbor Approach', async ({ page, request }) => {
	const maps = await Promise.all(courses.map(async name =>
		(await request.get('/beacon-run/' + name + '.tmj')).json()));
	expect(maps).toHaveLength(10);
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
	await page.goto('/demos/zuchons-quest');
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
		await page.goto('/demos/zuchons-quest?screenshot');
		const host = gameHost(page);
		await expectTitle(host);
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
		expect(await blends()).toBe(2);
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
		await expect.poll(blends).toBe(3);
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
	await page.goto('/demos/zuchons-quest');
	const host = await start(page);
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Notice')).toContain('retry');
	expect(await textOf(host, 'Lives')).toBe('3');
	available = true;
	await reach(host, 'coin-08');
	await expect.poll(() => textOf(host, 'Coins')).toBe(`1/${totalCoins}`);
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
	expect(await textOf(host, 'Coins')).toBe(`1/${totalCoins}`);
});

test('the sixth distinct winner restores the title landscape', async ({ page }) => {
	test.setTimeout(90_000);
	const winners = characters.filter(c => c.id !== 'captain').map(c => c.id);
	await page.addInitScript(ids => {
		for (const id of ids) sessionStorage.setItem('zuchons-quest:won:' + id, '1');
	}, winners);
	await page.goto('/demos/zuchons-quest');
	const host = gameHost(page);
	await expectTitle(host, winners);
	await start(page, 'captain');
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
	await finishFromCopperCoast(host);
	await expect.poll(() => textOf(host, 'Heading')).toBe('You Win');
	await clickButton(page, host, 'Back to title');
	await expectTitle(host, [...winners, 'captain']);
});

test('character select keeps the runner across courses and both winners stay in color through reload', async ({ page }) => {
	test.setTimeout(150_000);
	await page.goto('/demos/zuchons-quest');
	await collapseEditorPanel(page);
	const host = await openCharacterSelect(page);

	const selectedCharacter = () => host.evaluate(element =>
		(element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName('Card captain')
			? (['captain', 'zoot-suit-rival', 'green-astronaut', 'princess', 'pachuca', 'purple-astronaut'] as const)
				.find(id => ((element as ZylemGameElement).game!.getCurrentStage()!.getEntityByName('Card ' + id) as ZylemRect).options.strokeWidth === 3)
			: null);
	const courseHeroAssets = () => host.evaluate(element => {
		const stage = (element as ZylemGameElement).game!.getCurrentStage()!;
		const runner = stage.getEntityByName('Zuchon') as ZylemSprite;
		const icon = stage.getEntityByName('zuchon icon') as ZylemRect;
		return { sheet: runner.options.sheet?.file, icon: icon.options.image };
	});

	await expect.poll(selectedCharacter).toBe('captain');
	await expect.poll(() => textOf(host, 'Character summary')).toContain('Breaks blocks');
	// Navigate 3x2 grid by keyboard: Captain (0,0) -> right -> Zoot Suit Rival (1,0) -> down -> Pachuca (1,1).
	await page.keyboard.press('ArrowRight', { delay: 80 });
	await expect.poll(selectedCharacter).toBe('zoot-suit-rival');
	await expect.poll(() => textOf(host, 'Character summary')).toContain('Long coyote time');
	await page.keyboard.press('ArrowDown', { delay: 80 });
	await expect.poll(selectedCharacter).toBe('pachuca');

	// Click Princess card and start with Enter.
	await clickEntity(page, host, 'Card princess');
	await expect.poll(selectedCharacter).toBe('princess');
	await expect.poll(() => textOf(host, 'Character summary')).toContain('Floaty fall');
	await page.keyboard.press('Enter', { delay: 120 });
	await expect.poll(() => textOf(host, 'Course')).toBe('1 / Harbor Approach');
	await interactive(host);

	const harborAssets = await courseHeroAssets();
	expect(harborAssets.sheet).toContain('zuchon-princess.png');
	expect(harborAssets.icon).toContain('zuchon-princess-icon.png');

	// Selected Zuchon persists into Copper Coast.
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
	await interactive(host);
	const coastAssets = await courseHeroAssets();
	expect(coastAssets.sheet).toContain('zuchon-princess.png');
	expect(coastAssets.icon).toContain('zuchon-princess-icon.png');

	// Returning through the title keeps Princess selected for the next run.
	await finishFromCopperCoast(host);
	await expect.poll(() => textOf(host, 'Heading')).toBe('You Win');
	await interactive(host);
	await page.keyboard.press('Enter', { delay: 120 });
	await expectTitle(host, ['princess']);
	await openCharacterSelect(page);
	await expect.poll(selectedCharacter).toBe('princess');

	await clickEntity(page, host, 'Card purple-astronaut');
	await expect.poll(selectedCharacter).toBe('purple-astronaut');
	await clickButton(page, host, 'Start');
	await expect.poll(() => textOf(host, 'Course')).toBe('1 / Harbor Approach');
	await interactive(host);
	const replayAssets = await courseHeroAssets();
	expect(replayAssets.sheet).toContain('zuchon-purple-astronaut.png');
	expect(replayAssets.icon).toContain('zuchon-purple-astronaut-icon.png');
	await reach(host, 'harbor-gate');
	await expect.poll(() => textOf(host, 'Course')).toBe('2 / Copper Coast');
	await finishFromCopperCoast(host);
	await expect.poll(() => textOf(host, 'Heading')).toBe('You Win');
	await clickButton(page, host, 'Back to title');
	await expectTitle(host, ['princess', 'purple-astronaut']);
	await page.reload();
	await expectTitle(host, ['princess', 'purple-astronaut']);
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

test('Shift run boosts speed, and Zoot Suit Rival & Pachuca have wider walk-run variance and longer coyote time', async ({ page }) => {
	await page.goto('/demos/zuchons-quest?screenshot');
	const captainHost = await start(page, 'captain');
	const captainWalk = await measureHorizontalSpeed(page, captainHost, 'ArrowRight', false);
	const captainRun = await measureHorizontalSpeed(page, captainHost, 'ArrowRight', true);
	const captainShiftD = await measureHorizontalSpeed(page, captainHost, 'd', true);
	expect(captainRun).toBeGreaterThan(captainWalk * 1.25);
	expect(Math.abs(captainShiftD - captainRun)).toBeLessThan(0.25);

	for (const id of ['zoot-suit-rival', 'pachuca'] as const) {
		await page.goto('/demos/zuchons-quest?screenshot');
		const host = await start(page, id);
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
	}
});

test('Purple Astronaut can double jump in mid-air and Green Astronaut jumps higher than Captain', async ({ page }) => {
	async function measureSingleJumpHeight(id: string) {
		await page.goto('/demos/zuchons-quest?screenshot');
		const host = await start(page, id);
		const ground = await host.evaluate(async element => {
			const game = (element as ZylemGameElement).game!;
			await game.pause();
			const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
			runner.setPosition(3.2, -9.25, 0);
			for (let i = 0; i < 20; i++) game.step(1 / 60);
			return runner.getPosition()!.y;
		});
		await page.keyboard.down('ArrowUp');
		try {
			const peak = await host.evaluate(element => {
				const game = (element as ZylemGameElement).game!;
				const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
				let maxY = -Infinity;
				for (let i = 0; i < 50; i++) {
					game.step(1 / 60);
					maxY = Math.max(maxY, runner.getPosition()!.y);
				}
				return maxY;
			});
			return { host, ground, height: peak - ground };
		} finally {
			await page.keyboard.up('ArrowUp');
			await host.evaluate(element => (element as ZylemGameElement).game!.resume());
		}
	}

	const captain = await measureSingleJumpHeight('captain');
	const green = await measureSingleJumpHeight('green-astronaut');
	expect(green.height).toBeGreaterThan(captain.height + 0.6);

	await trackAudio(page);
	await page.goto('/demos/zuchons-quest?screenshot');
	const purpleHost = await start(page, 'purple-astronaut');
	const jumpsHeard = () => page.evaluate(() => performance.getEntriesByName('beacon-effect')
		.filter(mark => Math.abs((mark as PerformanceMark).detail - 0.34) < 0.001).length);
	const ground = await purpleHost.evaluate(async element => {
		const game = (element as ZylemGameElement).game!;
		await game.pause();
		const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
		runner.setPosition(3.2, -9.25, 0);
		for (let i = 0; i < 20; i++) game.step(1 / 60);
		return runner.getPosition()!.y;
	});
	const cuesBefore = await jumpsHeard();
	await page.keyboard.down('ArrowUp');
	try {
		const firstPeak = await purpleHost.evaluate(element => {
			const game = (element as ZylemGameElement).game!;
			const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
			let maxY = -Infinity;
			for (let i = 0; i < 28; i++) {
				game.step(1 / 60);
				maxY = Math.max(maxY, runner.getPosition()!.y);
			}
			return maxY;
		});
		await page.keyboard.up('ArrowUp');
		await purpleHost.evaluate(element => {
			const game = (element as ZylemGameElement).game!;
			for (let i = 0; i < 3; i++) game.step(1 / 60);
		});
		await page.keyboard.down('ArrowUp');
		const secondPeak = await purpleHost.evaluate(element => {
			const game = (element as ZylemGameElement).game!;
			const runner = game.getCurrentStage()!.getEntityByName('Zuchon') as ZylemSprite;
			let maxY = -Infinity;
			for (let i = 0; i < 35; i++) {
				game.step(1 / 60);
				maxY = Math.max(maxY, runner.getPosition()!.y);
			}
			return maxY;
		});
		expect(secondPeak - ground).toBeGreaterThan((firstPeak - ground) + 1.5);
		expect(await jumpsHeard() - cuesBefore).toBe(2);
	} finally {
		await page.keyboard.up('ArrowUp');
		await purpleHost.evaluate(element => (element as ZylemGameElement).game!.resume());
	}
});

test('Captain breaks blocks and pushes barrels, while Green Astronaut pushes barrels without breaking blocks', async ({ page }) => {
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

	const green = await testBarrelAndBlock('green-astronaut');
	expect(green.barrelMoved).toBeGreaterThan(0.4);
	expect(green.blockRemains).toBe(true);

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
