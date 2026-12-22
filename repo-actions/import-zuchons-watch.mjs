// Creates an editable project through Creator's project, file and asset APIs.
import { readFile, readdir } from 'node:fs/promises';
import { characters } from '../src/demos/zuchons-watch/characters.ts';
import { courses } from '../src/demos/zuchons-watch/courses.ts';
import { gameTitle as title } from '../src/demos/zuchons-watch/names.ts';
import { readCourse } from './read-zuchons-watch-course.ts';

const origin = new URL(process.argv[2] ?? 'http://localhost:3000').origin;
const source = new URL('../src/demos/zuchons-watch/', import.meta.url);
const assets = new URL('../public/beacon-run/', import.meta.url);
const files = new Map();
const uiFiles = (await readdir(new URL('ui/', assets))).map(name => 'ui/' + name);
const media = new Set([
	...uiFiles.filter(name => name.endsWith('.png')),
	'coast-cover.png', 'sprites.png', 'coin-icon.png', 'effects.wav',
	'quest-cursor.png', 'beyond-the-lighthouse.flac', 'paws-on-deck.flac',
	'quest-props.png', 'zuchon-box.png', 'life-urn.png', 'cove-enemies.png', 'howl.wav',
	...courses.map(course => course.background),
	'copper-coast-tiles.png',
	...characters.flatMap(({ sheet, icon, music }) => [sheet, icon, music]),
]);
const mimeTypes = { png: 'image/png', wav: 'audio/wav', flac: 'audio/flac' };

async function api(path, method, body) {
	const form = body instanceof FormData;
	const headers = {};
	if (body && !form) headers['Content-Type'] = 'application/json';
	if (process.env.CREATOR_COOKIE) headers.Cookie = process.env.CREATOR_COOKIE;
	const response = await fetch(origin + '/api' + path, {
		method, headers, body: form ? body : JSON.stringify(body), redirect: 'error',
	});
	if (!response.ok) throw new Error(`${method} ${path} returned ${response.status}: ${await response.text()}`);
	return response.json();
}

for (const name of ['zuchons-watch', 'courses', 'level', 'interface', 'skin', 'pause', 'title-screen', 'character-select', 'portraits', 'characters', 'runner', 'effects', 'power-ups', 'actors', 'art', 'coins', 'names', 'sound']) {
	files.set('src/' + (name === 'zuchons-watch' ? 'game' : name) + '.ts', await readFile(new URL(name + '.ts', source), 'utf8'));
}
files.set('README.md', await readFile(new URL('CREATOR.md', source), 'utf8'));

const uploads = [];
let project;
try {
	project = await api('/projects', 'POST', { name: title, templateId: 'empty' });
	const urls = {};
	// Creator's media library accepts images and audio. Embed the small web fonts in resources.ts.
	for (const name of uiFiles.filter(file => file.endsWith('.woff2'))) {
		const font = await readFile(new URL(name, assets));
		urls[name] = 'data:font/woff2;base64,' + font.toString('base64');
	}
	for (const name of media) {
		const type = mimeTypes[name.split('.').at(-1)];
		const form = new FormData();
		form.set('kind', type.split('/')[0]);
		form.set('file', new Blob([await readFile(new URL(name, assets))], { type }), name.replace('/', '-'));
		const asset = await api('/assets', 'POST', form);
		uploads.push(asset.id);
		urls[name] = '/api/assets/' + asset.id + '/raw';
	}
	const projectPath = '/projects/' + project.id;
	// Creator locates the Workbench stages in the entry file to name their level modules.
	for (const [path, content] of files) {
		await api(projectPath + '/file', 'PUT', { path, content, kind: path.endsWith('.ts') ? 'code' : 'other' });
	}
	async function importCourse(name, stageIndex, binding) {
		const document = await readCourse(name, { assets: urls });
		const { path, identifier } = await api(projectPath + '/stages/' + stageIndex + '/level', 'PUT', document);
		const module = './' + path.slice('src/'.length, -'.ts'.length);
		return `import { ${identifier} as ${binding} } from ${JSON.stringify(module)};`;
	}
	const imports = [];
	const entries = [];
	for (const [i, { id }] of courses.entries()) {
		const binding = 'course' + (i + 1);
		imports.push(await importCourse(id, i + 2, binding));
		entries.push(`\t'${id}': ${binding},`);
	}
	const resources = `import { countLevelCoins } from './coins';
import type { Course } from './courses';
${imports.join('\n')}

const assets: Record<string, string> = ${JSON.stringify(urls, null, 2)};
export const art = (file: string) => assets[file]!;
const levels = {
${entries.join('\n')}
};
export const coinTotal = Object.values(levels).reduce((sum, level) => sum + countLevelCoins(level), 0);
export const prefetchCourse = (_name: Course['id']) => Promise.resolve();
export async function loadCourse(name: Course['id']) {
	return levels[name];
}
`;
	await api(projectPath + '/file', 'PUT', { path: 'src/resources.ts', content: resources, kind: 'code' });
	console.log('Open ' + title + ' in Creator at ' + origin + '/projects/' + project.id + '/game');
} catch (error) {
	// A partial import belongs only to this invocation.
	const cleanup = [...uploads.map(id => '/assets/' + id), ...(project ? ['/projects/' + project.id] : [])];
	for (const path of cleanup) {
		try { await api(path, 'DELETE'); }
		catch (cleanupError) { console.error('Could not remove ' + path, cleanupError.message); }
	}
	console.error(error.message);
	process.exitCode = 1;
}
