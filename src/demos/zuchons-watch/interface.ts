import type { Stage } from './level';
import { createRect, createText, type ScreenAnchor } from '@zylem/game-lib/entity';
import { getGlobal, globalChange, globalChanges } from '@zylem/game-lib/globals';
import { art } from './art';
import { getCharacter } from './characters';
import { courses } from './courses';

export const ink = '#0c0814';
export const cream = '#fff1ca';
export const gold = '#ffda87';

export function label(name: string, text: string, anchor: ScreenAnchor, x: number, y: number,
	size = 16, fill: string | null = ink, color = cream, padding = 6) {
	return createText({
		name, text, screenAnchor: anchor, screenPosition: [x, y], fontSize: size,
		fontFamily: 'Consolas, Menlo, monospace', fontColor: color, backgroundColor: fill, padding,
	});
}

export function notice(anchor: ScreenAnchor, x: number, y: number) {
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

function formatTime(hundredths: number) {
	const pair = (n: number) => String(n).padStart(2, '0');
	return `${pair(Math.floor(hundredths / 6000))}:${pair(Math.floor(hundredths / 100) % 60)}.${pair(hundredths % 100)}`;
}

export function addResultMenu(stage: Stage, heading: 'You Win' | 'Game Over', start: () => void, times: number[]) {
	stage.add(() => label('Heading', heading, 'center-left', 40, -73, 40, ink, gold, 10));
	const description = heading === 'You Win' ? 'You reached the lunar station!' : 'You ran out of lives.';
	stage.add(() => label('Description', description, 'center-left', 40, 5, 15));
	stage.add(() => {
		const result = label('Final coins', `${getGlobal('coins')} / ${getGlobal('coinTotal')} coins`, 'center-left', 40, 39, 16, ink, gold);
		return result.onUpdate(globalChanges<number>(['coins', 'coinTotal'], ([coins, total]) =>
			result.updateText(`${coins} / ${total} coins`)));
	});
	stage.add(() => label('Total time', 'Total  ' + formatTime(times.reduce((a, b) => a + b, 0)),
		'center-left', 40, 78, 19, ink, gold));
	if (heading === 'You Win') {
		stage.add(() => createRect({
			name: 'Course times', screenAnchor: 'center-right', screenPosition: [-15, 0],
			width: 220, height: 300, radius: 6, fillColor: ink, zDistance: 2,
		}));
		stage.add(() => label('Time goal', 'Lower time wins', 'center-right', -53, -128, 15, null, gold));
		courses.forEach(({ name }, i) => {
			const y = -98 + 25 * i;
			stage.add(() => label('Course ' + (i + 1), name, 'center-right', -94, y, 12, null));
			stage.add(() => label('Split ' + (i + 1), formatTime(times[i]!), 'center-right', -22, y, 12, null, gold));
		});
	}
	const action = heading === 'You Win' ? 'Back to title' : 'Play again';
	stage.add(() => label(action, action + '  ↵', 'center-left', 40, 134, 21, gold, ink, 12)
		.hoverArea({ onClick: start }));
	stage.add(() => notice('top-center', 0, 15));
}

export function addCourseHud(stage: Stage, name: string, time: () => number, boxAction: () => string) {
	stage.add(() => label('Course', name, 'top-center', 0, 14, 15));
	stage.add(() => {
		const clock = label('Time', formatTime(0), 'top-left', 15, 58, 16, ink, gold);
		let displayed = 0;
		return clock.onUpdate(() => {
			const next = time();
			if (next === displayed) return;
			displayed = next;
			clock.updateText(formatTime(next));
		});
	});
	stage.add(() => createRect({
		name: 'Counters', width: 166, height: 40, radius: 4, fillColor: ink,
		screenAnchor: 'top-left', screenPosition: [15, 14], zDistance: 2,
	}));
	stage.add(() => {
		const character = getCharacter(getGlobal<string>('character'));
		const icon = createRect({
			name: 'zuchon icon', image: art(character.icon), fillColor: null, width: 32, height: 32,
			screenAnchor: 'top-left', screenPosition: [18, 17],
		});
		return icon.onUpdate(globalChange<string>('character', id =>
			icon.updateRect({ image: art(getCharacter(id).icon) })));
	});
	stage.add(() => createRect({
		name: 'coin icon', image: art('coin-icon.png'), fillColor: null, width: 27, height: 36,
		screenAnchor: 'top-left', screenPosition: [82, 15],
	}));
	stage.add(() => {
		const lives = label('Lives', String(getGlobal('lives')), 'top-left', 52, 17, 17, null);
		return lives.onUpdate(globalChange<number>('lives', value => lives.updateText(String(value))));
	});
	stage.add(() => {
		const coins = label('Coins', `${getGlobal('coins')}/${getGlobal('coinTotal')}`, 'top-left', 106, 17, 17, null, gold);
		return coins.onUpdate(globalChanges<number>(['coins', 'coinTotal'], ([count, total]) =>
			coins.updateText(`${count}/${total}`)));
	});
	stage.add(() => notice('top-center', 0, 62));
	stage.add(() => {
		const prompt = label('Box action', '', 'top-center', 0, 62, 14, gold, ink);
		return prompt.onUpdate(() => {
			const action = getGlobal('notice') ? '' : boxAction();
			if (action !== prompt.options.text) prompt.updateText(action);
			if (prompt.group) prompt.group.visible = Boolean(action);
		});
	});
}
