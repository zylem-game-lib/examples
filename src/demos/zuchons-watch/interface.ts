import type { Stage } from './level';
import { createRect, createText, type ScreenAnchor } from '@zylem/game-lib/entity';
import { getGlobal, globalChange, globalChanges } from '@zylem/game-lib/globals';
import { art } from './art';
import { gameTitle } from './names';

const ink = '#0c0814';
const cream = '#fff1ca';
const gold = '#ffda87';

function label(name: string, text: string, anchor: ScreenAnchor, x: number, y: number,
	size = 16, fill: string | null = ink, color = cream, padding = 6) {
	return createText({
		name, text, screenAnchor: anchor, screenPosition: [x, y], fontSize: size,
		fontFamily: 'Consolas, Menlo, monospace', fontColor: color, backgroundColor: fill, padding,
	});
}

function notice(anchor: ScreenAnchor, x: number, y: number) {
	const text = label('Notice', '', anchor, x, y, 14);
	return text.onSetup(() => { if (text.group) text.group.visible = false; }).onUpdate(globalChange<string>('notice', message => {
		text.updateText(message);
		if (text.group) text.group.visible = Boolean(message);
	}));
}

export function addSoundButton(stage: Stage, toggle: () => void) {
	stage.add(() => {
		const button = label('Sound', getGlobal('muted') ? 'Sound off' : 'Sound on', 'top-right', -16, 14, 15, ink, cream, 9);
		return button.hoverArea({ onClick: toggle }).onUpdate(
			globalChange<boolean>('muted', muted => button.updateText(muted ? 'Sound off' : 'Sound on')),
		);
	});
}

export function addMenu(stage: Stage, heading: typeof gameTitle | 'You Win' | 'Game Over', start: () => void) {
	const title = heading === gameTitle;
	stage.add(() => label('Heading', heading, 'center-left', 40, -73, 40, ink, gold, 10));
	const description = title ? 'Follow the coast to the lighthouse.' :
		heading === 'You Win' ? 'You reached the lighthouse.' : 'You ran out of lives.';
	stage.add(() => label('Description', description, 'center-left', 40, 5, 15));
	if (!title) {
		stage.add(() => {
			const result = label('Final coins', `${getGlobal('coins')} / ${getGlobal('coinTotal')} coins`, 'center-left', 40, 39, 16, ink, gold);
			return result.onUpdate(globalChanges<number>(['coins', 'coinTotal'], ([coins, total]) =>
				result.updateText(`${coins} / ${total} coins`)));
		});
	}
	const action = title ? 'New game' : 'Play again';
	stage.add(() => label(action, action + '  ↵', 'center-left', 40, title ? 58 : 94, 21, gold, ink, 12)
		.hoverArea({ onClick: start }));
	stage.add(() => notice('top-center', 0, 15));
	if (title) {
		stage.add(() => label('Move controls', 'Move  ← → / A D     Jump  ↑ / Space', 'bottom-left', 16, -46, 13));
		stage.add(() => label('Touch controls', 'Touch  Stick + A     Sound  M', 'bottom-left', 16, -14, 13));
	}
}

export function addCourseHud(stage: Stage, name: string) {
	stage.add(() => label('Course', name, 'top-center', 0, 14, 15));
	stage.add(() => createRect({
		name: 'Counters', width: 166, height: 40, radius: 4, fillColor: ink,
		screenAnchor: 'top-left', screenPosition: [15, 14], zDistance: 2,
	}));
	for (const [icon, x] of [['zuchon', 20], ['coin', 82]] as const) {
		stage.add(() => createRect({
			name: icon + ' icon', image: art(icon + '-icon.png'), fillColor: null, width: 27, height: 36,
			screenAnchor: 'top-left', screenPosition: [x, 15],
		}));
	}
	stage.add(() => {
		const lives = label('Lives', String(getGlobal('lives')), 'top-left', 48, 17, 17, null);
		return lives.onUpdate(globalChange<number>('lives', value => lives.updateText(String(value))));
	});
	stage.add(() => {
		const coins = label('Coins', `${getGlobal('coins')}/${getGlobal('coinTotal')}`, 'top-left', 106, 17, 17, null, gold);
		return coins.onUpdate(globalChanges<number>(['coins', 'coinTotal'], ([count, total]) =>
			coins.updateText(`${count}/${total}`)));
	});
	stage.add(() => notice('top-center', 0, 62));
}
