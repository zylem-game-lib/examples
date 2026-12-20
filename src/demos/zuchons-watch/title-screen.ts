import { createCamera, Perspectives } from '@zylem/game-lib/core';
import { createRect } from '@zylem/game-lib/entity';
import { gold, ink, label, notice } from './interface';
import type { Stage } from './level';
import { gameTitle } from './names';

export const titleBackgroundColor = '#0c1b3a';

export function createTitleScreen() {
	const camera = createCamera({
		perspective: Perspectives.Fixed2D, zoom: 432, position: [0, 0, 12], damping: 1, skipDebugOrbit: true,
	});

	function setup(stage: Stage, start: () => void) {
		stage.add(() => label(gameTitle, gameTitle, 'center', 0, -28, 56, null, gold, 8));
		stage.add(() => label('Start', 'Play  ↵', 'center', 0, 56, 20, gold, ink, 10).hoverArea({ onClick: start }));
		stage.add(() => createRect({
			name: 'New game', screenAnchor: 'center', screenPosition: [0, 0],
			width: 768, height: 432, fillColor: null,
		}).hoverArea({ onClick: start }));
		stage.add(() => notice('bottom-center', 0, -15));
	}

	return { camera, setup };
}
