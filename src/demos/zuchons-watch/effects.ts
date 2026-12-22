import { particlePresets, type ParticleEffectDefinition } from '@zylem/game-lib/behavior';
import { createParticleSystem, type ZylemSprite } from '@zylem/game-lib/entity';
import { NearestFilter, NormalBlending, TextureLoader, type Sprite, type Texture } from 'three';
import type { Stage } from './level';

async function particleMask(wood: boolean) {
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
	const tex = await new TextureLoader().loadAsync(canvas.toDataURL());
	tex.minFilter = NearestFilter;
	tex.magFilter = NearestFilter;
	return tex;
}

// Decode both tiny source images once, in parallel with the level assets.
export type ParticleMasks = { chip: Texture; puff: Texture };
let masks: Promise<ParticleMasks> | undefined;
export function preloadParticleMasks() {
	return masks ??= Promise.all([particleMask(true), particleMask(false)])
		.then(([chip, puff]) => ({ chip, puff }))
		.catch(error => {
			masks = undefined;
			throw error;
		});
}

function createBurst(stage: Stage, name: string, preset: ParticleEffectDefinition, order = 12) {
	const particles = preset.create();
	particles.traverse(object => {
		const sprite = object as Sprite;
		if (!sprite.isSprite) return;
		sprite.renderOrder = order;
		sprite.material.depthTest = false;
		sprite.material.depthWrite = false;
		sprite.frustumCulled = false;

		// Draw the empty buffers once through the level's own WebGPU pass under
		// the transition cover. A separate compile uses a different render target.
		const afterRender = sprite.onAfterRender;
		sprite.onAfterRender = function (...args) {
			sprite.onAfterRender = afterRender;
			if (!particles.running) particles.visible = false;
			afterRender.apply(this, args);
		};
	});
	// The emitter reparents this same object to its anchor on the first tick.
	stage.wrappedStage?.scene?.scene.add(particles);
	const system = createParticleSystem({
		name, autoplay: false, effect: { create: () => particles },
	});
	system.pause();
	system.onUpdate(() => {
		if (system.isPlaying() && particles.isComplete()) system.stop();
	});
	stage.add(system);

	return (x: number, y: number, z: number, scale = 1) => {
		system.setPosition(x, y, z);
		system.getSystem()?.parent?.position.set(x, y, z);
		particles.scale.setScalar(scale);
		system.restart();
	};
}

function createDust(stage: Stage, puff: Texture, units = 1) {
	const preset = particlePresets.fire.spark({
		texture: puff, blending: NormalBlending, count: 4, duration: 0.02,
		life: [0.19, 0.26], speed: [0.55, 1.15], size: [0.17, 0.3],
		shape: { type: 'cone', angle: 0.8, radius: 0.1, speed: 0 },
		behaviors: {
			colorOverLife: {
				colors: [['#ffe3ad', 0], ['#fff4df', 1]],
				alpha: [[1, 0], [0.45, 0.55], [0, 1]],
			},
		},
	});
	const pool = Array.from({ length: 4 }, (_, i) => createBurst(stage, i ? 'Running dust ' + (i + 1) : 'Running dust', preset));
	let next = 0;
	const cooldowns = new WeakMap<ZylemSprite, number>();

	return (player: ZylemSprite, delta: number, velocityX: number, runSpeed: number) => {
		const pos = player.getPosition();
		const speed = Math.abs(velocityX);
		if (!pos || speed <= 1 || delta <= 0) return;
		const remaining = (cooldowns.get(player) ?? 0) - delta;
		if (remaining > 0) {
			cooldowns.set(player, remaining);
			return;
		}
		// A normal walk is roughly 70% of top speed. Keep its puffs small
		// and reserve the full-size trail for a sprint.
		const strength = Math.min(1, speed / runSpeed) ** 5;
		const scale = (0.12 + 0.88 * strength) * units;
		cooldowns.set(player, 0.16 - 0.075 * strength);
		const dust = pool[next]!;
		next = (next + 1) % pool.length;
		dust(pos.x - Math.sign(velocityX) * 0.28 * units, pos.y - 0.56 * units, 0.25, scale);
	};
}

export function createCourseEffects(stage: Stage, { chip, puff }: ParticleMasks) {
	const chips = createBurst(stage, 'Wood chips', particlePresets.fire.spark({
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
	}), 13);
	const smoke = createBurst(stage, 'Box smoke', particlePresets.smoke({
		texture: puff, blending: NormalBlending, color: '#fff1d6', opacity: 1,
		count: 8, duration: 0.1, life: [0.19, 0.36], speed: [0.6, 1.7], size: [0.26, 0.54],
	}));
	const run = createDust(stage, puff);
	return {
		run,
		breakBox(pos: { x: number; y: number }) {
			smoke(pos.x, pos.y, 0.3);
			chips(pos.x, pos.y, 0.45);
		},
	};
}
