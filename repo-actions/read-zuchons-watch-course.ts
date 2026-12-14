import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { parseTiledLevel } from '@zylem/game-lib/core';

import { courses as courseList } from '../src/demos/zuchons-watch/courses.ts';

const maps = new URL('../public/beacon-run/', import.meta.url);
export const courses = courseList.map(course => course.id);

/** Read the same TMJ and external TSJ as the gallery, with optional Creator asset URLs. */
export async function readCourse(
	name: typeof courses[number],
	options: { assets?: Record<string, string>; watch?: (file: string) => void } = {},
) {
	const source = new URL(name + '.tmj', maps);
	async function readJSON(url: string) {
		if (!url.startsWith(maps.href)) throw new Error('Unknown course file ' + url);
		const path = fileURLToPath(url);
		options.watch?.(path);
		return JSON.parse(await readFile(path, 'utf8')) as unknown;
	}
	const level = await parseTiledLevel(await readJSON(source.href), {
		source, readTileset: readJSON,
		resolveAsset(url) {
			if (!options.assets) return url;
			const path = url.startsWith(maps.href) && decodeURIComponent(url.slice(maps.href.length));
			if (!path || !Object.hasOwn(options.assets, path)) throw new Error('Missing Creator asset for ' + url);
			return options.assets[path]!;
		},
	});
	// Keep the original map name in diagnostics when this document moves between machines.
	level.tilemap!.source = name + '.tmj';
	return level;
}
