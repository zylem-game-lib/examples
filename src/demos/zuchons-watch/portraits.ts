import { createRect, createSprite } from '@zylem/game-lib/entity';
import { getGlobal, globalChange } from '@zylem/game-lib/globals';
import { characters, getCharacter, type CharacterId } from './characters';
import { art } from './resources';

const portraitSheet = art('ui/zuchon-portraits-animated.png');
const columns = 6;
const poses = ['idle', 'half', 'blink', 'smile'] as const;

// Column order is fixed by the artwork, independent of the character select grid.
const portraits = {
	captain: { column: 0, firstBlink: 0.93 },
	'zoot-suit-rival': { column: 1, firstBlink: 2.29 },
	princess: { column: 3, firstBlink: 2.77 },
} satisfies Record<CharacterId, { column: number; firstBlink: number }>;

export function createPortrait(id: CharacterId, x: number, y: number, active: () => boolean) {
	const { column, firstBlink } = portraits[id];
	const frames = poses.flatMap(pose => Array.from({ length: columns }, (_, i) => i === column ? pose : null));
	let untilBlink = firstBlink;
	let pose: typeof poses[number] = 'idle';

	function nextPose(delta: number) {
		if (active()) return 'smile';
		untilBlink -= delta;
		if (pose === 'smile' || untilBlink <= -0.16) untilBlink = 2.4 + Math.random() * 2.06;
		if (untilBlink > 0) return 'idle';
		// The two half-closed frames last 40 ms each, with 80 ms fully closed.
		return untilBlink > -0.04 || untilBlink <= -0.12 ? 'half' : 'blink';
	}

	return createSprite({
		name: 'Preview ' + id,
		position: { x, y: -y + 10, z: 0 },
		sheet: { file: portraitSheet, columns, rows: poses.length, frames, filter: 'nearest' },
		size: { x: 64, y: 64, z: 1 },
	}).onUpdate(({ me, delta }) => {
		const next = nextPose(delta);
		if (next !== pose) {
			pose = next;
			me.setSprite(pose);
		}
	});
}

// Screen-anchored rectangles take a whole image. Cache one small resting face per character.
const iconSize = 24;
const icons = new Map<CharacterId, string>();
let loading: Promise<void> | undefined;

async function loadIcons() {
	const image = new Image();
	image.crossOrigin = 'anonymous';
	image.src = portraitSheet;
	await image.decode();
	const canvas = document.createElement('canvas');
	canvas.width = canvas.height = iconSize;
	const ctx = canvas.getContext('2d')!;
	ctx.imageSmoothingEnabled = false;
	for (const { id } of characters) {
		ctx.clearRect(0, 0, iconSize, iconSize);
		ctx.drawImage(image, portraits[id].column * 64, 0, 64, 64, 0, 0, iconSize, iconSize);
		icons.set(id, canvas.toDataURL());
	}
}

export function preloadPortraits() {
	return loading ??= loadIcons().catch(error => {
		loading = undefined;
		throw error;
	});
}

export function createHealthPortrait(name: string, characterKey: string, x: number, y: number) {
	const icon = () => icons.get(getCharacter(getGlobal<string>(characterKey)).id);
	const face = createRect({
		name, image: icon(), width: iconSize, height: iconSize, fillColor: null, pixelArt: true,
		screenAnchor: 'top-left', screenPosition: [x, y],
	});
	const refresh = () => face.updateRect({ image: icon() });
	return face.onSetup(async () => {
		// Direct course starts can skip the local selection screen.
		if (!face.options.image) {
			await preloadPortraits();
			refresh();
		}
	}).onUpdate(globalChange<string>(characterKey, refresh));
}
