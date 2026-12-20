import type { SpriteSheet } from '@zylem/game-lib/entity';
import type { SpriteCursorConfig } from '@zylem/game-lib/input';
import { ImageLoader } from 'three';
import { characters, zuchonFrames, zuchonSheetSpec, type CharacterDefinition } from './characters';
import { art } from './resources';
export { art } from './resources';

const sheet = art('quest-cursor.png');
const glove = { sheet, size: [36, 36], hotspot: [4, 3] } as const;
export const questCursor: SpriteCursorConfig = {
	default: { ...glove, frames: [[298, 97, 288, 288]] },
	pressed: { ...glove, frames: [[841, 97, 288, 288]] },
	loading: {
		sheet, size: [32, 32], hotspot: [16, 16], frameMs: 90,
		// Keep the bone centered and follow the gold band clockwise around the sheet.
		frames: [
			[127, 451, 256, 256], [431, 441, 256, 256], [752, 439, 256, 256], [1058, 442, 256, 256],
			[127, 770, 256, 256], [1058, 771, 256, 256], [753, 762, 256, 256], [433, 771, 256, 256],
		],
	},
};

export const actorSheet = { file: art('sprites.png'), columns: 8, rows: 2 };
export const coveSheet = { file: art('cove-enemies.png'), columns: 4, rows: 2 };
export const actorFrame = { width: 2172 / actorSheet.columns, height: 724 / actorSheet.rows };

export const boxSheet: SpriteSheet = { file: art('zuchon-box.png'), columns: 1, rows: 1, frames: ['box'], filter: 'nearest' };
export const propImage = art('quest-props.png');
const propFrames = ['box', 'barrel', 'spikes', 'block', 'plank'] as const;

export function propSheet(frame: typeof propFrames[number]): SpriteSheet {
	return {
		file: propImage, columns: propFrames.length, rows: 1,
		frames: propFrames.map(id => id === frame ? id : null), filter: 'nearest',
	};
}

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

// Keep shared actor sheets and backdrops warm between courses.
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
