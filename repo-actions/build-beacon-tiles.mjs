import { readFileSync, writeFileSync } from 'node:fs';
import { decodePng, encodePng } from './build-sprite-atlas.mjs';

const directory = new URL('../public/beacon-run/', import.meta.url);
const source = decodePng(readFileSync(new URL('tiles.png', directory)));
const atlas = JSON.parse(readFileSync(new URL('copper-coast.tsj', directory), 'utf8'));
const { tilewidth: width, tileheight: height } = atlas;

// Source rectangles are [left, top, width, height] in the artist's sheet.
// Pick the interior of the continuous grass and masonry strips so adjoining cells meet.
const solids = [
	[49, 33, 178, 155], [227, 33, 176, 155], [403, 33, 164, 155],
	[675, 7, 130, 160], [805, 7, 133, 160], [938, 7, 105, 160],
	[1190, 27, 202, 202], // crate
];
// Decorations sit on the bottom of a cell. The height limit on the spikes matches their sensor.
const decorations = [
	{ rect: [1393, 98, source.width - 1393, 136], maxWidth: .94, maxHeight: .60 }, // spikes
	{ rect: [6, 305, 187, 145], maxWidth: .97, maxHeight: .75 }, // grass
	{ rect: [201, 306, 183, 144], maxWidth: .97, maxHeight: .75 },
	{ rect: [407, 287, 204, 163], maxWidth: 1, maxHeight: 1 }, // fence
	{ rect: [637, 277, 165, 173], maxWidth: .92, maxHeight: 1 }, // trail sign
	{ rect: [833, 250, 178, 192], maxWidth: .96, maxHeight: 1 }, // checkpoint flag
];

function blank(w, h) {
	return { width: w, height: h, channels: 4, pixels: Buffer.alloc(w * h * 4) };
}

function draw(input, [sx, sy, sw, sh], output, dx, dy, dw, dh) {
	if (sx < 0 || sy < 0 || sx + sw > input.width || sy + sh > input.height ||
		dx < 0 || dy < 0 || dx + dw > output.width || dy + dh > output.height) {
		throw new Error('Atlas crop or placement outside the image');
	}
	for (let y = 0; y < dh; y++) {
		const sourceY = sy + Math.floor((y + .5) * sh / dh);
		for (let x = 0; x < dw; x++) {
			const sourceX = sx + Math.floor((x + .5) * sw / dw);
			const from = (sourceY * input.width + sourceX) * input.channels;
			const to = ((y + dy) * output.width + x + dx) * 4;
			const alpha = input.channels === 4 ? input.pixels[from + 3] / 255 : 1;
			if (!alpha) continue;
			const behind = (1 - alpha) * output.pixels[to + 3] / 255;
			for (let channel = 0; channel < 3; channel++) {
				output.pixels[to + channel] = Math.round((input.pixels[from + channel] * alpha + output.pixels[to + channel] * behind) / (alpha + behind));
			}
			output.pixels[to + 3] = Math.round((alpha + behind) * 255);
		}
	}
}

const tiles = Array.from({ length: atlas.tilecount }, () => blank(width, height));
for (const [id, rect] of solids.entries()) draw(source, rect, tiles[id], 0, 0, width, height);
for (const [index, { rect, maxWidth, maxHeight }] of decorations.entries()) {
	const scale = Math.min(width * maxWidth / rect[2], height * maxHeight / rect[3]);
	const w = Math.round(rect[2] * scale), h = Math.round(rect[3] * scale);
	draw(source, rect, tiles[solids.length + index], Math.round((width - w) / 2), height - h, w, h);
}

// Join the blue lighthouse at source resolution. The roof supplies the lantern's cornice.
// The windowed shaft and doorway begin below the neighboring artwork on the sheet.
const lighthouse = blank(386, 658);
const parts = [
	{ rect: [880, 677, 386, 200], top: 458 }, // arched door and stone foundation
	{ rect: [373, 688, 289, 188], top: 273 }, // blue stripe, window and gold ledge
	{ rect: [724, 519, 341, 128], top: 146 }, // beacon and balcony
	{ rect: [173, 526, 286, 148], top: 0 }, // blue roof and finial
];
for (const { rect, top } of parts) {
	const [, , w, h] = rect;
	draw(source, rect, lighthouse, Math.round((lighthouse.width - w) / 2), top, w, h);
}

// Scale the complete landmark once, centered on the goal and grounded in its 3 × 5 map cells.
const tower = blank(3 * width, 5 * height);
const scale = Math.min(2.76 * width / lighthouse.width, tower.height / lighthouse.height);
const w = Math.round(lighthouse.width * scale), h = Math.round(lighthouse.height * scale);
draw(lighthouse, [0, 0, lighthouse.width, lighthouse.height], tower,
	Math.round((tower.width - w) / 2), tower.height - h, w, h);
for (let i = 0; i < 15; i++) {
	draw(tower, [(i % 3) * width, Math.floor(i / 3) * height, width, height], tiles[16 + i], 0, 0, width, height);
}

// Extend the edge texels into the gutters, including transparent edges and corners.
const output = blank(atlas.imagewidth, atlas.imageheight);
const pad = atlas.margin;
const strideX = width + atlas.spacing, strideY = height + atlas.spacing;
if (atlas.spacing !== 2 * pad || output.width !== atlas.columns * strideX ||
	output.height !== Math.ceil(tiles.length / atlas.columns) * strideY) {
	throw new Error('Tiled atlas dimensions must include a gutter on each side of every cell');
}
for (const [id, tile] of tiles.entries()) {
	const left = (id % atlas.columns) * strideX, top = Math.floor(id / atlas.columns) * strideY;
	for (let y = 0; y < strideY; y++) {
		const row = Math.max(0, Math.min(height - 1, y - pad)) * width;
		for (let x = 0; x < strideX; x++) {
			const from = (row + Math.max(0, Math.min(width - 1, x - pad))) * 4;
			tile.pixels.copy(output.pixels, ((top + y) * output.width + left + x) * 4, from, from + 4);
		}
	}
}
writeFileSync(new URL(atlas.image, directory), encodePng(output.width, output.height, output.pixels));
