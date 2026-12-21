import { createRect, createText, type ScreenAnchor } from '@zylem/game-lib/entity';
import { createFont } from '@zylem/game-lib/fonts';
import { art } from './art';
import type { Stage } from './level';

export const ink = '#101839';
export const cream = '#fff8df';
export const gold = '#ffda65';
export const ui = (name: string) => art('ui/' + name + '.png');

const harbor = createFont({ family: 'Zuchon Harbor', src: art('ui/ZuchonHarbor.woff2') });
const pearl = createFont({ family: 'Zuchon Harbor Pearl', src: art('ui/ZuchonHarborPearl.woff2') });
const rally = createFont({ family: 'Zuchon Rally Gold', src: art('ui/ZuchonRallyGold.woff2') });

export function label(name: string, text: string, anchor: ScreenAnchor, x: number, y: number,
	size = 16, fill: string | null = null, color = cream, padding = 0) {
	return createText({
		name, text, screenAnchor: anchor, screenPosition: [x, y], fontSize: size,
		font: size >= 32 ? rally : color === cream ? pearl : harbor,
		fontColor: color, backgroundColor: fill, padding,
	});
}

type WindowSkin = 'captain' | 'pearl' | 'ivory';

export function surface(skin: WindowSkin) {
	const cap = skin === 'pearl' ? 10 : 13;
	return { image: ui('window-' + skin), imageSlice: [cap, cap, cap, cap] as const };
}

export function panel(name: string, skin: WindowSkin, anchor: ScreenAnchor,
	x: number, y: number, width: number, height: number, zDistance = 3) {
	return createRect({
		name, width, height, screenAnchor: anchor, screenPosition: [x, y], zDistance,
		...surface(skin), pixelArt: true, fillColor: null,
	});
}

export function icon(name: string, sprite: string, anchor: ScreenAnchor, x: number, y: number, size = 22) {
	return createRect({
		name, image: ui('icon-' + sprite), fillColor: null, pixelArt: true, width: size, height: size,
		screenAnchor: anchor, screenPosition: [x, y], zDistance: 2,
	});
}

interface Button {
	name: string;
	text: string | (() => string);
	color: 'gold' | 'blue' | 'red';
	anchor: 'center' | 'bottom-center' | 'top-right' | 'top-left';
	x: number;
	y: number;
	width: number;
	height?: number;
	size?: number;
	click: () => void;
	select?: () => void;
	selected?: () => boolean;
	visible?: () => boolean;
}

export function addButton(stage: Stage, options: Button) {
	const { name, text, color, anchor, x, y, width, height = 36, size = 16, selected, visible } = options;
	const caption = () => typeof text === 'function' ? text() : text;
	stage.add(() => {
		let hovered = false;
		let pressed = 0;
		const normal = ui('button-' + color + '-normal');
		const focused = ui('button-' + color + '-focused');
		const down = ui('button-' + color + '-pressed');
		const image = () => {
			if (pressed > 0) return down;
			return (selected?.() ?? hovered) ? focused : normal;
		};
		const button = createRect({
			name: name + ' card', screenAnchor: anchor, screenPosition: [x, y], width, height,
			image: image(), imageSlice: [17, 12, 17, 11], pixelArt: true, fillColor: null, zDistance: 2,
		});
		const sync = () => {
			if (button.group && visible) button.group.visible = visible();
			const next = image();
			if (button.options.image !== next) button.updateRect({ image: next });
		};
		return button.hoverArea({
			onEnter: () => { hovered = true; options.select?.(); },
			onLeave: () => { hovered = false; },
			onClick: () => {
				if (visible && !visible()) return;
				pressed = 0.12;
				options.click();
			},
		}).onSetup(sync).onUpdate(({ delta }) => {
			if (pressed > 0) pressed -= delta;
			sync();
		});
	});
	stage.add(() => {
		const inset = (height - Math.ceil(size * 1.4)) / 2;
		const dx = anchor === 'top-right' ? -18 : anchor === 'top-left' ? 20 : 0;
		const dy = anchor === 'center' ? 0 : anchor === 'bottom-center' ? -inset : inset;
		const title = label(name, caption(), anchor, x + dx, y + dy - 1, size, null, color === 'gold' ? ink : cream);
		const sync = () => {
			if (title.group && visible) title.group.visible = visible();
			const next = caption();
			if (title.options.text !== next) title.updateText(next);
		};
		return title.onSetup(sync).onUpdate(sync);
	});
}
