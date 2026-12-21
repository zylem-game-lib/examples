import type { Game } from '@zylem/game-lib/core';
import { createInGameMenu } from '../_shared/in-game-menu';

const courts = { Navy: '#101122', Black: '#050505', Green: '#083c38' };

export function createDesktopMenu<T extends Record<string, string | number | boolean>>(
	game: Game<T>,
	apply: (color: string, hints: boolean) => void,
	restart: () => void,
) {
	let settings = { effects: true, hints: true, volume: 100, court: 'Navy' };
	const { open, form } = createInGameMenu(game, {
		theme: 'breeze',
		title: 'Pong',
		restart,
		restartLabel: 'New match',
		fields: `
			<div class="toggles">
				<label><input type="checkbox" name="effects">Effects</label>
				<label><input type="checkbox" name="hints">Key hints</label>
			</div>
			<label class="volume">
				<input aria-label="Volume" type="range" name="volume" min="0" max="100" step="5">
				<output></output>
			</label>
			<fieldset>
				<legend>Court color</legend>
				${Object.keys(courts).map(name =>
					`<label><input type="radio" name="court" value="${name}">${name}</label>`).join('')}
			</fieldset>`,
		prepare() {
			effects.checked = settings.effects;
			hints.checked = settings.hints;
			volume.value = String(settings.volume);
			for (const choice of choices) choice.checked = choice.value === settings.court;
			updateMeter();
		},
		apply() {
			const court = choices.find(choice => choice.checked)!.value as keyof typeof courts;
			settings = { effects: effects.checked, hints: hints.checked, volume: volume.valueAsNumber, court };
			apply(courts[court], settings.hints);
		},
	});
	const effects = form.querySelector<HTMLInputElement>('[name=effects]')!;
	const hints = form.querySelector<HTMLInputElement>('[name=hints]')!;
	const volume = form.querySelector<HTMLInputElement>('[name=volume]')!;
	const choices = Array.from(form.querySelectorAll<HTMLInputElement>('[name=court]'));

	function updateMeter() {
		const percent = volume.value + '%';
		form.querySelector('output')!.value = percent;
		volume.style.setProperty('--level', percent);
	}
	volume.oninput = updateMeter;
	return { open, get volume() { return settings.effects ? settings.volume / 100 : 0; } };
}
