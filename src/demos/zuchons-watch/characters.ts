import type { SpriteAnimation } from '@zylem/game-lib/entity';

export type CharacterId =
	| 'captain'
	| 'zoot-suit-rival'
	| 'green-astronaut'
	| 'princess'
	| 'pachuca'
	| 'purple-astronaut';

export interface CharacterStats {
	walkSpeed: number;
	runSpeed: number;
	jumpForce: number;
	gravity: number;
	maxJumps: number;
	coyoteTime: number;
	jumpBufferTime: number;
	jumpCutMultiplier: number;
	floatFallGravityMultiplier: number;
	maxFloatFallSpeed: number;
}

export interface CharacterAbilities {
	immuneToHowl: boolean;
	canBreakBlocks: boolean;
	canPushBarrels: boolean;
	canBounceEnemies: boolean;
	enemyBounceForce: number;
}

export interface CharacterDefinition {
	id: CharacterId;
	name: string;
	sheet: string;
	icon: string;
	music: string;
	summary: string;
	stats: CharacterStats;
	abilities: CharacterAbilities;
}

const baseStats: CharacterStats = {
	walkSpeed: 6.8,
	runSpeed: 9.2,
	jumpForce: 13.4,
	gravity: 27.5,
	maxJumps: 1,
	coyoteTime: 0.25,
	jumpBufferTime: 0.12,
	jumpCutMultiplier: 0.48,
	floatFallGravityMultiplier: 1,
	maxFloatFallSpeed: 0,
};

const baseAbilities: CharacterAbilities = {
	immuneToHowl: false,
	canBreakBlocks: false,
	canPushBarrels: false,
	canBounceEnemies: false,
	enemyBounceForce: 0,
};

const zootSuitStats: Partial<CharacterStats> = {
	walkSpeed: 5.8,
	runSpeed: 10.6,
	coyoteTime: 0.36,
};

function defineCharacter(
	id: CharacterId,
	name: string,
	music: string,
	summary: string,
	stats: Partial<CharacterStats> = {},
	abilities: Partial<CharacterAbilities> = {},
): CharacterDefinition {
	return {
		id,
		name,
		sheet: `zuchon-${id}.png`,
		icon: `zuchon-${id}-icon.png`,
		music,
		summary,
		stats: { ...baseStats, ...stats },
		abilities: { ...baseAbilities, ...abilities },
	};
}

export const characters: readonly CharacterDefinition[] = [
	defineCharacter(
		'captain',
		'Captain',
		'copper-coast.flac',
		'Balanced · Breaks blocks · Pushes barrels',
		{},
		{ canBreakBlocks: true, canPushBarrels: true },
	),
	defineCharacter(
		'zoot-suit-rival',
		'Zoot Suit Rival',
		'boardwalk-brass.flac',
		'Fast sprint · Long coyote time · Immune to howls',
		zootSuitStats,
		{ immuneToHowl: true },
	),
	defineCharacter(
		'green-astronaut',
		'Green Astronaut',
		'orbital-sunrise.flac',
		'Slow · High jump · Pushes barrels',
		{ walkSpeed: 5.4, runSpeed: 7.4, jumpForce: 15.2 },
		{ canPushBarrels: true },
	),
	defineCharacter(
		'princess',
		'Princess',
		'clockwork-ballroom.flac',
		'Balanced · Floaty fall · Bounces off crabs',
		{ floatFallGravityMultiplier: 0.28, maxFloatFallSpeed: 3.0 },
		{ canBounceEnemies: true, enemyBounceForce: 12.6 },
	),
	defineCharacter(
		'pachuca',
		'Pachuca',
		'pier-pressure.flac',
		'Fast sprint · Long coyote time · Immune to howls',
		zootSuitStats,
		{ immuneToHowl: true },
	),
	defineCharacter(
		'purple-astronaut',
		'Purple Astronaut',
		'violet-hour.flac',
		'Slow · Double jump',
		{ walkSpeed: 5.4, runSpeed: 7.4, jumpForce: 13.0, maxJumps: 2 },
	),
];

export const defaultCharacterId: CharacterId = 'captain';

export function getCharacter(id?: string): CharacterDefinition {
	return characters.find(character => character.id === id) ?? characters[0]!;
}

export const zuchonSheetSpec = {
	columns: 6,
	rows: 3,
	frameSize: 64,
	paintedHeight: 54,
} as const;

const idleFrames = ['idle-1', 'idle-2', 'idle-3', 'idle-4', 'idle-5', 'idle-6'];
const runFrames = ['run-1', 'run-2', 'run-3', 'run-4', 'run-5', 'run-6'];
const jumpFrames = ['jump-1', 'jump-2', 'jump-3', 'jump-4', 'jump-5', 'jump-6'];
export const zuchonFrames = [...idleFrames, ...runFrames, ...jumpFrames];

export const zuchonAnimations: SpriteAnimation[] = [
	{ name: 'idle', frames: idleFrames, speed: [0.33, 0.22, 0.26, 0.25, 0.10, 0.28], loop: true },
	{ name: 'run', frames: runFrames, speed: [0.09, 0.08, 0.08, 0.09, 0.08, 0.08], loop: true },
	{ name: 'jump', frames: jumpFrames, speed: [0.10, 0.09, 0.10, 0.14, 0.11, 0.11], loop: false },
];
