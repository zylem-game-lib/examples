import { Platformer2DBehavior, Platformer2DState, type Platformer2DEntity } from '@zylem/game-lib/behavior';
import { registerEntityTypes, type EntityPlacementContext } from '@zylem/game-lib/catalog';
import {
	createBox, createCylinder, createSprite,
	type ZylemBox, type ZylemCylinder, type ZylemSprite,
} from '@zylem/game-lib/entity';
import { getGlobal } from '@zylem/game-lib/globals';
import { CanvasTexture, Mesh, MeshBasicMaterial, NearestFilter, SRGBColorSpace, type Sprite } from 'three';
import { actorFrame, actorSheet, createCharacterSheet } from './art';
import { getCharacter, zuchonAnimations, zuchonSheetSpec } from './characters';
import { COIN_TYPE } from './coins';
import { heroName } from './names';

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

const runnerFrameSize = zuchonSheetSpec.frameSize * (1.28 / zuchonSheetSpec.paintedHeight);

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

export function controlRunner(player: ZylemSprite, canMove: () => boolean, onJump: () => void) {
	const { stats } = getCharacter(getGlobal<string>('character'));
	const movement = player.use(Platformer2DBehavior, {
		...stats,
		useAttachedCollider: false, shape: { halfHeight: 0.34, radius: 0.28 },
	});
	let lastJumpCount = 0;
	let lastAxis = 0;
	let lastRunning = false;
	player.onUpdate(({ me, inputs, delta }) => {
		const intent = (me as Partial<Platformer2DEntity>).$platformer2D;
		if (!intent) return;
		const active = canMove();
		const axis = active ? inputs.p1.axes.Horizontal.value : 0;
		const running = active && inputs.p1.buttons.B.held > 0;
		lastAxis = axis;
		lastRunning = running;
		intent.moveX = axis;
		intent.run = running;
		intent.jump = active && inputs.p1.buttons.A.held > 0;
		if (Math.abs(axis) > 0.1) me.setFlipX(axis < 0);
		const state = movement.getState();
		const jumpCount = movement.getJumpCount();
		const jumping = state === Platformer2DState.Jumping;
		if (active && jumpCount > lastJumpCount) {
			onJump();
			if (jumpCount > 1) me.setSprite('jump-1');
		}
		lastJumpCount = jumpCount;
		if (movement.isGrounded()) {
			const animDelta = state === Platformer2DState.Running ? delta * 1.35 : delta;
			me.setAnimation(Math.abs(axis) > 0.1 ? 'run' : 'idle', animDelta);
		} else if (jumping) {
			me.setAnimation('jump', delta);
		} else {
			me.setSprite('jump-5');
		}
	});
	return {
		movement,
		getMoveX: () => lastAxis,
		isRunning: () => lastRunning,
	};
}

export const RUNNER_TYPE = 'beacon-runner';
export const CRAB_TYPE = 'beacon-crab';
export const BLOCK_TYPE = 'beacon-block';
export const BARREL_TYPE = 'beacon-barrel';

export interface BarrelBounds {
	minX: number;
	maxX: number;
}

export const barrelBounds = new WeakMap<ZylemCylinder, BarrelBounds>();

let cachedBlockMaterial: MeshBasicMaterial | undefined;
let cachedBarrelMaterial: MeshBasicMaterial | undefined;

function buildCanvasMaterial(paint: (ctx: CanvasRenderingContext2D) => void) {
	const canvas = document.createElement('canvas');
	canvas.width = 64;
	canvas.height = 64;
	const ctx = canvas.getContext('2d');
	if (ctx) paint(ctx);
	const texture = new CanvasTexture(canvas);
	texture.colorSpace = SRGBColorSpace;
	texture.magFilter = NearestFilter;
	texture.minFilter = NearestFilter;
	return new MeshBasicMaterial({ map: texture });
}

