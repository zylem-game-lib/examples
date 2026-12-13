import { createCamera, getActiveLevelDocument, Perspectives, type createStage, type LevelDocument, type Vec3 } from '@zylem/game-lib/core';
import { destroy, ZylemBox, ZylemCylinder, ZylemSprite, ZylemZone } from '@zylem/game-lib/entity';
import { getGlobal, setGlobal } from '@zylem/game-lib/globals';
import { defaultTouchControls } from '@zylem/game-lib/input-ui';
import { BARREL_TYPE, BLOCK_TYPE, CRAB_TYPE, RUNNER_TYPE, barrelBounds, controlRunner } from './actors';
import { actorSheet, art, preloadImages } from './art';
import { getCharacter } from './characters';
import { COIN_TYPE } from './coins';
import { addCourseHud } from './interface';
import type { createSound } from './sound';
import { loadCourse, prefetchCourse } from './resources';

const viewHeight = 10.5;
export type Stage = ReturnType<typeof createStage>;

export function coastalTrail(name: Parameters<typeof loadCourse>[0]) {
	let width = 0;
	const camera = createCamera({
		perspective: Perspectives.Fixed2D, zoom: viewHeight, position: [0, -7.5, 12], damping: 1, skipDebugOrbit: true,
		behaviors: {
			scroll: {
				update({ viewport, targets }, pose) {
					const half = viewHeight * viewport.aspect / 2;
					const x = (targets.primary?.position.x ?? 0) + half * 0.28;
					const center = width < 2 * half ? width / 2 : Math.max(half, Math.min(x, width - half));
					pose.position.x = center;
					if (pose.lookAt) pose.lookAt.x = center;
					return pose;
				},
			},
		},
	});

	async function load() {
		const map = await loadCourse(name);
		const tiles = map.tilemap;
		const terrain = tiles?.layers[0];
		if (!tiles || !terrain) throw new Error('Missing terrain in ' + name);
		width = terrain.width * tiles.tileWidth / tiles.pixelsPerUnit;
		const character = getCharacter(getGlobal<string>('character'));
		await preloadImages([
			...tiles.atlases.map(atlas => atlas.image), actorSheet.file,
			art(character.sheet), art(character.icon),
			art('sea.png'), art('coin-icon.png'),
		]);
		return map;
	}

	return { camera, load, prefetch: () => prefetchCourse(name) };
}

interface CourseOptions {
	trail: ReturnType<typeof coastalTrail>;
	number: number;
	name: string;
	sound: ReturnType<typeof createSound>;
	prepareNext: () => Promise<unknown>;
	prefetchNext?: () => Promise<unknown>;
	leave: (won: boolean, prepare?: () => Promise<unknown>) => Promise<void>;
}

