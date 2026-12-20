import type { EntityPlacementContext } from '@zylem/game-lib/catalog';
import { createSprite, type ZylemSprite } from '@zylem/game-lib/entity';
import type { Sprite } from 'three';
import { art } from './resources';

export const URN_TYPE = 'beacon-life-urn';
export const urnSheet = {
	file: art('life-urn.png'), columns: 6, rows: 3, filter: 'nearest' as const,
	frames: ['intact', 'crack', 'split', 'break', 'scatter', 'shards'],
};

export function createLifeUrn({ position }: EntityPlacementContext) {
	return createSprite({
		position, sheet: urnSheet, size: [1.5, 1.5, 1],
		collisionType: URN_TYPE, collisionSize: [0.75, 0.75, 0.6], collision: { static: true, sensor: true },
	});
}

// Both layers share the atlas's (32, 60) ground anchor. The flame's rise and
// hover are painted into its cells so the shards can stay put after pickup.
export function bindLifeUrn(urn: ZylemSprite) {
	let ms = -1;
	let collected = false;
	const face = urn.group!.children[0] as Sprite;
	// Sprite centers are measured from the bottom. The body is 32 pixels tall.
	face.center.y = 1 - (60 - 16) / 64;
	face.material.depthWrite = false;
	face.renderOrder = 1;
	const flame = face.clone();
	flame.material = face.material.clone();
	const texture = face.material.map!.clone();
	flame.material.map = texture;
	flame.renderOrder = 3;
	flame.visible = false;
	flame.position.z = 0.04;
	urn.group!.add(flame);
	urn.onDestroy(() => {
		flame.removeFromParent();
		texture.dispose();
		flame.material.dispose();
	});
	urn.onUpdate(({ delta }) => {
		if (ms < 0 || (collected && ms >= 360)) return;
		const settling = ms < 360;
		ms += delta * 1000;
		if (settling) {
			const frame = ms < 110 ? 1 : ms < 210 ? 2 : ms < 280 ? 3 : ms < 360 ? 4 : 5;
			urn.setSprite(urnSheet.frames[frame]!);
		}
		flame.visible = !collected && ms >= 210;
		if (!flame.visible) return;
		const cell = ms < 280 ? 0 : ms < 360 ? 1 : ms < 760 ? 2 + Math.floor((ms - 360) / 100)
			: Math.floor((ms - 760) / 110) % 6;
		texture.offset.set(cell / 6, ms < 760 ? 1 / 3 : 0);
	});

	function nearby(player: ZylemSprite, range: number) {
		const pos = player.getPosition();
		const center = urn.getPosition();
		if (!pos || !center || Math.abs(pos.x - center.x) > range) return;
		return pos.y - center.y;
	}

	return {
		sprite: urn,
		smash() {
			if (ms >= 0) return false;
			ms = 0;
			return true;
		},
		hint(player: ZylemSprite, spirit = false) {
			const dy = nearby(player, 1.5);
			if (collected || (spirit && ms < 0) || dy === undefined || Math.abs(dy) > 1.4) return '';
			return ms < 0 ? 'Stomp the life urn' : 'Catch the flame';
		},
		stomp(player: ZylemSprite) {
			const dy = nearby(player, 0.55);
			return dy !== undefined && dy >= 0.55 && dy <= 1.02 && this.smash();
		},
		touchesFlame(player: ZylemSprite) {
			if (collected || ms < 210) return false;
			const dy = nearby(player, 0.46);
			const height = Math.min(0.24, (ms - 210) * 0.0007 - 0.09);
			return dy !== undefined && Math.abs(dy - height) < 0.67;
		},
		collect() {
			collected = true;
			flame.visible = false;
		},
	};
}
