import { particlePresets } from '@zylem/game-lib/behavior';
import { createParticleSystem, type ZylemSprite } from '@zylem/game-lib/entity';
import { NormalBlending, TextureLoader } from 'three';
import type { Stage } from './level';

function particleMask(wood: boolean) {
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = 16;
	const ctx = canvas.getContext('2d')!;
	if (wood) {
		ctx.fillRect(1, 6, 12, 4);
		ctx.fillRect(5, 5, 10, 3);
	} else {
		ctx.globalAlpha = 0.55;
		for (const [x, y, radius] of [[5, 9, 4], [10, 9, 5], [8, 6, 5]] as const) {
			ctx.beginPath();
			ctx.arc(x, y, radius, 0, Math.PI * 2);
			ctx.fill();
		}
	}
	// The particle atlas waits for an HTML image to finish decoding.
	return new TextureLoader().load(canvas.toDataURL());
}

export function createCourseEffects(stage: Stage) {
	const chip = particleMask(true);
	const puff = particleMask(false);
	const chips = createParticleSystem({
		name: 'Wood chips', autoplay: false,
		preset: particlePresets.fire.spark({
			texture: chip, blending: NormalBlending, count: 13, duration: 0.1,
			life: [0.28, 0.52], speed: [2.4, 4.8], size: [0.13, 0.28],
			shape: { type: 'cone', angle: 1.2, radius: 0.18, speed: 0 },
			behaviors: {
				rotationOverLife: [-12, 12], forceOverLife: { y: -17 }, speedOverLife: null,
				colorOverLife: {
					colors: [['#ec9135', 0], ['#85340d', 0.4], ['#451708', 1]],
					alpha: [[1, 0], [1, 0.75], [0, 1]],
				},
			},
		}),
	});
	const smoke = createParticleSystem({
		name: 'Box smoke', autoplay: false,
		preset: particlePresets.smoke({
			texture: puff, blending: NormalBlending, color: '#fff1d6', opacity: 1,
			count: 8, duration: 0.1, life: [0.19, 0.36], speed: [0.6, 1.7], size: [0.26, 0.54],
		}),
	});
	function addBurst(system: ReturnType<typeof createParticleSystem>) {
		system.onUpdate(() => {
			if (system.isPlaying() && system.getSystem()?.isComplete()) system.stop();
		});
		stage.add(system);
		return system;
	}
	addBurst(chips);
	addBurst(smoke);

	// Alternate emitters so the previous footprint fades at its original position.
	let dustCount = 0;
	const trails = new WeakMap<ZylemSprite, {
		cooldown: number;
		next: number;
		puffs: ReturnType<typeof createParticleSystem>[];
	}>();
	function dustEmitter() {
		dustCount++;
		return addBurst(createParticleSystem({
			name: dustCount === 1 ? 'Running dust' : 'Running dust ' + dustCount, autoplay: false,
			preset: particlePresets.fire.spark({
				texture: puff, blending: NormalBlending, count: 4, duration: 0.02,
				life: [0.19, 0.26], speed: [0.55, 1.15], size: [0.17, 0.3],
				shape: { type: 'cone', angle: 0.8, radius: 0.1, speed: 0 },
				behaviors: {
					colorOverLife: {
						colors: [['#ffe3ad', 0], ['#fff4df', 1]],
						alpha: [[1, 0], [0.45, 0.55], [0, 1]],
					},
				},
			}),
		}));
	}
	chips.onDestroy(() => {
		chip.dispose();
		puff.dispose();
	});
	return {
		run(player: ZylemSprite, delta: number) {
			const pos = player.getPosition();
			if (!pos) return;
			let trail = trails.get(player);
			if (!trail) {
				trail = { cooldown: 0, next: 0, puffs: [dustEmitter(), dustEmitter()] };
				trails.set(player, trail);
			}
			trail.cooldown -= delta;
			if (trail.cooldown > 0) return;
			trail.cooldown = 0.1;
			const dust = trail.puffs[trail.next]!;
			trail.next = 1 - trail.next;
			dust.setPosition(pos.x + (player.isFlippedX() ? 0.28 : -0.28), pos.y - 0.56, 0.16);
			dust.restart();
		},
		breakBox(pos: { x: number; y: number }) {
			smoke.setPosition(pos.x, pos.y, 0.3);
			smoke.restart();
			chips.setPosition(pos.x, pos.y, 0.45);
			chips.restart();
		},
	};
}