export function setUpCourse(stage: Stage, { trail, number, name, sound, prepareNext, prefetchNext = prepareNext, leave }: CourseOptions) {
	let prepared: Promise<LevelDocument> | undefined;
	let respawn: Vec3;
	let runner: ZylemSprite | undefined;
	let runnerControl: ReturnType<typeof controlRunner> | undefined;
	const blocks = new Set<ZylemBox>();
	const barrels = new Set<ZylemCylinder>();
	let leaving = false;
	let hurtTime = 0;
	let graceTime = 0;
	let bounceGrace = 0;
	let noticeTime = 0;

	function prepare() {
		prepared ??= trail.load().then(map => {
			stage.playLevel(map);
			return map;
		}).catch(error => {
			prepared = undefined;
			throw error;
		});
		return prepared;
	}

	async function exit(cleared: boolean) {
		const visitor = runner;
		leaving = true;
		if (visitor?.group) visitor.group.visible = true;
		try {
			await leave(cleared, cleared ? prepareNext : undefined);
		} catch (error) {
			if (runner !== visitor) return;
			leaving = false;
			console.error('Could not prepare the next stage', error);
			notify(cleared ? 'Step out of the gate and back in to retry.' : 'Could not open Game Over.', 6);
		}
	}

	function notify(message: string, seconds: number) {
		setGlobal('notice', message);
		noticeTime = seconds;
	}

	function hurt() {
		if (leaving || hurtTime > 0 || graceTime > 0) return;
		const lives = Math.max(0, (getGlobal<number>('lives') ?? 0) - 1);
		setGlobal('lives', lives);
		if (lives === 0) {
			void exit(false);
		} else {
			hurtTime = 0.4;
			sound.play('hurt');
			notify('Life lost', 1.25);
		}
	}

	function bindRunner(player: ZylemSprite, start: Vec3) {
		runner = player;
		respawn = start;
		runnerControl = controlRunner(player, () => !leaving && hurtTime === 0, () => sound.play('jump'));
		trail.camera.addTarget(player);
		player.onDestroy(() => {
			trail.camera.removeTarget(player);
			if (runner === player) {
				runner = undefined;
				runnerControl = undefined;
			}
		});
		player.onCollision(({ other }) => {
			if (leaving || hurtTime > 0 || other.markedForRemoval) return;
			if (other.collisionType === COIN_TYPE) {
				destroy(other);
				setGlobal('coins', (getGlobal<number>('coins') ?? 0) + 1);
				sound.play('coin');
			} else if (other.collisionType === CRAB_TYPE) {
				if (bounceGrace > 0) return;
				const control = runnerControl;
				const character = getCharacter(getGlobal<string>('character'));
				const runnerPos = player.getPosition();
				const crabPos = other.getPosition();
				const vy = control?.movement.getVerticalVelocity() ?? 0;
				const stomped = character.abilities.canBounceEnemies
					&& control !== undefined
					&& !control.movement.isGrounded()
					&& vy <= 0.5
					&& runnerPos !== null
					&& crabPos !== null
					&& runnerPos.y >= crabPos.y + 0.48;
				if (stomped) {
					control.movement.bounce(character.abilities.enemyBounceForce);
					bounceGrace = 0.18;
					sound.play('jump');
				} else {
					hurt();
				}
			}
		}, { phase: 'enter' });
	}

	function bindZone(zone: ZylemZone, action: unknown, map: LevelDocument) {
		zone.onEnter(({ visitor }) => {
			if (visitor.uuid !== runner?.uuid || leaving || hurtTime > 0) return;
			switch (action) {
				case 'hurt':
					hurt();
					break;
				case 'finish':
					void exit(true);
					break;
				case 'preload':
					void prefetchNext().catch(() => {});
					break;
				case 'checkpoint': {
					const flag = map.entities.find(e => e.typeId === 'spawn' && e.name === 'trail-respawn')?.pose.position;
					if (flag && respawn !== flag) {
						respawn = flag;
						sound.play('checkpoint');
						notify('Checkpoint reached', 1.5);
					}
					break;
				}
			}
		});
	}

	stage.setInputConfiguration(defaultTouchControls('p1', {
		joysticks: 'left', buttons: ['A', 'B'], theme: 'lagoon',
		buttonAccents: { A: '#f6ba6b', B: '#6fd3e8' },
		buttonLabels: { A: 'Jump', B: 'Run' },
		override: {
			style: { bottom: 'calc(var(--mobile-shell-bottom-bar-height, 0px) + env(safe-area-inset-bottom, 0px))' },
			joysticks: { left: { size: 104, thumbSize: 44, maxDistance: 34 } },
			buttons: {
				A: { position: { right: '24px', bottom: '32px' } },
				B: { position: { right: '108px', bottom: '32px' } },
			},
		},
	}));
	addCourseHud(stage, number + ' / ' + name);
	stage.onSetup(async ({ me }) => {
		leaving = false;
		hurtTime = graceTime = bounceGrace = noticeTime = 0;
		blocks.clear();
		barrels.clear();
		setGlobal('level', number);
		setGlobal('notice', '');
		try {
			const map = await prepare();
			if (stage.wrappedStage !== me) return;
			if (!map.entities.some(e => e.catalog?.typeId === RUNNER_TYPE && e.pose.position))
				throw new Error('Missing runner spawn position in ' + name);
			// Level Builder creates fresh live entities each time a course returns to Play.
			me.onEntityAdded(entity => {
				if (!(entity instanceof ZylemSprite || entity instanceof ZylemZone || entity instanceof ZylemBox || entity instanceof ZylemCylinder)) return;
				const active = getActiveLevelDocument() ?? map;
				const placement = active.entities.find(e => e.name === entity.name);
				if (entity instanceof ZylemBox && placement?.catalog?.typeId === BLOCK_TYPE) {
					blocks.add(entity);
					entity.onDestroy(() => blocks.delete(entity));
					return;
				}
				if (entity instanceof ZylemCylinder && placement?.catalog?.typeId === BARREL_TYPE) {
					barrels.add(entity);
					entity.onDestroy(() => barrels.delete(entity));
					return;
				}
				if (entity instanceof ZylemSprite && placement?.catalog?.typeId === RUNNER_TYPE && placement.pose.position)
					bindRunner(entity, placement.pose.position);
				if (entity instanceof ZylemZone && placement?.typeId === 'zone')
					bindZone(entity, placement.props.action, active);
			}, { replayExisting: true });
			sound.course(true);
			await stage.whenLevelReady();
		} catch (error) {
			if (stage.wrappedStage !== me || (error instanceof DOMException && error.name === 'AbortError')) return;
			console.error('Could not open ' + name, error);
			setGlobal('notice', 'Could not load the trail.');
		}
	});
	stage.onUpdate(({ delta }) => {
		if (!runner || leaving) return;
		if (noticeTime > 0 && (noticeTime -= delta) <= 0) setGlobal('notice', '');
		if (bounceGrace > 0) bounceGrace = Math.max(0, bounceGrace - delta);
		if (hurtTime > 0) {
			hurtTime = Math.max(0, hurtTime - delta);
			if (hurtTime === 0) {
				runner.resetVelocity();
				runner.setPosition(respawn.x, respawn.y, respawn.z);
				graceTime = 0.8;
				bounceGrace = 0;
			}
		} else {
			graceTime = Math.max(0, graceTime - delta);
			const runnerPos = runner.getPosition();
			if (runnerControl && runnerPos) {
				const character = getCharacter(getGlobal<string>('character'));
				const moveX = runnerControl.getMoveX();
				const vy = runnerControl.movement.getVerticalVelocity();
				if (character.abilities.canBreakBlocks) {
					for (const block of blocks) {
						if (block.markedForRemoval) continue;
						const pos = block.getPosition();
						if (!pos) continue;
						const dx = pos.x - runnerPos.x;
						const dy = pos.y - runnerPos.y;
						const sideBump = Math.abs(moveX) > 0.1
							&& Math.sign(moveX) === Math.sign(dx)
							&& Math.abs(dx) <= 0.96
							&& Math.abs(dy) < 0.95;
						const headBump = vy > 0.5
							&& dy > 0.4
							&& dy <= 1.26
							&& Math.abs(dx) < 0.72;
						if (sideBump || headBump) {
							blocks.delete(block);
							destroy(block);
							sound.play('start');
						}
					}
				}
				if (character.abilities.canPushBarrels && runnerControl.movement.isGrounded() && Math.abs(moveX) > 0.1) {
					const pushSpeed = Math.min(3.4, (runnerControl.isRunning() ? character.stats.runSpeed : character.stats.walkSpeed) * 0.55);
					const dir = Math.sign(moveX);
					for (const barrel of barrels) {
						if (barrel.markedForRemoval) continue;
						const pos = barrel.getPosition();
						if (!pos) continue;
						const dx = pos.x - runnerPos.x;
						const dy = pos.y - runnerPos.y;
						if (Math.sign(dx) !== dir) continue;
						if (Math.abs(dx) > 0.9 || Math.abs(dx) < 0.15) continue;
						if (Math.abs(dy) >= 0.88) continue;
						const bounds = barrelBounds.get(barrel);
						const rawNext = pos.x + dir * pushSpeed * delta;
						const nextX = bounds ? Math.max(bounds.minX, Math.min(bounds.maxX, rawNext)) : rawNext;
						if (Math.abs(nextX - pos.x) > 1e-4) {
							barrel.setPosition(nextX, pos.y, pos.z);
						}
					}
				}
			}
		}
		if (runner.group) runner.group.visible = !graceTime || Math.floor(graceTime * 12) % 2 === 0;
	});
	stage.onDestroy(() => {
		trail.camera.clearTargets();
		blocks.clear();
		barrels.clear();
		runner = undefined;
		runnerControl = undefined;
	});
	return prepare;
}
