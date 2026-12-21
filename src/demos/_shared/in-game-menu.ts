import type { Game } from '@zylem/game-lib/core';
import { debugState } from '@zylem/game-lib/debug';
import { breezeFonts, foundryFonts, orbitFonts } from '@zylem/game-lib/fonts';
import styles from './in-game-menu.css?inline';

const fonts = { breeze: breezeFonts, foundry: foundryFonts, orbit: orbitFonts };
export type MenuTheme = keyof typeof fonts;

const sprites = import.meta.glob<string>(
	'../../assets/hud/*/{window-*,button-*,checkbox-*,radio-*,icon-pointer,icon-pause,emblem}.png',
	{ eager: true, query: '?url', import: 'default' },
);

interface MenuOptions {
	theme: MenuTheme;
	title: string;
	restart: () => void;
	restartLabel?: string;
	/** Supply a game-specific options page. The menu provides Cancel and OK. */
	fields: string;
	prepare: (form: HTMLFormElement) => void;
	apply: (form: HTMLFormElement) => void;
}

export function createInGameMenu<T extends Record<string, string | number | boolean>>(
	game: Game<T>, options: MenuOptions,
) {
	const { theme, title, restart, fields, prepare, apply } = options;
	const host = document.createElement('div');
	host.dataset.gameUi = theme;
	const root = host.attachShadow({ mode: 'open' });
	const family = fonts[theme];
	host.style.setProperty('--body', JSON.stringify(family.text.family));
	host.style.setProperty('--title', JSON.stringify(family.displayColor.family));
	const folder = theme === 'breeze' ? 'desktop' : theme;
	for (const [path, url] of Object.entries(sprites)) {
		if (!path.includes('/' + folder + '/')) continue;
		const name = path.slice(path.lastIndexOf('/') + 1, -4);
		host.style.setProperty('--' + name, 'url("' + url + '")');
	}

	root.innerHTML = `
		<style>${styles}</style>
		<div role="dialog" aria-modal="true" hidden>
			<section>
				<div class="emblem"></div>
				<h2>Game Menu</h2>
				<button class="primary" id="resume">Resume</button>
				<button id="options">Options</button>
				<button id="restart"></button>
			</section>
			<form hidden>
				<h2>Options</h2>
				${fields}
				<div class="actions">
					<button type="button" id="cancel">Cancel</button>
					<button type="submit" class="primary">OK</button>
				</div>
			</form>
		</div>`;

	const dialog = root.querySelector<HTMLElement>('[role=dialog]')!;
	dialog.setAttribute('aria-label', title + ' menu');
	const menu = root.querySelector('section')!;
	const form = root.querySelector('form')!;
	const resume = root.querySelector<HTMLButtonElement>('#resume')!;
	const settings = root.querySelector<HTMLButtonElement>('#options')!;
	const reset = root.querySelector<HTMLButtonElement>('#restart')!;
	reset.textContent = options.restartLabel ?? 'Restart';
	let container: HTMLElement | undefined;
	let pausedHere = false;
	let pressedInDialog = false;

	// A canvas hover area opens on pointerdown. The same tap can then deliver its
	// click to a newly visible action underneath the finger. Keyboard clicks have detail 0.
	dialog.addEventListener('pointerdown', () => { pressedInDialog = true; }, true);
	dialog.addEventListener('click', event => {
		if (event.detail === 0 || pressedInDialog) return;
		event.preventDefault();
		event.stopPropagation();
	}, true);

	function back() {
		form.hidden = true;
		menu.hidden = false;
		settings.focus();
	}

	function close() {
		if (dialog.hidden) return;
		dialog.hidden = true;
		if (pausedHere) void game.resume();
		container?.focus({ preventScroll: true });
	}

	function open() {
		if (!host.isConnected || !dialog.hidden || game.isTransitioning()) return;
		pressedInDialog = false;
		menu.hidden = false;
		form.hidden = true;
		dialog.hidden = false;
		pausedHere = !debugState.paused;
		if (pausedHere) void game.pause();
		resume.focus({ preventScroll: true });
	}

	function navigate(event: KeyboardEvent) {
		if (!host.isConnected) return;
		if (dialog.hidden) {
			if (event.key !== 'Escape' || event.repeat) return;
			// Leave editor shortcuts, lobby text fields and other games alone.
			if (event.target !== document.body && (!container || !event.composedPath().includes(container))) return;
			event.stopPropagation();
			event.preventDefault();
			open();
			return;
		}
		if (!event.composedPath().includes(host) && event.key !== 'Escape') return;
		event.stopPropagation();
		if (event.key === 'Escape') {
			event.preventDefault();
			if (!event.repeat) form.hidden ? close() : back();
			return;
		}
		if (event.key !== 'Tab' && (menu.hidden || !['ArrowDown', 'ArrowUp'].includes(event.key))) return;
		event.preventDefault();
		const page = form.hidden ? menu : form;
		const controls = Array.from(page.querySelectorAll<HTMLElement>('button, input:not([type=radio]), input:checked[type=radio]'));
		const index = controls.findIndex(item => item === root.activeElement);
		const step = event.shiftKey || event.key === 'ArrowUp' ? -1 : 1;
		controls[(index + step + controls.length) % controls.length]?.focus();
	}

	resume.onclick = close;
	reset.onclick = () => { close(); restart(); };
	root.querySelector<HTMLButtonElement>('#cancel')!.onclick = back;
	settings.onclick = () => {
		prepare(form);
		menu.hidden = true;
		form.hidden = false;
		form.querySelector('input')?.focus();
	};
	form.onsubmit = event => {
		event.preventDefault();
		apply(form);
		back();
	};

	// Native controls remain interactive on the game's overlay while the simulation is paused.
	game.onSetup(({ me }) => {
		const display = me.gameCanvas;
		if (!display) return;
		container = display.container;
		display.getOverlayContainer().append(host);
		void Promise.allSettled([family.text.load(), family.displayColor.load()]);
		window.addEventListener('keydown', navigate, true);
	});
	game.onDestroy(() => {
		window.removeEventListener('keydown', navigate, true);
		if (pausedHere && !dialog.hidden) void game.resume();
		host.remove();
	});

	return { open, root, form };
}
