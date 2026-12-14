import { createCamera, Perspectives } from '@zylem/game-lib/core';
import { createRect, createSprite } from '@zylem/game-lib/entity';
import { art, preloadImages } from './art';
import type { CharacterId } from './characters';
import { notice } from './interface';
import type { Stage } from './level';
import { gameTitle } from './names';

// Bounds in zuchons-quest-layers.psd, back to front, measured from the top left.
const width = 1448;
const height = 1086;
const layers: Record<CharacterId | 'background' | 'logo', [number, number, number, number]> = {
	background: [0, 0, width, height],
	'green-astronaut': [0, 100, 265, 315],
	'purple-astronaut': [115, 250, 360, 270],
	princess: [18, 558, 437, 503],
	pachuca: [1050, 160, 380, 440],
	'zoot-suit-rival': [990, 570, 410, 500],
	captain: [307, 160, 700, 898],
	logo: [466, 8, 516, 172],
};
const ids = Object.keys(layers) as Array<keyof typeof layers>;
const image = (id: keyof typeof layers) => art(`quest-${id}.png`);
const winKey = (id: CharacterId) => `zuchons-quest:won:${id}`;

export function createTitleScreen() {
	const camera = createCamera({
		perspective: Perspectives.Fixed2D, zoom: height, position: [0, 0, 12], damping: 1, skipDebugOrbit: true,
	});
	const winners = new Set<CharacterId>();
	try {
		for (const id of ids) {
			if (id !== 'background' && id !== 'logo' && sessionStorage.getItem(winKey(id)) === '1') winners.add(id);
		}
	} catch { /* Sandboxed previews can still keep wins in memory. */ }

	function recordWin(id: CharacterId) {
		winners.add(id);
		try {
			sessionStorage.setItem(winKey(id), '1');
		} catch { /* Storage can be disabled or full. */ }
	}

	const visible = (id: keyof typeof layers) => id === 'background' || id === 'logo' || winners.has(id);

	function setup(stage: Stage, start: () => void) {
		ids.forEach((id, z) => stage.add(() => {
			const [left, top, w, h] = layers[id];
			const name = id === 'logo' ? gameTitle : 'Title ' + id;
			const sprite = createSprite({
				name, visible: visible(id), images: [{ name, file: image(id) }],
				size: [w, h, 1],
				position: [left + w / 2 - width / 2, height / 2 - top - h / 2, z],
			});
			if (id !== 'background') return sprite;
			return sprite.onSetup(() => {
				// Fill widescreen from the top, keeping the moon and the foreground proportions intact.
				const { x, y } = camera.cameraRef.screenResolution;
				const scale = Math.max(1, (x / y) * height / width);
				sprite.group?.scale.setScalar(scale);
				sprite.setPosition(0, (1 - scale) * height / 2, z);
			});
		}));
		stage.add(() => createRect({
			name: 'New game', screenAnchor: 'center', screenPosition: [0, 0],
			width: 768, height: 432, fillColor: null,
		}).hoverArea({ onClick: start }));
		stage.add(() => notice('bottom-center', 0, -15));
	}

	return { camera, setup, recordWin, preload: () => preloadImages(ids.filter(visible).map(image)) };
}
