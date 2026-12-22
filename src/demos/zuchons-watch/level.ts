import { createCamera, getActiveLevelDocument, Perspectives, type createStage, type LevelDocument, type Vec3 } from '@zylem/game-lib/core';
import { destroy, ZylemSprite, ZylemZone } from '@zylem/game-lib/entity';
import { getGlobal, setGlobal } from '@zylem/game-lib/globals';
import { defaultTouchControls } from '@zylem/game-lib/input-ui';
import {
	BARREL_TYPE, BLOCK_TYPE, BOX_TYPE, CRAB_TYPE, GULL_TYPE, RUNNER_TYPE, SPIKES_TYPE,
	barrelBounds, isEnemy, patrol, watchGulls,
} from './actors';
import { actorSheet, art, boxSheet, coveSheet, preloadImages, propImage } from './art';
import { getCharacter } from './characters';
import type { Course } from './courses';
import { COIN_TYPE } from './coins';
import { addCourseHud } from './interface';
import { controlRunner, hitSeconds } from './runner';
import type { createSound } from './sound';
import { createCourseEffects, preloadParticleMasks, type ParticleMasks } from './effects';
import { bindLifeUrn, URN_TYPE, urnSheet } from './power-ups';
import { loadCourse, prefetchCourse } from './resources';

const viewHeight = 10.5;
export type Stage = ReturnType<typeof createStage>;

export function createTrail({ id, background }: Course) {
	const backgroundImage = art(background);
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
		const map = await loadCourse(id);
		const tiles = map.tilemap;
		const terrain = tiles?.layers[0];
		if (!tiles || !terrain) throw new Error('Missing terrain in ' + id);
		width = terrain.width * tiles.tileWidth / tiles.pixelsPerUnit;
		const character = getCharacter(getGlobal<string>('character'));
		await preloadImages([
			...tiles.atlases.map(atlas => atlas.image), actorSheet.file, propImage, boxSheet.file, urnSheet.file,
			...(map.entities.some(e => isEnemy(e.catalog?.typeId)) ? [coveSheet.file] : []),
			art(character.sheet),
			backgroundImage, art('coin-icon.png'),
		]);
		return map;
	}

	return {
		camera, load,
		stageArgs: [{ gravity: { x: 0, y: -26, z: 0 }, backgroundImage, defaultLighting: false }, camera] as const,
		prefetch: () => Promise.all([prefetchCourse(id), preloadImages([backgroundImage])]),
	};
}

interface CourseOptions {
	trail: ReturnType<typeof createTrail>;
	number: number;
	name: string;
	times: number[];
	sound: ReturnType<typeof createSound>;
	prepareNext: () => Promise<unknown>;
	prefetchNext?: () => Promise<unknown>;
	leave: (won: boolean, prepare?: () => Promise<unknown>) => Promise<void>;
}

