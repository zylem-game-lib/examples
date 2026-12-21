import { createRect, createText } from '@zylem/game-lib/entity';
import { breezeFonts, orbitFonts } from '@zylem/game-lib/fonts';
import breezePanel from '../../assets/hud/desktop/window-main.png';
import orbitPanel from '../../assets/hud/orbit/window-hud.png';

const themes = {
	breeze: {
		fonts: breezeFonts, panel: breezePanel, labelColor: '#242839', valueColor: '#21376c',
		width: 108, height: 64, slice: [10, 10, 10, 12], top: 8, labelY: 14, valueY: 27,
	},
	orbit: {
		fonts: orbitFonts, panel: orbitPanel, labelColor: '#96eaff', valueColor: '#96eaff',
		width: 112, height: 52, slice: [14, 8, 14, 8], top: 6, labelY: 7, valueY: 15,
	},
} as const;

/** The label and frame stay fixed as the value changes. Offsets are from the top center. */
export function createHudCounter(
	theme: keyof typeof themes,
	name: string,
	label: string,
	value: number,
	x: number,
) {
	const skin = themes[theme];
	const frame = createRect({
		name: `${name}-frame`,
		image: skin.panel,
		imageSlice: skin.slice,
		pixelArt: true,
		fillColor: null,
		width: skin.width,
		height: skin.height,
		screenAnchor: 'top-center',
		screenPosition: [x, skin.top],
		zDistance: 3,
	});
	const caption = createText({
		name: `${name}-label`,
		text: label,
		font: skin.fonts.text,
		fontColor: skin.labelColor,
		fontSize: 16,
		padding: 0,
		screenAnchor: 'top-center',
		screenPosition: [x, skin.labelY],
	});
	const counter = createText({
		name,
		text: String(value),
		font: skin.fonts.displayColor,
		fontColor: skin.valueColor,
		fontSize: 32,
		padding: 0,
		screenAnchor: 'top-center',
		screenPosition: [x, skin.valueY],
	});
	return { counter, entities: [frame, caption, counter] };
}
