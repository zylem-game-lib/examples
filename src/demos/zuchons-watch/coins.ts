import type { LevelDocument } from '@zylem/game-lib/core';

export const COIN_TYPE = 'beacon-coin';

export function countLevelCoins(level: LevelDocument): number {
	return level.entities.filter(entry => entry.catalog?.typeId === COIN_TYPE).length;
}