function getBlockMaterial() {
	return (cachedBlockMaterial ??= buildCanvasMaterial(ctx => {
		ctx.fillStyle = '#b96f3f';
		ctx.fillRect(0, 0, 64, 64);
		ctx.fillStyle = '#d48d57';
		ctx.fillRect(4, 4, 56, 8);
		ctx.fillRect(4, 4, 8, 56);
		ctx.fillStyle = '#854824';
		ctx.fillRect(4, 54, 56, 6);
		ctx.fillRect(54, 4, 6, 56);
		ctx.strokeStyle = '#532a14';
		ctx.lineWidth = 4;
		ctx.strokeRect(2, 2, 60, 60);
		ctx.beginPath();
		ctx.moveTo(2, 32);
		ctx.lineTo(62, 32);
		ctx.moveTo(32, 2);
		ctx.lineTo(32, 32);
		ctx.moveTo(16, 32);
		ctx.lineTo(16, 62);
		ctx.moveTo(48, 32);
		ctx.lineTo(48, 62);
		ctx.stroke();
		ctx.strokeStyle = '#2f160a';
		ctx.lineWidth = 3;
		ctx.beginPath();
		ctx.moveTo(12, 12);
		ctx.lineTo(26, 24);
		ctx.lineTo(21, 38);
		ctx.lineTo(38, 48);
		ctx.lineTo(50, 54);
		ctx.stroke();
	}));
}

function getBarrelMaterial() {
	return (cachedBarrelMaterial ??= buildCanvasMaterial(ctx => {
		ctx.fillStyle = '#8e552c';
		ctx.fillRect(0, 0, 64, 64);
		for (let x = 0; x < 64; x += 8) {
			ctx.fillStyle = x % 16 === 0 ? '#9c6034' : '#7f4a24';
			ctx.fillRect(x, 0, 7, 64);
			ctx.fillStyle = '#4e2b14';
			ctx.fillRect(x + 7, 0, 1, 64);
		}
		ctx.fillStyle = '#2f3846';
		ctx.fillRect(0, 10, 64, 8);
		ctx.fillRect(0, 46, 64, 8);
		ctx.fillStyle = '#6f7e91';
		for (let x = 6; x < 64; x += 16) {
			ctx.fillRect(x, 13, 3, 3);
			ctx.fillRect(x, 49, 3, 3);
		}
	}));
}

function applyUnlitMaterial(entity: ZylemBox | ZylemCylinder, material: MeshBasicMaterial) {
	entity.group?.traverse(object => {
		if (object instanceof Mesh) object.material = material;
	});
}

function createBlock({ position }: EntityPlacementContext) {
	return createBox({
		position,
		size: { x: 1, y: 1, z: 1 },
		collisionType: BLOCK_TYPE,
		collision: { static: true },
	}).onSetup(({ me }) => applyUnlitMaterial(me, getBlockMaterial()));
}

function createBarrel({ position, props }: EntityPlacementContext) {
	const pushLeft = Math.max(0, Number(props.pushLeft ?? 1.5));
	const pushRight = Math.max(0, Number(props.pushRight ?? 1.5));
	const barrel = createCylinder({
		position,
		radiusTop: 0.42,
		radiusBottom: 0.42,
		height: 0.96,
		radialSegments: 16,
		collisionType: BARREL_TYPE,
		collision: { static: true },
	}).onSetup(({ me }) => applyUnlitMaterial(me, getBarrelMaterial()));
	barrelBounds.set(barrel, { minX: position.x - pushLeft, maxX: position.x + pushRight });
	return barrel;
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

function createCrab({ position, props }: EntityPlacementContext) {
	const radius = Math.max(0, Number(props.radius));
	const speed = Math.max(0, Number(props.speed));
	const left = position.x - radius;
	const right = position.x + radius;
	let x = position.x;
	let direction = 1;
	return createSprite({
		position, sheet: crabSheet, size: frameSize(140, 0.64), collisionType: CRAB_TYPE,
		collisionSize: { x: 0.98, y: 0.67, z: 0.6 }, collision: { static: true, sensor: true },
		animations: [animated('scuttle', crab, 0.14)],
	}).onUpdate(({ me, delta }) => {
		x = Math.max(left, Math.min(right, x + direction * speed * delta));
		if (x >= right) direction = -1;
		else if (x <= left) direction = 1;
		me.setPosition(x, position.y, position.z);
		me.setFlipX(direction < 0);
		me.setAnimation('scuttle', delta);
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
