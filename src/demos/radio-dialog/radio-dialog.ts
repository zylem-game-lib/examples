import { createGame, createStage } from '@zylem/game-lib/core';
import { createDialog, type Dialog, type DialogDefinition, type DialogElement, type DialogSurface } from '@zylem/game-lib/cinematics';
import { orbitFonts } from '@zylem/game-lib/fonts';
import relay from './relay.png';
import nova from './nova.png';
import panel from './panel.png';
import signal from './signal.png';

const pages = {
	call: {
		text: 'Kite, the relay just went dark.\nI still hear a voice on the line.',
		choices: [['Next', 'choice']],
	},
	choice: {
		text: 'Do I patch you through,\nor send a team to the tower?',
		choices: [['Patch me in', 'voice'], ['Send a team', 'rescue']],
	},
	voice: {
		text: 'Kite... that voice is yours.\nThe signal is from tomorrow.',
		choices: [['Replay', 'call']],
	},
	rescue: {
		text: 'The crew made it to the roof!\nThey found your missing drone.',
		choices: [['Replay', 'call']],
	},
} as const;
type Page = typeof pages[keyof typeof pages];

// The center cell repeats behind the text. The eight surrounding cells form
// the edges and corners, independent of the dimensions of the panel.
function tile(index: number): DialogSurface {
	return { art: { kind: 'tile', src: panel, tileWidth: 8, tileHeight: 8, index, scale: 2 } };
}

function transmission({ text, choices }: Page): DialogDefinition {
	const fontFamily = orbitFonts.text.family;
	const width = choices.length === 1 ? 94 : 128;
	return {
		x: 32, y: 186, width: 576, height: 140,
		transitionIn: { type: 'slideDown', duration: 0.22, easing: 'easeOut' },
		transitionOut: { type: 'slideDown', duration: 0.16, easing: 'easeIn' },
		frameSize: 16,
		background: tile(4),
		borders: { top: tile(1), left: tile(3), right: tile(5), bottom: tile(7) },
		corners: { topLeft: tile(0), topRight: tile(2), bottomLeft: tile(6), bottomRight: tile(8) },
		elements: [
			{
				id: 'portrait', kind: 'image', art: { kind: 'image', src: nova }, alt: 'Nova wearing a headset',
				x: 18, y: 18, width: 104, height: 104,
				transitionIn: { type: 'slideLeft', duration: 0.2, delay: 0.08, easing: 'easeOut' },
				transitionOut: { type: 'slideLeft', duration: 0.15 },
			},
			{
				id: 'signal', kind: 'icon', alt: 'Radio signal',
				art: { kind: 'sprite', src: signal, frameWidth: 12, frameHeight: 8, frames: 4, fps: 5 },
				x: 134, y: 21, width: 24, height: 16,
				transitionIn: { type: 'scale', duration: 0.2, delay: 0.12 },
				transitionOut: { type: 'scale', duration: 0.1 },
			},
			{
				id: 'speaker', kind: 'text', text: 'NOVA', color: '#ffda5a',
				fontFamily: orbitFonts.display.family, fontSize: 26,
				x: 166, y: 10, width: 160, height: 34,
				transitionIn: { type: 'fade', duration: 0.14, delay: 0.14 },
				transitionOut: { type: 'fade', duration: 0.1 },
			},
			{
				id: 'message', kind: 'text', text, fontFamily, fontSize: 23, charactersPerSecond: 46,
				x: 134, y: 38, width: 424, height: 58,
				transitionIn: { type: 'fade', duration: 0.12, delay: 0.25 },
				transitionOut: { type: 'fade', duration: 0.1 },
			},
			...choices.map(([label, action], index): DialogElement => ({
				id: action, kind: 'button', label, action, fontFamily, fontSize: 20,
				color: '#14143c', fill: '#ffcd4c',
				x: 562 - (choices.length - index) * (width + 8), y: 94, width, height: 26,
				transitionIn: { type: 'slideRight', duration: 0.18, delay: 0.4 + index * 0.08, easing: 'easeOut' },
				transitionOut: { type: 'fade', duration: 0.08 },
			})),
		],
	};
}

export default function createDemo() {
	const stage = createStage({ backgroundImage: relay, defaultLighting: false });
	const resolution = { width: 384, height: 216 };
	const game = createGame({
		id: 'radio-dialog', aspectRatio: 'SixteenByNine',
		resolution, mobile: { resolution },
	}, stage);

	let dialog: Dialog | undefined;
	const keys = new AbortController();

	game.onSetup(({ me }) => {
		const display = me.gameCanvas;
		if (!display) return;
		const container = display.getOverlayContainer();
		const viewport = display.canvas;
		viewport.style.imageRendering = 'pixelated';
		void Promise.allSettled([orbitFonts.text.load(), orbitFonts.display.load()]);

		const open = (page: Page) => {
			dialog = createDialog(transmission(page), {
				container, viewport,
				async onAction(action) {
					const current = dialog;
					if (!current || current.element.inert) return;
					display.container.focus({ preventScroll: true });
					await current.close();
					if (dialog === current) open(pages[action as keyof typeof pages]);
				},
			});
			dialog.element.className = 'transmission';
			const style = document.createElement('style');
			style.textContent = `
				.transmission { text-shadow: 0 2px #06092a; }
				.transmission button { box-shadow: inset 0 2px #fff0a0, inset 0 -3px #e88029, 0 3px #070c2a; }
				.transmission button:is(:hover,:focus) { outline: 2px solid #fff; filter: brightness(1.15); }
			`;
			dialog.element.append(style);
		};

		open(pages.call);
		display.container.addEventListener('keydown', event => {
			if (!dialog || dialog.element.inert || event.repeat || event.defaultPrevented) return;
			if (event.target !== display.container && !event.composedPath().includes(dialog.element)) return;
			const buttons = Array.from(dialog.element.querySelectorAll('button'));
			if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
				event.preventDefault();
				buttons[event.key === 'ArrowLeft' ? 0 : buttons.length - 1]?.focus();
			} else if (event.key === 'Enter' || event.key === ' ') {
				event.preventDefault();
				if (dialog.typing) dialog.reveal();
				else (buttons.find(button => button.matches(':focus')) ?? buttons[0])?.click();
			}
		}, { capture: true, signal: keys.signal });
	});

	game.onDestroy(() => {
		keys.abort();
		dialog?.dispose();
		dialog = undefined;
	});
	return game;
}
