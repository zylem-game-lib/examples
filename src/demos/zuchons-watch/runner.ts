import { Platformer2DBehavior, Platformer2DState, type Platformer2DEntity } from '@zylem/game-lib/behavior';
import type { ZylemSprite } from '@zylem/game-lib/entity';
import type { Object3D } from 'three';
import { boxAnchors, clips, getCharacter, zuchonSheetSpec, type CharacterId, type Clip } from './characters';

const unit = 1.28 / zuchonSheetSpec.paintedHeight;
export const runnerFrameSize = zuchonSheetSpec.frameSize * unit;
const foot = 0.62; // Half of the runner's 1.24-unit collision height.
const jumpLift = [0, 1, 7, 11, 3, 0];

function frameStart(clip: Clip, frame: number = zuchonSheetSpec.columns) {
	let time = 0;
	for (let i = 0; i < frame; i++) time += clips[clip].durations[i]!;
	return time;
}

export const hitSeconds = frameStart('hit') / 1000;
const duckHold = frameStart('duck', clips.duck.holdFrame);
const standUp = frameStart('duck', clips.duck.holdFrame + 1);

export function frameAt(clip: Clip, elapsed: number) {
	const { durations, loop } = clips[clip];
	let time = loop ? elapsed % frameStart(clip) : elapsed;
	for (let i = 0; i < durations.length; i++) {
		if (time < durations[i]!) return i;
		time -= durations[i]!;
	}
	return durations.length - 1;
}

export function drawPose(sprite: ZylemSprite, clip: Clip, frame: number, flipX: boolean) {
	sprite.setFlipX(flipX);
	sprite.setSprite(`${clip}-${frame + 1}`);
	const face = sprite.group?.children[0];
	if (face) {
		// Physics supplies the jump arc. Leave the little recoil in the hit artwork.
		const lift = clip === 'jump' ? jumpLift[frame]! : 0;
		face.position.y = clip === 'ghost' ? 0 : (zuchonSheetSpec.pivot.y - zuchonSheetSpec.frameSize / 2 - lift) * unit - foot;
		face.renderOrder = 2;
	}
}

export const boxSize = zuchonSheetSpec.boxSize * unit;
const grabTime = frameStart('pickup', clips.pickup.grabFrame);
const releaseTime = frameStart('throw', clips.throw.releaseFrame);
const reserved = new WeakSet<ZylemSprite>();
const mounted = new WeakMap<ZylemSprite, Object3D>();

export function grip(id: CharacterId, clip: Clip, frame: number, flipX: boolean) {
	if (clip !== 'pickup' && clip !== 'carry' && clip !== 'throw') return;
	const anchor = boxAnchors[id][clip][frame];
	if (!anchor) return;
	const { pivot } = zuchonSheetSpec;
	return {
		x: (anchor[0] - pivot.x) * unit * (flipX ? -1 : 1),
		y: (pivot.y - anchor[1]) * unit - foot,
	};
}

// Keep the same crate throughout. Its sprite rides the interpolated runner while
// its dynamic body stays clear of the XY playfield, including one-way planks.
export function holdBox(box: ZylemSprite, player: ZylemSprite, offset: { x: number; y: number }) {
	const face = mounted.get(box) ?? box.group?.children[0];
	const pos = player.getPosition();
	if (!pos || !face || !player.group) return;
	if (face.parent !== player.group) {
		player.group.add(face);
		mounted.set(box, face);
	}
	face.position.set(offset.x, offset.y, -0.02);
	box.resetVelocity();
	box.setPosition(pos.x + offset.x, pos.y + offset.y, -3);
}

export function releaseBox(box: ZylemSprite, x: number, y: number, vx = 0, vy = 0) {
	const face = mounted.get(box);
	if (face) {
		box.group?.add(face);
		face.position.set(0, 0, 0);
		mounted.delete(box);
	}
	reserved.delete(box);
	box.setPosition(x, y, 0);
	box.body?.setLinvel({ x: vx, y: vy, z: 0 }, true);
}

interface RunnerOptions {
	playerSlot: 'p1' | 'p2';
	characterId: CharacterId;
	boxes: Set<ZylemSprite>;
	thrown: Set<ZylemSprite>;
	canMove: () => boolean;
	onJump: () => void;
	keyHint: string;
	onBoxEvent?: (box: ZylemSprite, action: 'pickup' | 'throw' | 'drop') => void;
}

