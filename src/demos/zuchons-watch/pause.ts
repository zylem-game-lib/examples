import type { Game } from '@zylem/game-lib/core';
import { getGlobal } from '@zylem/game-lib/globals';
import type { Stage } from './level';
import { addButton, ui } from './skin';

interface PauseActions {
	toggleSound: () => void;
	quit: () => void;
	enabled?: () => boolean;
}

// DOM controls remain interactive while the engine's simulation and rendering are paused.
export function addPauseMenu<T extends Record<string, string | number | boolean>>(
	game: Game<T>, stages: Stage[], { toggleSound, quit, enabled = () => true }: PauseActions,
) {
	let overlay: HTMLElement | undefined;
	let menu: HTMLDivElement | undefined;
	let previous: HTMLElement | undefined;
	game.onSetup(({ me }) => { overlay = me.gameCanvas?.getOverlayContainer(); });

	function close() {
		if (!menu) return;
		window.removeEventListener('keydown', navigate, true);
		menu.remove();
		menu = undefined;
		void game.resume();
		previous?.focus({ preventScroll: true });
	}

	function navigate(event: KeyboardEvent) {
		if (!menu) return;
		event.stopPropagation();
		const buttons = Array.from(menu.querySelectorAll('button'));
		const current = buttons.findIndex(button => button.matches(':focus'));
		if (event.key === 'Escape') {
			event.preventDefault();
			if (event.repeat) return;
			if (menu.dataset.page === 'pause') close();
			else show('pause');
		} else if (['ArrowDown', 'ArrowUp', 'Tab'].includes(event.key)) {
			event.preventDefault();
			const step = event.key === 'ArrowUp' || event.shiftKey ? -1 : 1;
			buttons[(current + step + buttons.length) % buttons.length]?.focus();
		} else if (event.key === 'Enter' || event.key === ' ') {
			event.preventDefault();
			if (!event.repeat) buttons[current]?.click();
		}
	}

	function show(page: 'pause' | 'settings' | 'quit') {
		if (!menu) return;
		menu.dataset.page = page;
		const panel = menu.querySelector('section')!;
		const heading = document.createElement('h2');
		heading.textContent = page === 'pause' ? 'PAUSED' : page === 'settings' ? 'Settings' : 'Quit run?';
		panel.replaceChildren(heading);
		function action(text: string, color: string, click: () => void) {
			const button = document.createElement('button');
			button.type = 'button';
			button.textContent = text;
			button.className = color;
			button.onclick = click;
			button.onpointerenter = () => button.focus({ preventScroll: true });
			panel.append(button);
			return button;
		}
		if (page === 'pause') {
			action('Resume', 'gold', close);
			action('Settings', 'blue', () => show('settings'));
			action('Quit', 'red', () => show('quit'));
		} else if (page === 'settings') {
			const caption = () => getGlobal('muted') ? 'Sound off' : 'Sound on';
			const sound = action(caption(), 'gold', () => {
				toggleSound();
				sound.textContent = caption();
			});
			action('Back', 'blue', () => show('pause'));
		} else {
			action('Keep playing', 'gold', close);
			action('Quit to title', 'red', () => { close(); quit(); });
		}
		panel.querySelector('button')?.focus({ preventScroll: true });
	}

	function open() {
		if (!overlay || menu || game.isTransitioning() || !enabled()) return;
		previous = document.activeElement instanceof HTMLElement ? document.activeElement : undefined;
		menu = document.createElement('div');
		menu.className = 'zq-pause';
		menu.setAttribute('role', 'dialog');
		menu.setAttribute('aria-label', 'Pause menu');
		menu.setAttribute('aria-modal', 'true');
		const style = document.createElement('style');
		style.textContent = `
			.zq-pause {
				position: absolute; inset: 0; z-index: 100; container-type: size; pointer-events: auto;
				display: grid; align-items: center; justify-items: end; background: #06123933;
			}
			.zq-pause section {
				font-size: min(0.405cqh, 0.295cqw); margin-right: 12em; padding: 6em 16em;
				width: 162em; height: 182em; box-sizing: border-box; image-rendering: pixelated;
				border: 13em solid transparent; border-image: url("${ui('window-captain')}") 13 fill;
				display: flex; flex-direction: column; align-items: center; gap: 7em;
			}
			.zq-pause h2 {
				font: 32em/1.2 "Zuchon Rally Gold", monospace; color: #ffbf11;
				white-space: nowrap; margin: 0 0 .12em;
			}
			.zq-pause button {
				position: relative; width: 7em; height: 1.8em; padding: 0; margin-left: .5em;
				font: 16em/1 "Zuchon Harbor Pearl", monospace; color: #fff8df;
				background: transparent; border: solid transparent; border-width: .75em 1.0625em .6875em;
				border-image-slice: 12 17 11 17 fill; outline: 0; cursor: pointer;
				white-space: nowrap; display: grid; place-content: center; image-rendering: pixelated;
			}
			.zq-pause button.gold { font-family: "Zuchon Harbor", monospace; color: #101839; }
			.zq-pause button:focus::before {
				content: ""; position: absolute; width: 1.375em; height: 1.375em; top: -.55em; left: -2.4em;
				background: url("${ui('icon-pointer')}") center / contain no-repeat;
			}
			${['gold', 'blue', 'red'].map(color => `
				.zq-pause button.${color} { border-image-source: url("${ui('button-' + color + '-normal')}"); }
				.zq-pause button.${color}:focus { border-image-source: url("${ui('button-' + color + '-focused')}"); }
				.zq-pause button.${color}:active { border-image-source: url("${ui('button-' + color + '-pressed')}"); }
			`).join('')}
		`;
		menu.append(style, document.createElement('section'));
		overlay.append(menu);
		window.addEventListener('keydown', navigate, true);
		void game.pause();
		show('pause');
	}

	for (const stage of stages) {
		addButton(stage, {
			name: 'Pause', text: 'Pause', anchor: 'top-right', x: -112, y: 10, width: 72,
			color: 'gold', click: open, visible: enabled,
		});
		stage.onDestroy(close);
	}
	game.onUpdate(({ inputs }) => {
		const current = game.getCurrentStage();
		if (current && stages.includes(current) && (inputs.p1.buttons.Y.pressed || inputs.p1.buttons.Start.pressed)) open();
	});
	game.onDestroy(close);
}