export function setUpCourse(stage: Stage, { trail, number, name, sound, times, prepareNext, prefetchNext = prepareNext, leave }: CourseOptions) {
	let prepared: Promise<{ map: LevelDocument; masks: ParticleMasks }> | undefined;
	let respawn: Vec3;
	let runner: ZylemSprite | undefined;
	let effects: ReturnType<typeof createCourseEffects>;
	let runnerControl: ReturnType<typeof controlRunner> | undefined;
	const blocks = new Set<ZylemSprite>();
	const barrels = new Set<ZylemSprite>();
	const boxes = new Set<ZylemSprite>();
	const urns = new Map<string, ReturnType<typeof bindLifeUrn>>();
	const thrown = new Set<ZylemSprite>();
	let leaving = false;
	let hurtTime = 0;
	let stunTime = 0;
	let graceTime = 0;
	let bounceGrace = 0;
	let noticeTime = 0;
	let elapsed = 0;

	function breakBox(box: ZylemSprite) {
		thrown.delete(box);
		const pos = box.getPosition()!;
		effects.breakBox(pos);
		destroy(box);
		sound.play('start');
	}

	function prepare() {
		prepared ??= Promise.all([trail.load(), preloadParticleMasks()]).then(([map, masks]) => {
			stage.playLevel(map);
			return { map, masks };
		}).catch(error => {
			prepared = undefined;
			throw error;
		});
		return prepared;
	}

	async function exit(cleared: boolean) {
		runnerControl?.drop();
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
		hurtTime = hitSeconds;
		runnerControl?.hit();
		sound.play('hurt');
		if (lives > 0) notify('Life lost', 1.25);
	}

	function bindRunner(player: ZylemSprite, start: Vec3) {
		runner = player;
		respawn = start;
		runnerControl = controlRunner(player, {
			playerSlot: 'p1', characterId: getCharacter(getGlobal<string>('character')).id, boxes, thrown,
			canMove: () => !leaving && hurtTime === 0 && stunTime === 0,
			onJump: () => sound.play('jump'),
			keyHint: 'X',
		});
		trail.camera.addTarget(player);
		player.onDestroy(() => {
			trail.camera.removeTarget(player);
			if (runner === player) {
				runner = undefined;
				runnerControl = undefined;
			}
		});
		watchGulls(player, runnerControl.isDucking, hurt);
		player.onCollision(({ other }) => {
			if (leaving || hurtTime > 0 || other.markedForRemoval) return;
			if (other.collisionType === COIN_TYPE) {
				destroy(other);
				setGlobal('coins', (getGlobal<number>('coins') ?? 0) + 1);
				sound.play('coin');
			} else if (other.collisionType === SPIKES_TYPE) {
				hurt();
			} else if (other.collisionType !== GULL_TYPE && isEnemy(other.collisionType)) {
				if (bounceGrace > 0) return;
				const control = runnerControl;
				const character = getCharacter(getGlobal<string>('character'));
				const runnerPos = player.getPosition();
				const crabPos = other.getPosition();
				const vy = control?.movement.getVerticalVelocity() ?? 0;
				const stomped = other.collisionType === CRAB_TYPE && character.abilities.canBounceEnemies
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
		joysticks: 'left', buttons: ['A', 'B', 'X'], theme: 'lagoon',
		buttonAccents: { A: '#f6ba6b', B: '#6fd3e8', X: '#ffe597' },
		buttonLabels: { A: 'Jump', B: 'Run', X: 'Box' },
		override: {
			style: { bottom: 'calc(var(--mobile-shell-bottom-bar-height, 0px) + env(safe-area-inset-bottom, 0px))' },
			joysticks: { left: { size: 104, thumbSize: 44, maxDistance: 34 } },
			buttons: {
				A: { position: { right: '24px', bottom: '32px' } },
				B: { position: { right: '108px', bottom: '32px' } },
				X: { position: { right: '66px', bottom: '110px' } },
			},
		},
	}));
	addCourseHud(stage, number + ' / ' + name, () => times[number - 1]!,
		() => {
			const box = runnerControl?.boxAction();
			if (box || !runner || hurtTime || leaving) return box ?? '';
			for (const urn of urns.values()) {
				const hint = urn.hint(runner);
				if (hint) return hint;
			}
			return '';
		});
	stage.onSetup(async ({ me }) => {
		elapsed = times[number - 1] = 0;
		leaving = false;
		hurtTime = graceTime = bounceGrace = noticeTime = stunTime = 0;
		blocks.clear();
		barrels.clear();
		boxes.clear();
		thrown.clear();
		urns.clear();
		setGlobal('level', number);
		setGlobal('notice', '');
		try {
			const { map, masks } = await prepare();
			if (stage.wrappedStage !== me) return;
			effects = createCourseEffects(stage, masks);
			if (!map.entities.some(e => e.catalog?.typeId === RUNNER_TYPE && e.pose.position))
				throw new Error('Missing runner spawn position in ' + name);
			// Level Builder creates fresh live entities each time a course returns to Play.
			me.onEntityAdded(entity => {
				if (!(entity instanceof ZylemSprite || entity instanceof ZylemZone)) return;
				const active = getActiveLevelDocument() ?? map;
				const placement = active.entities.find(e => e.name === entity.name);
				if (entity instanceof ZylemSprite && placement && isEnemy(placement.catalog?.typeId)) {
					patrol(entity, placement.props,
						() => leaving || hurtTime || graceTime || stunTime ? undefined : runner,
						() => {
							sound.play('howl');
							if (getCharacter(getGlobal<string>('character')).abilities.immuneToHowl) return;
							stunTime = 0.75;
							notify('Stunned!', stunTime);
						});
					return;
				}
				if (entity instanceof ZylemSprite && placement?.catalog?.typeId === URN_TYPE) {
					urns.set(entity.name, bindLifeUrn(entity));
					entity.onDestroy(() => urns.delete(entity.name));
					return;
				}
				if (entity instanceof ZylemSprite && placement?.catalog?.typeId === BOX_TYPE) {
					boxes.add(entity);
					entity.onDestroy(() => { boxes.delete(entity); thrown.delete(entity); });
					entity.onCollision(({ other }) => {
						if (!thrown.has(entity) || other.markedForRemoval) return;
						const urn = urns.get(other.name);
						if (urn) {
							if (!urn.smash()) return;
						} else if (isEnemy(other.collisionType)) {
							destroy(other);
						} else return;
						breakBox(entity);
					}, { phase: 'enter' });
					return;
				}
				if (entity instanceof ZylemSprite && placement?.catalog?.typeId === BLOCK_TYPE) {
					blocks.add(entity);
					entity.onDestroy(() => blocks.delete(entity));
					return;
				}
				if (entity instanceof ZylemSprite && placement?.catalog?.typeId === BARREL_TYPE) {
					barrels.add(entity);
					entity.onDestroy(() => barrels.delete(entity));
					return;
				}
				if (entity instanceof ZylemSprite && placement?.catalog?.typeId === RUNNER_TYPE && placement.pose.position)
					bindRunner(entity, placement.pose.position);
				if (entity instanceof ZylemZone && placement?.typeId === 'zone')
					bindZone(entity, placement.props.action, active);
			}, { replayExisting: true });
			sound.setMusic(getCharacter(getGlobal<string>('character')).music);
			await stage.whenLevelReady();
		} catch (error) {
			if (stage.wrappedStage !== me || (error instanceof DOMException && error.name === 'AbortError')) return;
			console.error('Could not open ' + name, error);
			setGlobal('notice', 'Could not load the trail.');
		}
	});
	stage.onUpdate(({ delta, game }) => {
		if (!runner || leaving) return;
		for (const box of thrown) {
			// After a miss, a resting box is a platform again, even if an enemy walks into it.
			const velocity = box.getVelocity();
			if (velocity && Math.hypot(velocity.x, velocity.y) < 0.1) thrown.delete(box);
			if ((box.getPosition()?.y ?? 0) < -18) destroy(box);
		}
		if (!game?.isTransitioning()) {
			elapsed += delta;
			// Round each split once so adding the displayed times gives the exact total.
			times[number - 1] = Math.round(elapsed * 100);
		}
		if (stunTime > 0) stunTime = Math.max(0, stunTime - delta);
		if (noticeTime > 0 && (noticeTime -= delta) <= 0) setGlobal('notice', '');
		if (bounceGrace > 0) bounceGrace = Math.max(0, bounceGrace - delta);
		if (hurtTime > 0) {
			hurtTime = Math.max(0, hurtTime - delta);
			if (hurtTime === 0) {
				if (getGlobal<number>('lives') === 0) {
					void exit(false);
					return;
				}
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
				if (runnerControl.movement.isGrounded()) {
					effects.run(runner, delta, runner.getVelocity()?.x ?? 0, character.stats.runSpeed);
				}
				for (const urn of urns.values()) {
					if (vy < -1 && urn.stomp(runner)) {
						runnerControl.movement.bounce(6);
						sound.play('start');
					}
					if (urn.touchesFlame(runner)) {
						urn.collect();
						setGlobal('lives', (getGlobal<number>('lives') ?? 0) + 1);
						sound.play('checkpoint');
						notify('+1 life', 1.5);
					}
				}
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
		boxes.clear();
		thrown.clear();
		urns.clear();
		runner = undefined;
		runnerControl = undefined;
	});
	return prepare;
}
