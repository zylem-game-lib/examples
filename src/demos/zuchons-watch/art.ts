import type { SpriteSheet } from '@zylem/game-lib/entity';
import { ImageLoader } from 'three';
import { characters, zuchonFrames, zuchonSheetSpec, type CharacterDefinition } from './characters';
import { art } from './resources';
export { art } from './resources';

export const actorSheet = { file: art('sprites.png'), columns: 8, rows: 2 };
export const actorFrame = { width: 2172 / actorSheet.columns, height: 724 / actorSheet.rows };

export function createCharacterSheet(character: CharacterDefinition): SpriteSheet {
	return {
		file: art(character.sheet),
		columns: zuchonSheetSpec.columns,
		rows: zuchonSheetSpec.rows,
		frames: zuchonFrames,
		filter: 'nearest',
	};
}

export const characterImageUrls = () =>
	characters.flatMap(character => [art(character.sheet), art(character.icon)]);

// Both courses use the same art. Keep the decoded image warm through the gate.
const decoded = new Map<string, Promise<void>>();
export async function preloadImages(urls: string[]) {
	const loader = new ImageLoader();
	await Promise.all(urls.map(url => {
		let ready = decoded.get(url);
		if (!ready) {
			ready = loader.loadAsync(url).then(image => image.decode()).catch(error => {
				decoded.delete(url);
				throw error;
			});
			decoded.set(url, ready);
		}
		return ready;
	}));
}
