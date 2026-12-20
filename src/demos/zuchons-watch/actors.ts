import { registerEntityTypes, type EntityPlacementContext } from '@zylem/game-lib/catalog';
import { createSprite, type ZylemSprite } from '@zylem/game-lib/entity';
import { getGlobal } from '@zylem/game-lib/globals';
import type { Sprite } from 'three';
import { actorFrame, actorSheet, boxSheet, coveSheet, createCharacterSheet, propSheet } from './art';
import { getCharacter, zuchonAnimations } from './characters';
import { COIN_TYPE } from './coins';
import { createLifeUrn, URN_TYPE } from './power-ups';
import { heroName } from './names';
import { boxSize, runnerFrameSize } from './runner';

const crab = ['crab-1', 'crab-2', 'crab-3', 'crab-4'];
const coin = ['coin-1', 'coin-2', 'coin-3', 'coin-4'];
// Zylem displays the first named cell as soon as a sprite is built, even while the iris pauses updates.
function sheetAt(firstCell: number, frames: string[]) {
	return { ...actorSheet, frames: [...Array<null>(firstCell).fill(null), ...frames] };
}
const crabSheet = sheetAt(actorSheet.columns, crab);
const coinSheet = sheetAt(actorSheet.columns + crab.length, coin);
const animated = (name: string, frames: string[], speed: number) => ({ name, frames, speed, loop: true });

// Scale the entire frame by the height of the painted pose inside its transparent padding.
function frameSize(paintedPixels: number, worldHeight: number) {
	const scale = worldHeight / paintedPixels;
	return { x: actorFrame.width * scale, y: actorFrame.height * scale, z: 1 };
}

function paddedSize(width: number, height: number, scale: number) {
	return { x: width * scale, y: height * scale, z: 1 };
}
const propScale = 168 / 160;
const enemyScale = 34 / 32;

function createRunner({ position }: EntityPlacementContext) {
	const character = getCharacter(getGlobal<string>('character'));
	return createSprite({
		position, sheet: createCharacterSheet(character),
		size: { x: runnerFrameSize, y: runnerFrameSize, z: 1 },
		collisionSize: { x: 0.56, y: 1.24, z: 0.5 },
		collision: { lockRotations: true, lockTranslations: [false, false, true] },
		animations: zuchonAnimations,
	});
}

export const RUNNER_TYPE = 'beacon-runner';
export const CRAB_TYPE = 'beacon-crab';
export const BLOCK_TYPE = 'beacon-block';
export const BARREL_TYPE = 'beacon-barrel';

export const BOX_TYPE = 'beacon-box';
export const SPIKES_TYPE = 'beacon-spikes';

export const barrelBounds = new WeakMap<ZylemSprite, { minX: number; maxX: number }>();

function createBlock({ position }: EntityPlacementContext) {
	return createSprite({
		position, sheet: propSheet('block'), size: paddedSize(1, 1, propScale),
		collisionSize: [1, 1, 1], collisionType: BLOCK_TYPE, collision: { static: true },
	});
}

function createBarrel({ position, props }: EntityPlacementContext) {
	const pushLeft = Math.max(0, Number(props.pushLeft ?? 1.5));
	const pushRight = Math.max(0, Number(props.pushRight ?? 1.5));
	const barrel = createSprite({
		position, sheet: propSheet('barrel'), size: paddedSize(1, 0.96, propScale),
		collisionSize: [0.84, 0.96, 0.7], collisionType: BARREL_TYPE, collision: { static: true },
	});
	barrelBounds.set(barrel, { minX: position.x - pushLeft, maxX: position.x + pushRight });
	return barrel;
}

function createBox({ position }: EntityPlacementContext) {
	return createSprite({
		position, sheet: boxSheet, size: [boxSize, boxSize, 1], collisionSize: [boxSize, boxSize, 0.65],
		collisionType: BOX_TYPE,
		collision: { lockRotations: true, lockTranslations: [false, false, true], ccdEnabled: true },
	});
}

function createSpikes({ position }: EntityPlacementContext) {
	return createSprite({
		position, sheet: propSheet('spikes'), size: paddedSize(1, 0.6, propScale), collisionSize: [0.8, 0.55, 0.7],
		collisionType: SPIKES_TYPE, collision: { static: true, sensor: true },
	});
}

function createCoin({ position }: EntityPlacementContext) {
	return createSprite({
		position, sheet: coinSheet, size: frameSize(213, 0.76), collisionType: COIN_TYPE,
		collisionSize: { x: 0.62, y: 0.76, z: 0.6 }, collision: { static: true, sensor: true },
		animations: [animated('spin', coin, 0.13)],
	}).onSetup(({ me }) => {
		// All four coins are centered 159 pixels below the top of the second row.
		const face = me.group?.getObjectByProperty('isSprite', true) as Sprite | undefined;
		if (face) face.center.y = 1 - 159 / actorFrame.height;
	}).onUpdate(({ me, delta }) => me.setAnimation('spin', delta));
}

export const GULL_TYPE = 'beacon-seagull';
const gullHeight = 0.62;

