import { Mesh, MeshBasicMaterial, PlaneGeometry } from 'three';
import type { CameraWrapper } from '@zylem/game-lib/core';
import { create, createRect, createText } from '@zylem/game-lib/entity';
import { breezeFonts } from '@zylem/game-lib/fonts';
import border from '../../assets/hud/desktop/border-main.png';
import controller from '../../assets/hud/desktop/emblem.png';
import trophy from '../../assets/hud/desktop/icon-trophy.png';
import dialog from '../../assets/hud/desktop/window-dialog.png';
import tray from '../../assets/hud/desktop/window-hud.png';
import primary from '../../assets/hud/desktop/button-primary-normal.png';
import focused from '../../assets/hud/desktop/button-primary-focused.png';
import { createHudCounter } from '../_shared/hud-counter';

const label = { font: breezeFonts.text, fontColor: '#242839', fontSize: 16, padding: 0 };
const light = { ...label, fontColor: '#fff3c8' };
const heading = { ...label, font: breezeFonts.displayColor, fontColor: '#21376c', fontSize: 32 };
const picture = { fillColor: null, pixelArt: true };
const panel = { ...picture, imageSlice: [10, 10, 10, 12] as const, zDistance: 3 };
const margins = { top: 88, bottom: 68, side: 22 };

interface DesktopHudOptions {
	camera: CameraWrapper;
	goalScore: number;
	courtWidth: number;
	courtHeight: number;
	openMenu: () => void;
	restart: () => void;
}

function button(name: string, text: string, anchor: 'center' | 'bottom-center', y: number, click: () => void) {
	const bg = createRect({
		...picture, image: primary, imageSlice: [10, 10, 10, 10], name: name + ' button',
		width: 114, height: 32, screenAnchor: anchor, screenPosition: [0, y], zDistance: 2,
	});
	bg.hoverArea({
		onEnter: () => bg.updateRect({ image: focused }),
		onLeave: () => bg.updateRect({ image: primary }),
		onClick: () => { if (bg.group?.visible) click(); },
	});
	const caption = createText({
		...label, name, text, fontColor: '#fff7d6',
		screenAnchor: anchor, screenPosition: [0, y - (anchor === 'center' ? 1 : 6)],
	});
	return [bg, caption];
}

export function createDesktopHud({ camera, goalScore, courtWidth, courtHeight, openMenu, restart }: DesktopHudOptions) {
	const material = new MeshBasicMaterial({ color: '#101122' });
	const court = create({ name: 'Court', position: { x: 0, y: 0, z: -1 } })
		.add(new Mesh(new PlaneGeometry(courtWidth, courtHeight), material));
	const rim = createRect({
		...panel, image: border, name: 'Court frame', screenAnchor: 'center',
		screenPosition: [0, (margins.top - margins.bottom) / 2],
	});
	const playerOne = createHudCounter('breeze', 'p1Text', 'Player 1', 0, -104);
	const playerTwo = createHudCounter('breeze', 'p2Text', 'Player 2', 0, 104);
	const icon = createRect({
		...picture, name: 'Gamepad', image: controller, width: 80, height: 80,
		screenAnchor: 'top-center', screenPosition: [0, -9],
	});
	const goal = createText({
		...light, name: 'Goal', text: `First to ${goalScore}`,
		screenAnchor: 'top-center', screenPosition: [0, 47],
	});
	const statusBar = createRect({
		...panel, name: 'Status bar', image: tray, width: 346, height: 48,
		screenAnchor: 'bottom-center', screenPosition: [0, -5],
	});
	const keys = [
		createText({
			...light, name: 'Player 1 keys', text: 'P1  W / S',
			screenAnchor: 'bottom-center', screenPosition: [-111, -18],
		}),
		createText({
			...light, name: 'Player 2 keys', text: 'P2  ↑ / ↓',
			screenAnchor: 'bottom-center', screenPosition: [111, -18],
		}),
	];
	const menu = button('Menu', 'Menu  Esc', 'bottom-center', -13, openMenu);
	const winner = createText({
		...heading, name: 'winnerText', text: '', screenAnchor: 'center', screenPosition: [0, -16],
	});
	const result = createText({
		...label, name: 'Final score', text: '', screenAnchor: 'center', screenPosition: [0, 14],
	});
	const results = [
		createRect({
			...panel, name: 'Match result', image: dialog, width: 296, height: 164,
			screenAnchor: 'center', screenPosition: [0, 0],
		}),
		createRect({
			...picture, name: 'Trophy', image: trophy, width: 40, height: 40,
			screenAnchor: 'center', screenPosition: [0, -52],
		}),
		winner, result, ...button('Rematch', 'Play again', 'center', 48, restart),
	];
	for (const item of results) item.setOptions({ visible: false });

	// The frame surrounds the physical court, keeping both goal lines visible on resize.
	let lastWidth = 0;
	let lastHeight = 0;
	function fitToViewport() {
		const { x: width, y: height } = camera.cameraRef.screenResolution;
		if (width === lastWidth && height === lastHeight) return;
		lastWidth = width;
		lastHeight = height;
		const { top, bottom, side } = margins;
		const unitsPerPixel = Math.max(
			courtWidth / Math.max(1, width - 2 * side),
			courtHeight / Math.max(1, height - top - bottom),
		);
		rim.updateRect({
			width: Math.round(courtWidth / unitsPerPixel) + 14,
			height: Math.round(courtHeight / unitsPerPixel) + 14,
		});
		camera.setPerspective('fixed-2d', {
			position: { x: 0, y: (top - bottom) * unitsPerPixel / 2, z: 10 },
			zoom: height * unitsPerPixel,
		});
	}

	return {
		entities: [court, rim, ...playerOne.entities, ...playerTwo.entities, icon, goal, statusBar, ...keys, ...menu, ...results],
		fitToViewport,
		p1Score: playerOne.counter,
		p2Score: playerTwo.counter,
		setAppearance(color: string, hints: boolean) {
			material.color.set(color);
			for (const item of keys) {
				if (item.group) item.group.visible = hints;
			}
			statusBar.updateRect({ width: hints ? 346 : 132 });
		},
		showResult(player: string, p1: number, p2: number) {
			for (const item of results) {
				if (item.group) item.group.visible = Boolean(player);
			}
			if (!player) return;
			winner.updateText(player === 'p1' ? 'Player 1 wins!' : 'Player 2 wins!');
			result.updateText(`Final score   ${p1} - ${p2}`);
		},
	};
}
