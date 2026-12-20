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

// Rows and frame durations (milliseconds) from the 64 px Zuchon v4 sheets.
export const clips = {
	idle: { durations: [330, 220, 260, 250, 100, 280], loop: true },
	run: { durations: [90, 80, 80, 90, 80, 80], loop: true },
	jump: { durations: [100, 90, 100, 140, 110, 110], loop: false },
	duck: { durations: [50, 50, 70, 290, 60, 60], loop: false, holdFrame: 3 },
	hit: { durations: [60, 60, 90, 90, 70, 80], loop: false },
	pickup: { durations: [70, 80, 110, 80, 80, 100], loop: false, grabFrame: 2 },
	carry: { durations: [120, 110, 110, 120, 110, 110], loop: true },
	throw: { durations: [80, 100, 60, 70, 90, 100], loop: false, releaseFrame: 3 },
	ghost: { durations: [160, 160, 200, 160, 110, 170], loop: true },
} as const;
export type Clip = keyof typeof clips;

export const zuchonAnimations = Object.entries(clips).map(([name, clip]) => ({
	name,
	frames: clip.durations.map((_, i) => `${name}-${i + 1}`),
	speed: clip.durations.map(ms => ms / 1000),
	loop: clip.loop,
}));
export const zuchonFrames = zuchonAnimations.flatMap(clip => clip.frames);
export const zuchonSheetSpec = {
	columns: clips.idle.durations.length,
	rows: zuchonAnimations.length,
	frameSize: 64,
	paintedHeight: 54,
	pivot: { x: 32, y: 60 },
	boxSize: 24,
} as const;

// Crate centers relative to the top left of each right-facing cell.
export const boxAnchors = {
	'captain': {
		pickup: [[58, 48], [58, 48], [58, 48], [54, 44], [55, 40], [55, 37]],
		carry: [[54, 38], [54, 39], [54, 36], [54, 38], [54, 39], [54, 36]],
		throw: [[50, 41], [47, 38], [60, 37], [65, 34], null, null],
	},
	'zoot-suit-rival': {
		pickup: [[58, 48], [58, 48], [58, 48], [54, 44], [55, 39], [56, 37]],
		carry: [[55, 38], [55, 39], [55, 36], [55, 38], [55, 39], [55, 36]],
		throw: [[49, 41], [47, 39], [60, 37], [65, 34], null, null],
	},
	'green-astronaut': {
		pickup: [[58, 48], [58, 48], [58, 48], [56, 44], [55, 40], [56, 37]],
		carry: [[55, 38], [55, 39], [55, 36], [55, 38], [55, 39], [55, 36]],
		throw: [[51, 41], [48, 38], [61, 36], [65, 33], null, null],
	},
	'princess': {
		pickup: [[58, 48], [58, 48], [58, 48], [53, 44], [54, 39], [55, 37]],
		carry: [[55, 38], [55, 39], [55, 36], [55, 38], [55, 39], [55, 36]],
		throw: [[52, 42], [49, 36], [60, 37], [65, 33], null, null],
	},
	'pachuca': {
		pickup: [[58, 48], [58, 48], [58, 48], [54, 43], [55, 38], [54, 35]],
		carry: [[56, 36], [56, 37], [56, 34], [56, 36], [56, 37], [56, 34]],
		throw: [[49, 41], [50, 36], [60, 35], [65, 31], null, null],
	},
	'purple-astronaut': {
		pickup: [[58, 48], [58, 48], [58, 48], [55, 44], [55, 40], [55, 38]],
		carry: [[55, 38], [55, 39], [55, 36], [55, 38], [55, 39], [55, 36]],
		throw: [[52, 42], [49, 36], [60, 36], [65, 33], null, null],
	},
} as const;