// The low frames are about 30 px tall. Check overlap again when either actor moves.
export function watchGulls(player: ZylemSprite, isDucking: () => boolean, hurt: () => void) {
	player.onCollision(({ other }) => {
		if (other.collisionType !== GULL_TYPE || other.markedForRemoval) return;
		const feet = player.getPosition()!.y - 0.62;
		const bottom = other.getPosition()!.y - gullHeight / 2;
		if (!isDucking() || bottom < feet + runnerFrameSize * 30 / 64) hurt();
	}, { phase: 'stay' });
}

export const COYOTE_TYPE = 'beacon-coyote';
export const isEnemy = (type: unknown) => type === CRAB_TYPE || type === GULL_TYPE || type === COYOTE_TYPE;

const wings = ['wing-1', 'wing-2', 'wing-3', 'wing-4'];
const trot = ['trot-1', 'trot-2', 'trot-3', 'howl'];

function createCrab({ position }: EntityPlacementContext) {
	return createSprite({
		position, sheet: crabSheet, size: frameSize(140, 0.64), collisionType: CRAB_TYPE,
		collisionSize: [0.98, 0.67, 0.6], collision: { static: true, sensor: true },
		animations: [animated('scuttle', crab, 0.14)],
	});
}

function createSeagull({ position }: EntityPlacementContext) {
	return createSprite({
		position, sheet: { ...coveSheet, frames: wings }, size: paddedSize(1.35, 1.35, enemyScale), collisionType: GULL_TYPE,
		collisionSize: [1.1, gullHeight, 0.6], collision: { static: true, sensor: true },
		animations: [animated('fly', [...wings, 'wing-3', 'wing-2'], 0.1)],
	});
}

function createCoyote({ position }: EntityPlacementContext) {
	return createSprite({
		position, sheet: { ...coveSheet, frames: [null, null, null, null, ...trot] },
		size: paddedSize(1.26, 1.26, enemyScale), collisionType: COYOTE_TYPE,
		collisionSize: [1.04, 0.91, 0.6], collision: { static: true, sensor: true },
		animations: [animated('trot', ['trot-1', 'trot-2', 'trot-3', 'trot-2'], 1 / 9)],
	});
}

export function patrol(enemy: ZylemSprite, props: Record<string, unknown>,
	target: () => ZylemSprite | undefined, onHowl: () => void) {
	const home = enemy.getPosition()!;
	const radius = Math.max(0, Number(props.radius ?? 1.5));
	const speed = Math.max(0, Number(props.speed ?? 1.4));
	const gull = enemy.collisionType === GULL_TYPE;
	const coyote = enemy.collisionType === COYOTE_TYPE;
	const animation = gull ? 'fly' : coyote ? 'trot' : 'scuttle';
	let x = home.x;
	let direction = 1;
	let flight = 0;
	let howl = 0;
	let armed = true;
	enemy.onUpdate(({ me, delta }) => {
		if (me.markedForRemoval) return;
		if (coyote) {
			const runner = target()?.getPosition();
			if (runner) {
				const distance = Math.hypot(runner.x - x, runner.y - home.y);
				// Require the player to leave the area before a second howl.
				if (distance > 5) armed = true;
				if (armed && distance < 3.6) {
					armed = false;
					howl = 0.85;
					me.setFlipX(runner.x < x);
					onHowl();
				}
			}
			if (howl > 0) {
				howl -= delta;
				me.setSprite('howl');
				return;
			}
		}
		x = Math.max(home.x - radius, Math.min(home.x + radius, x + direction * speed * delta));
		if (x >= home.x + radius) direction = -1;
		else if (x <= home.x - radius) direction = 1;
		flight += delta;
		me.setPosition(x, home.y + (gull ? Math.sin(flight * 2.6) * 0.8 : 0), home.z);
		me.setFlipX(direction < 0);
		me.setAnimation(animation, delta);
	});
}

// Every game on the page shares Zylem's entity catalog.
let activeCourses = 0;
let unregister: (() => void) | undefined;

export function registerCoastActors() {
	unregister ??= registerEntityTypes([
		{ id: RUNNER_TYPE, label: heroName, create: createRunner },
		{ id: COIN_TYPE, label: 'Coastal coin', create: createCoin },
		{ id: CRAB_TYPE, label: 'Shore crab', defaultProps: { radius: 1.5, speed: 1.4 }, create: createCrab },
		{ id: GULL_TYPE, label: 'Seagull', defaultProps: { radius: 2.1, speed: 2.2 }, create: createSeagull },
		{ id: COYOTE_TYPE, label: 'Howling coyote', defaultProps: { radius: 0.8, speed: 1.3 }, create: createCoyote },
		{ id: URN_TYPE, label: 'Life urn', create: createLifeUrn },
		{ id: BOX_TYPE, label: 'Throwable box', create: createBox },
		{ id: SPIKES_TYPE, label: 'Spikes', create: createSpikes },
		{ id: BLOCK_TYPE, label: 'Breakable block', create: createBlock },
		{ id: BARREL_TYPE, label: 'Pushable barrel', defaultProps: { pushLeft: 1.5, pushRight: 1.5 }, create: createBarrel },
	]);
	activeCourses++;
	return () => {
		if (--activeCourses === 0) {
			unregister?.();
			unregister = undefined;
		}
	};
}
