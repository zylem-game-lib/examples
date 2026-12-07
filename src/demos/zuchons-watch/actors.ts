import { Platformer2DBehavior, Platformer2DState, type Platformer2DEntity } from '@zylem/game-lib/behavior';
import { registerEntityTypes, type EntityPlacementContext } from '@zylem/game-lib/catalog';
import { createSprite, type ZylemSprite } from '@zylem/game-lib/entity';
import type { Sprite } from 'three';
import { actorFrame, actorSheet } from './art';
import { COIN_TYPE } from './coins';
import { heroName } from './names';

const idle = ['idle-1', 'idle-2'];
const run = ['run-1', 'run-2', 'run-3', 'run-4'];
const crab = ['crab-1', 'crab-2', 'crab-3', 'crab-4'];
const coin = ['coin-1', 'coin-2', 'coin-3', 'coin-4'];
// Zylem displays the first named cell as soon as a sprite is built, even while the iris pauses updates.
function sheetAt(firstCell: number, frames: string[]) {
	return { ...actorSheet, frames: [...Array<null>(firstCell).fill(null), ...frames] };
}
const runnerSheet = sheetAt(0, [...idle, ...run, 'rise', 'fall']);
const crabSheet = sheetAt(actorSheet.columns, crab);
const coinSheet = sheetAt(actorSheet.columns + crab.length, coin);
const animated = (name: string, frames: string[], speed: number) => ({ name, frames, speed, loop: true });

// Scale the entire frame by the height of the painted pose inside its transparent padding.
function frameSize(paintedPixels: number, worldHeight: number) {
	const scale = worldHeight / paintedPixels;
	return { x: actorFrame.width * scale, y: actorFrame.height * scale, z: 1 };
}

function createRunner({ position }: EntityPlacementContext) {
	return createSprite({
		position, sheet: runnerSheet,
		size: frameSize(263, 1.28), collisionSize: { x: 0.56, y: 1.24, z: 0.5 },
		collision: { lockRotations: true, lockTranslations: [false, false, true] },
		animations: [animated('idle', idle, 0.38), animated('run', run, 0.095)],
	});
}

export function controlRunner(player: ZylemSprite, canMove: () => boolean, onJump: () => void) {
	const movement = player.use(Platformer2DBehavior, {
		walkSpeed: 6.8, runSpeed: 6.8, jumpForce: 13.4, gravity: 27.5,
		maxJumps: 1, coyoteTime: 0.25, jumpBufferTime: 0.12, jumpCutMultiplier: 0.48,
		useAttachedCollider: false, shape: { halfHeight: 0.34, radius: 0.28 },
	});
	let wasJumping = false;
	player.onUpdate(({ me, inputs, delta }) => {
		const intent = (me as Partial<Platformer2DEntity>).$platformer2D;
		if (!intent) return;
		const active = canMove();
		const axis = active ? inputs.p1.axes.Horizontal.value : 0;
		intent.moveX = axis;
		intent.jump = active && inputs.p1.buttons.A.held > 0;
		if (Math.abs(axis) > 0.1) me.setFlipX(axis < 0);
		const jumping = movement.getState() === Platformer2DState.Jumping;
		if (active && jumping && !wasJumping) onJump();
		wasJumping = jumping;
		if (movement.isGrounded()) me.setAnimation(Math.abs(axis) > 0.1 ? 'run' : 'idle', delta);
		else me.setSprite(jumping ? 'rise' : 'fall');
	});
}

export const RUNNER_TYPE = 'beacon-runner';
export const CRAB_TYPE = 'beacon-crab';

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
	]);
	activeCourses++;
	return () => {
		if (--activeCourses === 0) {
			unregister?.();
			unregister = undefined;
		}
	};
}