export function controlRunner(player: ZylemSprite, options: RunnerOptions) {
	const { playerSlot, characterId, boxes, thrown, canMove, onJump, keyHint, onBoxEvent } = options;
	const { stats } = getCharacter(characterId);
	const movement = player.use(Platformer2DBehavior, {
		...stats,
		useAttachedCollider: false, shape: { halfHeight: 0.34, radius: 0.28 },
	});
	let lastJumpCount = 0;
	let lastAxis = 0;
	let lastRunning = false;
	let facing = 1;
	let clip: Clip = 'idle';
	let elapsed = 0;
	let frame = 0;
	let displayed: Clip = 'idle';
	let pending: ZylemSprite | undefined;
	let held: ZylemSprite | undefined;
	let holdingDuck = false;

	function actionLocked() {
		return clip === 'duck' || clip === 'hit' || clip === 'pickup' || clip === 'throw';
	}

	function play(next: Clip) {
		clip = next;
		elapsed = 0;
		holdingDuck = false;
	}

	function nearbyBox() {
		const pos = player.getPosition();
		if (!pos || !movement.isGrounded()) return;
		let nearest: ZylemSprite | undefined;
		let distance = 1;
		for (const box of boxes) {
			if (box.markedForRemoval || reserved.has(box) || mounted.has(box) || thrown.has(box)) continue;
			const p = box.getPosition();
			const v = box.getVelocity();
			if (!p || !v || Math.hypot(v.x, v.y) > 0.1) continue;
			const dx = Math.abs(p.x - pos.x);
			const dy = pos.y - foot - p.y;
			const beside = Math.abs(dy + boxSize / 2) < 0.18;
			const onTop = dx < boxSize / 2 + 0.28 && Math.abs(dy - boxSize / 2) < 0.18;
			if ((beside || onTop) && dx < distance) {
				distance = dx;
				nearest = box;
			}
		}
		return nearest;
	}

	function detach(launch: boolean) {
		if (pending) reserved.delete(pending);
		pending = undefined;
		const box = held;
		held = undefined;
		if (!box || box.markedForRemoval) return;
		const pos = player.getPosition();
		if (!pos) return;
		const offset = grip(characterId, 'throw', clips.throw.releaseFrame, facing < 0)!;
		releaseBox(box, pos.x + offset.x, pos.y + offset.y, launch ? facing * 8 : 0, launch ? 3.5 : 0);
		if (launch) thrown.add(box);
		onBoxEvent?.(box, launch ? 'throw' : 'drop');
	}

	function advanceAction(duck: boolean, cancelDuck: boolean) {
		if (clip === 'duck') {
			if (cancelDuck) play('idle');
			else if (duck && elapsed >= duckHold) {
				holdingDuck = true;
				elapsed = duckHold;
			} else if (holdingDuck) {
				holdingDuck = false;
				elapsed = standUp;
			}
		}
		// Cross the event time even when a slow frame skips over the event's cell.
		if (clip === 'pickup' && pending && elapsed >= grabTime) {
			held = pending;
			pending = undefined;
			holdBox(held, player, grip(characterId, 'pickup', clips.pickup.grabFrame, facing < 0)!);
			onBoxEvent?.(held, 'pickup');
		}
		if (clip === 'throw' && held && elapsed >= releaseTime) detach(true);
		if (actionLocked() && elapsed >= frameStart(clip)) {
			play('idle');
		}
	}

	player.onDestroy(() => {
		// Teardown can happen after the physics world has already been removed.
		if (pending) reserved.delete(pending);
		if (held) reserved.delete(held);
	});
	player.onUpdate(({ me, inputs, delta }) => {
		const intent = (me as Partial<Platformer2DEntity>).$platformer2D;
		if (!intent) return;
		const input = inputs[playerSlot];
		const active = canMove() && Boolean(input);
		const axis = active ? input.axes.Horizontal.value : 0;
		const jump = active && input.buttons.A.held > 0;
		const grounded = movement.isGrounded();
		const duck = active && grounded && !held && !jump && input.axes.Vertical.value > 0.5;
		const jumpCount = movement.getJumpCount();
		const newJump = active && jumpCount > lastJumpCount;
		if (newJump) onJump();
		lastJumpCount = jumpCount;

		if ((held && !boxes.has(held)) || (pending && !boxes.has(pending))) {
			pending = held = undefined;
			play('idle');
		}
		elapsed += delta * 1000 * (clip === 'run' && movement.getState() === Platformer2DState.Running ? 1.35 : 1);
		advanceAction(duck, !grounded || jump || !active);
		if (!actionLocked()) {
			if (Math.abs(axis) > 0.1) facing = Math.sign(axis);
			if (active && input.buttons.X.pressed) {
				if (held) {
					play('throw');
				} else {
					pending = nearbyBox();
					if (pending) {
						const dx = pending.getPosition()!.x - player.getPosition()!.x;
						if (Math.abs(dx) > 0.28) facing = Math.sign(dx);
						reserved.add(pending);
						play('pickup');
					}
				}
			}
			if (!actionLocked()) {
				const moving = Math.abs(axis) > 0.1;
				const next = held ? 'carry' : duck ? 'duck' : !grounded ? 'jump' : moving ? 'run' : 'idle';
				if (next !== clip || newJump) play(next);
			}
		}

		const locked = actionLocked();
		lastAxis = locked ? 0 : axis;
		lastRunning = active && !locked && !held && input.buttons.B.held > 0;
		intent.moveX = held ? lastAxis * 0.65 : lastAxis;
		intent.run = lastRunning;
		intent.jump = jump && !locked;
		const standing = clip === 'carry' && Math.abs(axis) <= 0.1;
		const pose = standing ? 'pickup' : clip;
		frame = standing ? zuchonSheetSpec.columns - 1 : frameAt(clip, elapsed);
		drawPose(me, pose, frame, facing < 0);
		if (held) {
			const offset = grip(characterId, pose, frame, facing < 0);
			if (offset) holdBox(held, me, offset);
		}
		displayed = pose;
	});

	return {
		movement,
		drop: () => detach(false),
		yieldBox(box: ZylemSprite) {
			if (held !== box && pending !== box) return;
			reserved.delete(box);
			held = pending = undefined;
			play('idle');
		},
		hit() {
			detach(false);
			play('hit');
			displayed = 'hit';
			frame = 0;
			drawPose(player, 'hit', frame, facing < 0);
		},
		boxAction() {
			if (!canMove() || actionLocked()) return '';
			if (held) return `${keyHint}  Throw box`;
			return nearbyBox() ? `${keyHint}  Lift box` : '';
		},
		getMoveX: () => lastAxis,
		isRunning: () => lastRunning,
		isDucking: () => clip === 'duck' && (frame === 2 || frame === clips.duck.holdFrame),
		getPose: () => ({
			flipX: facing < 0, anim: displayed, spriteFrame: `${displayed}-${frame + 1}`, carryingBox: Boolean(held),
		}),
	};
}
