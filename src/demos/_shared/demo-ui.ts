import type { Game } from '@zylem/game-lib/core';
import { getZylemEditorElement } from '../../editor-host';
import type { ExampleConfig } from '../../examples-config';
import { createInGameMenu, type MenuTheme } from './in-game-menu';

const breezeDemos = new Set(['pong', 'robotron', 'space-invaders', 'breakout', 'asteroids']);

function themeFor(id: string): MenuTheme {
	if (id === 'fps') return 'foundry';
	if (breezeDemos.has(id)) return 'breeze';
	return 'orbit';
}

const hints: Record<string, string> = {
	'3d-asteroids': 'Arrows fly   Space fires',
	'3d-space-invaders': '← → move   Space fires',
	asteroids: 'Arrows fly   Z fires',
	'space-invaders': 'Arrows move   Z fires',
	robotron: 'WASD move   Arrows fire',
	breakout: '← → move paddle',
	'basic-ball': 'Arrows move the ball',
	'readme-example': 'Move the ball with the stick',
	input: 'Arrows and IJKL   Mouse drag',
	'line-demo': 'Point at the curve',
	'virtual-touch-ball': 'A palette   B shader',
	'jumper-2d': 'Arrows move   Z jump   X dash',
	'radio-dialog': 'Enter advances   ← → choose',
	'screen-wrap': '← → turn   ↑ thrust   ↓ brake',
	'third-person-test': 'Arrows move   Space jumps',
	'multiplayer-lobby': 'WASD move   Z jumps',
	fps: 'WASD move   Space jumps',
	'ambient-occlusion': 'Z next   X back',
	'destructible-behavior': 'Z resets the round',
	'optimized-destructible-ship': 'Space breaks   R repairs',
};

export function attachDemoUi(game: Game<any>, example: ExampleConfig, restart: () => void) {
	// Both games provide their own in-world menu triggers and settings.
	if (example.id === 'zuchons-watch' || example.id === 'pong') return;

	// The desktop inspector covers the dialog choices. Restore it on exit.
	if (example.id === 'radio-dialog') {
		const editor = getZylemEditorElement();
		let restore = false;
		game.onSetup(() => {
			if (editor?.isPanelOpen()) {
				restore = true;
				editor.closePanel();
			}
		});
		game.onDestroy(() => {
			if (restore) editor?.openPanel();
		});
	}

	const { root, open } = createInGameMenu(game, {
		theme: themeFor(example.id),
		title: example.name,
		restart,
		fields: `
			<div class="toggles">
				<label><input type="checkbox" name="hints" checked>Hints</label>
				<label><input type="checkbox" name="fps">FPS</label>
			</div>
			<fieldset>
				<legend>HUD size</legend>
				<label><input type="radio" name="size" value="0.875">S</label>
				<label><input type="radio" name="size" value="1" checked>M</label>
				<label><input type="radio" name="size" value="1.25">L</label>
			</fieldset>`,
		prepare(form) { form.reset(); },
		apply(form) {
			const data = new FormData(form);
			hint.hidden = !data.has('hints');
			fps.hidden = !data.has('fps');
			bar.style.setProperty('--scale', String(data.get('size')));
			for (const input of form.querySelectorAll('input')) input.defaultChecked = input.checked;
		},
	});

	const bar = document.createElement('aside');
	if (['breakout', '3d-space-invaders', 'space-invaders'].includes(example.id)) {
		bar.className = 'corner';
	}
	if (example.id === 'virtual-touch-ball') bar.className = 'touch';
	if (example.id === 'radio-dialog') bar.className = 'above-dialog';
	bar.innerHTML = `
		<button class="primary" aria-label="Menu" aria-keyshortcuts="Escape">Menu</button>
		<span></span><output hidden></output>`;
	const hint = bar.querySelector('span')!;
	const fps = bar.querySelector('output')!;
	hint.textContent = hints[example.id] ?? example.name;
	bar.querySelector('button')!.onclick = open;
	root.append(bar);

	let elapsed = 0;
	let frames = 0;
	game.onUpdate(({ delta }) => {
		if (fps.hidden) return;
		frames++;
		elapsed += delta;
		if (elapsed >= 0.5) {
			fps.value = Math.round(frames / elapsed) + ' FPS';
			frames = 0;
			elapsed = 0;
		}
	});
}
