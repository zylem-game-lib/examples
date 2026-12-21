import type { Stage } from './level';
import { createRect, type ScreenAnchor } from '@zylem/game-lib/entity';
import { getGlobal, globalChange } from '@zylem/game-lib/globals';
import { art } from './art';
import { getCharacter } from './characters';
import { courses } from './courses';
import { addButton, cream, gold, icon, ink, label, panel } from './skin';

export function notice(anchor: ScreenAnchor, x: number, y: number) {
	const text = label('Notice', '', anchor, x, y, 16, ink, gold, 5);
	return text.onSetup(() => { if (text.group) text.group.visible = false; }).onUpdate(globalChange<string>('notice', message => {
		text.updateText(message);
		if (text.group) text.group.visible = Boolean(message);
	}));
}

export function addSoundButton(stage: Stage, toggle: () => void, inCourse: boolean) {
	// The examples browser keeps its landscape menu in the top-right corner.
	const touch = window.matchMedia('(pointer: coarse)').matches;
	addButton(stage, {
		name: 'Sound', text: () => getGlobal('muted') ? 'Sound off' : 'Sound on',
		...(touch
			? { anchor: 'top-left' as const, x: inCourse ? 96 : 10, y: inCourse ? 56 : 10, height: inCourse ? 32 : 36 }
			: { anchor: 'top-right' as const, x: -10, y: 10 }),
		width: 90, color: 'blue', click: toggle,
	});
}

function formatTime(hundredths: number) {
	const pair = (n: number) => String(n).padStart(2, '0');
	return `${pair(Math.floor(hundredths / 6000))}:${pair(Math.floor(hundredths / 100) % 60)}.${pair(hundredths % 100)}`;
}

export function addResultMenu(stage: Stage, heading: 'You Win' | 'Game Over', start: () => void, times: number[]) {
	const won = heading === 'You Win';
	stage.add(() => panel('Results', 'captain', 'center', 0, 0, 328, 312));
	stage.add(() => icon('Result emblem', won ? 'trophy' : 'paw', 'center', 0, -122, 32));
	stage.add(() => label('Heading', heading, 'center', 0, -76, 48, null, gold));
	const description = won ? 'You cleared Harbor Approach!' : 'You ran out of lives.';
	stage.add(() => label('Description', description, 'center', 0, -32));
	stage.add(() => label('Final coins', `${getGlobal('coins')} / ${getGlobal('coinTotal')} coins`, 'center', 0, -6, 18, null, gold));
	stage.add(() => label('Total time', 'Total  ' + formatTime(times.reduce((a, b) => a + b, 0)), 'center', 0, 20, 18));
	if (won) {
		stage.add(() => panel('Course times', 'pearl', 'center', 0, 62, 248, 36));
		courses.forEach(({ name }, i) => {
			stage.add(() => label('Course ' + (i + 1), name, 'center', -47, 62));
			stage.add(() => label('Split ' + (i + 1), formatTime(times[i]!), 'center', 65, 62, 16, null, gold));
		});
	}
	const action = won ? 'Back to title' : 'Play again';
	addButton(stage, { name: action, text: action, anchor: 'center', x: 0, y: 113, width: 192, size: 20, height: 40, color: 'gold', click: start });
	stage.add(() => notice('top-center', 0, 15));
}

export function addCourseHud(stage: Stage, name: string, time: () => number, boxAction: () => string) {
	stage.add(() => panel('Course panel', 'captain', 'top-center', 0, 10, 196, 38));
	stage.add(() => label('Course', name, 'top-center', 0, 17));
	addCounters(stage);
	stage.add(() => panel('Timer panel', 'pearl', 'top-left', 10, 56, 82, 32));
	stage.add(() => {
		const clock = label('Time', formatTime(0), 'top-left', 24, 59, 18, null, gold);
		let displayed = 0;
		return clock.onUpdate(() => {
			const next = time();
			if (next === displayed) return;
			displayed = next;
			clock.updateText(formatTime(next));
		});
	});
	stage.add(() => notice('top-center', 0, 62));
	stage.add(() => {
		const prompt = label('Box action', '', 'top-center', 0, 56, 16, gold, ink, 4);
		return prompt.onUpdate(() => {
			const action = getGlobal('notice') ? '' : boxAction();
			if (action !== prompt.options.text) prompt.updateText(action);
			if (prompt.group) prompt.group.visible = Boolean(action);
		});
	});
}

function addCounters(stage: Stage) {
	const y = 10;
	const character = () => getCharacter(getGlobal<string>('character'));
	const lives = () => String(getGlobal('lives'));
	const coins = () => `${getGlobal('coins')}/${getGlobal('coinTotal')}`;

	stage.add(() => panel('Counters', 'pearl', 'top-left', 10, y, 150, 42));
	stage.add(() => {
		const face = createRect({
			name: 'zuchon icon', image: art(character().icon),
			width: 28, height: 28, fillColor: null, pixelArt: true,
			screenAnchor: 'top-left', screenPosition: [18, y + 7],
		});
		return face.onUpdate(globalChange<string>('character', () => face.updateRect({ image: art(character().icon) })));
	});
	stage.add(() => icon('Heart', 'heart', 'top-left', 46, y + 10));
	stage.add(() => createRect({
		name: 'coin icon', image: art('coin-icon.png'), fillColor: null, pixelArt: true,
		width: 21, height: 28, screenAnchor: 'top-left', screenPosition: [88, y + 7],
	}));
	for (const [name, x, value, color] of [['Lives', 69, lives, cream], ['Coins', 110, coins, gold]] as const) {
		stage.add(() => {
			const text = label(name, value(), 'top-left', x, y + 8, 18, null, color);
			return text.onUpdate(() => {
				if (text.options.text !== value()) text.updateText(value());
			});
		});
	}
}
