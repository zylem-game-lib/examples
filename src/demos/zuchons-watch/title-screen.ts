import { createCamera, Perspectives } from '@zylem/game-lib/core';
import { createRect, createSprite } from '@zylem/game-lib/entity';
import { Sprite } from 'three';
import { art, preloadImages } from './art';
import { characters, type CharacterId } from './characters';
import { notice } from './interface';
import type { Stage } from './level';
import { gameTitle } from './names';
import { hud } from './title.hud';

// The layout uses the original drawing's top-left coordinates.
const { width, height, layers } = hud;
type Layer = typeof layers[number];
type Motion = { type: 'none' | 'float' | 'sway' | 'pulse'; duration: number; amount: number };
const image = (layer: Layer) => layer.image.startsWith('/') ? layer.image : art(layer.image);
const winKey = (id: CharacterId) => `zuchons-quest:won:${id}`;

// Keep the original image available for the next visit after a win.
const grayscale = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
function grayscaleImage(image: HTMLImageElement) {
	const cached = grayscale.get(image);
	if (cached) return cached;
	const canvas = document.createElement('canvas');
	canvas.width = image.naturalWidth;
	canvas.height = image.naturalHeight;
	const ctx = canvas.getContext('2d')!;
	ctx.drawImage(image, 0, 0);
	const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
	const { data } = pixels;
	for (let i = 0; i < data.length; i += 4) {
		const gray = 0.2126 * data[i]! + 0.7152 * data[i + 1]! + 0.0722 * data[i + 2]!;
		data[i] = data[i + 1] = data[i + 2] = gray;
	}
	ctx.putImageData(pixels, 0, 0);
	grayscale.set(image, canvas);
	return canvas;
}

// A small, dim copy fills only the space outside the fitted illustration.
function backdrop(image: HTMLImageElement | HTMLCanvasElement) {
	const canvas = document.createElement('canvas');
	canvas.width = 64;
	canvas.height = 48;
	const ctx = canvas.getContext('2d')!;
	ctx.fillStyle = '#000';
	ctx.fillRect(0, 0, 64, 48);
	ctx.globalAlpha = 0.5;
	ctx.filter = 'blur(3px)';
	ctx.drawImage(image, -4, -3, 72, 54);
	return canvas;
}

function styleImage(layer: Sprite, gray: boolean, behind = false) {
	// TextureLoader may finish after setup. Swap the image before its first draw.
	const beforeRender = layer.onBeforeRender;
	layer.onBeforeRender = function (...args) {
		beforeRender.apply(this, args);
		const map = layer.material.map;
		if (!map || !(map.image instanceof HTMLImageElement)) return;
		const source = gray ? grayscaleImage(map.image) : map.image;
		map.image = behind ? backdrop(source) : source;
		map.needsUpdate = true;
		layer.onBeforeRender = beforeRender;
	};
}

export function createTitleScreen() {
	const camera = createCamera({
		perspective: Perspectives.Fixed2D, zoom: height, position: [0, 0, 12], damping: 1, skipDebugOrbit: true,
	});
	const winners = new Set<CharacterId>();
	try {
		for (const { id } of characters) {
			if (sessionStorage.getItem(winKey(id)) === '1') winners.add(id);
		}
	} catch { /* Sandboxed previews can still keep wins in memory. */ }

	function recordWin(id: CharacterId) {
		winners.add(id);
		try {
			sessionStorage.setItem(winKey(id), '1');
		} catch { /* Storage can be disabled or full. */ }
	}

	function inColor(id: Layer['id']) {
		if (id === 'logo') return true;
		if (id === 'background') return characters.every(character => winners.has(character.id));
		return winners.has(id);
	}

	// The camera first reports the host window. Its resolution can change
	// after setup when the mobile playfield or Creator preview takes over.
	function relativeWidth() {
		const { x, y } = camera.cameraRef.screenResolution;
		return x > 0 && y > 0 ? (x * height) / (y * width) : 1;
	}

	function setup(stage: Stage, start: () => void) {
		const background = layers.find(layer => layer.id === 'background')!;
		stage.add(() => {
			const sprite = createSprite({
				name: 'Title margins', images: [{ name: 'Margins', file: image(background) }],
				size: [width, height, 1], position: [0, 0, -1],
			});
			const cover = () => sprite.group?.scale.setScalar(Math.max(1, relativeWidth()));
			sprite.onSetup(() => {
				cover();
				const layer = sprite.group?.children[0];
				if (layer instanceof Sprite) styleImage(layer, !inColor('background'), true);
			});
			return sprite.onUpdate(cover);
		});
		layers.forEach((entry, z) => stage.add(() => {
			const { id, width: w, height: h } = entry;
			const name = id === 'logo' ? gameTitle : 'Title ' + id;
			const sprite = createSprite({
				name, images: [{ name, file: image(entry) }], size: [w, h, 1],
			});
			const motion: Motion = entry.animation;
			let fit = 1;
			let elapsed = 0;
			function place(offset: number) {
				const left = entry.x + (motion.type === 'sway' ? offset : 0);
				const top = entry.y - (motion.type === 'float' ? offset : 0);
				const scale = motion.type === 'pulse' ? 1 + offset / 100 : 1;
				sprite.group?.scale.setScalar(fit * scale);
				sprite.setPosition(fit * (left + (w - width) / 2), fit * ((height - h) / 2 - top), z);
			}
			sprite.onSetup(() => {
				const layer = sprite.group?.children[0];
				if (layer instanceof Sprite && entry.grayscale && !inColor(id)) styleImage(layer, true);
				fit = 1;
				elapsed = 0;
				place(0);
			});
			return sprite.onUpdate(({ delta }) => {
				const scale = Math.min(1, relativeWidth());
				if (motion.type === 'none' && fit === scale) return;
				fit = scale;
				elapsed += delta;
				place(Math.sin(elapsed * 2 * Math.PI / motion.duration) * motion.amount);
			});
		}));
		stage.add(() => createRect({
			name: 'New game', screenAnchor: 'center', screenPosition: [0, 0],
			width: 768, height: 432, fillColor: null,
		}).hoverArea({ onClick: start }));
		stage.add(() => notice('bottom-center', 0, -15));
	}

	return { camera, setup, recordWin, preload: () => preloadImages(layers.map(image)) };
}
