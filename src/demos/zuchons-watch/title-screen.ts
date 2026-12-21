import { createCamera, Perspectives } from '@zylem/game-lib/core';
import { createRect } from '@zylem/game-lib/entity';
import { art } from './art';
import { characters } from './characters';
import { notice } from './interface';
import { addButton, gold, icon, label, panel } from './skin';
import type { Stage } from './level';
import { gameTitle } from './names';

export const titleBackgroundColor = '#0c1b3a';

export function createTitleScreen() {
	const camera = createCamera({
		perspective: Perspectives.Fixed2D, zoom: 432, position: [0, 0, 12], damping: 1, skipDebugOrbit: true,
	});

	function setup(stage: Stage, start: () => void) {
		stage.add(() => panel('Title frame', 'captain', 'center', 0, 0, 424, 280));
		stage.add(() => label(gameTitle, gameTitle, 'center', 0, -78, 64, null, gold));
		for (const side of [-1, 1]) {
			stage.add(() => icon('Star ' + side, 'star', 'center', side * 160, -78, 32));
		}
		characters.forEach(({ icon: portrait, id }, index) => {
			stage.add(() => createRect({
				name: 'Portrait ' + id, image: art(portrait), fillColor: null, pixelArt: true,
				width: 64, height: 64, screenAnchor: 'center', screenPosition: [(index - 1) * 80, 0],
				screenAnimation: { type: 'float', duration: 2 + index * 0.3, amount: 3 },
			}));
		});
		addButton(stage, {
			name: 'Start', text: 'Play', anchor: 'center', x: 0, y: 75, width: 204, height: 44,
			size: 24, color: 'gold', click: start,
		});
		stage.add(() => label('Start hint', 'Tap or press Enter', 'center', 0, 111));
		stage.add(() => createRect({
			name: 'New game', screenAnchor: 'center', screenPosition: [0, 0],
			width: 768, height: 432, fillColor: null, zDistance: 10,
		}).hoverArea({ onClick: start }));
		stage.add(() => notice('bottom-center', 0, -15));
	}

	return { camera, setup };
}
