import { createGame, createStage } from '@zylem/game-lib/core';
import { setGlobal } from '@zylem/game-lib/globals';
import { registerCoastActors } from './actors';
import { art, characterImageUrls, preloadImages } from './art';
import { createCharacterSelectStage } from './character-select';
import { defaultCharacterId } from './characters';
import { addMenu, addSoundButton } from './interface';
import { coastalTrail, setUpCourse } from './level';
import { gameTitle, heroName } from './names';
import { coinTotal } from './resources';
import { createSound } from './sound';

const startingLives = 3;

export default function createDemo() {
	const cover = art('coast-cover.png');
	const sea = art('sea.png');
	const harbor = coastalTrail('harbor-approach');
	const coast = coastalTrail('copper-coast');

	const title = createStage({ backgroundImage: cover });
	const characterSelect = createCharacterSelectStage(cover, () => void startCourse());
	const harborApproach = createStage({ backgroundImage: sea, defaultLighting: false }, harbor.camera);
	const copperCoast = createStage({ backgroundImage: sea, defaultLighting: false }, coast.camera);
	const youWin = createStage({ backgroundImage: cover });
	const gameOver = createStage({ backgroundImage: cover });
	const game = createGame({
		id: 'zuchons-watch', aspectRatio: 'SixteenByNine', resolution: { width: 768, height: 432 },
		mobile: { aspectRatio: 'FourByThree', resolution: { width: 576, height: 432 } },
		globals: {
			lives: startingLives, coins: 0, coinTotal, level: 0,
			character: defaultCharacterId, muted: false, notice: '',
		},
	}, title, characterSelect, harborApproach, copperCoast, youWin, gameOver);
	game.setInputConfiguration({
		p1: {
			includeDefaults: false,
			key: {
				ArrowLeft: ['axes.Left'], a: ['axes.Left'], A: ['axes.Left'],
				ArrowRight: ['axes.Right'], d: ['axes.Right'], D: ['axes.Right'],
				' ': ['buttons.A'], ArrowUp: ['buttons.A', 'axes.Up'], w: ['buttons.A', 'axes.Up'], W: ['buttons.A', 'axes.Up'],
				ArrowDown: ['axes.Down'], s: ['axes.Down'], S: ['axes.Down'],
				Shift: ['buttons.B'],
				Enter: ['buttons.Start'], m: ['buttons.Select'], M: ['buttons.Select'],
			},
		},
	});

	const sound = createSound();
	game.onGlobalChange('muted', sound.setMuted);
	const unregister = registerCoastActors();
	function changeStage(next: typeof title, prepare?: (signal: AbortSignal) => Promise<unknown>) {
		const isCourse = (stage: typeof title | null) => stage === harborApproach || stage === copperCoast;
		return game.goToStage(next, { transition: {
			duration: 1.2,
			cover: {
				close: isCourse(game.getCurrentStage()) ? 'iris' : 'dissolve',
				open: isCourse(next) ? 'iris' : 'dissolve',
				color: '#000000', focus: heroName, animation: 'idle', prepare,
			},
		} });
	}

	async function openCharacterSelect() {
		const current = game.getCurrentStage();
		if (game.isTransitioning() || (current !== title && current !== youWin && current !== gameOver)) return;
		setGlobal('notice', '');
		try {
			await changeStage(characterSelect, () => preloadImages(characterImageUrls()));
		} catch (error) {
			if (game.getCurrentStage() !== current) return;
			console.error('Could not load Character Select', error);
			setGlobal('notice', 'Could not load Character Select. Try again.');
		}
	}

	async function startCourse() {
		const current = game.getCurrentStage();
		if (game.isTransitioning() || current !== characterSelect) return;
		setGlobal('notice', '');
		try {
			await changeStage(harborApproach, async signal => {
				await prepareHarbor();
				if (signal.aborted) return;
				setGlobal('coins', 0);
				setGlobal('lives', startingLives);
				sound.play('start');
			});
		} catch (error) {
			if (game.getCurrentStage() !== current) return;
			console.error('Could not load Harbor Approach', error);
			setGlobal('notice', 'Could not load Harbor Approach. Try again.');
		}
	}

	addMenu(title, gameTitle, openCharacterSelect);
	addMenu(youWin, 'You Win', openCharacterSelect);
	addMenu(gameOver, 'Game Over', openCharacterSelect);
	for (const stage of [title, characterSelect, harborApproach, copperCoast, youWin, gameOver]) addSoundButton(stage, sound.toggle);
	const prepareCoast = setUpCourse(copperCoast, {
		trail: coast, number: 2, name: 'Copper Coast', sound,
		prepareNext: () => preloadImages([cover]),
		leave: (cleared, prepare) => changeStage(cleared ? youWin : gameOver, prepare),
	});
	const prepareHarbor = setUpCourse(harborApproach, {
		trail: harbor, number: 1, name: 'Harbor Approach', sound,
		prefetchNext: coast.prefetch, prepareNext: prepareCoast,
		leave: (cleared, prepare) => changeStage(cleared ? copperCoast : gameOver, prepare),
	});
	for (const menu of [title, characterSelect, youWin, gameOver]) menu.onSetup(() => {
		sound.course(false);
		setGlobal('notice', '');
		// New game can join or retry the first course's preload, including on replay.
		void harbor.prefetch().catch(() => {});
	});
	youWin.onSetup(() => sound.play('victory'));
	gameOver.onSetup(() => sound.play('game-over'));

	game.onUpdate(({ inputs }) => {
		if (inputs.p1.buttons.Select.pressed) sound.toggle();
		if (inputs.p1.buttons.Start.pressed) {
			if (game.getCurrentStage() === characterSelect) void startCourse();
			else void openCharacterSelect();
		}
	});
	game.onDestroy(() => {
		unregister();
		sound.dispose();
	});
	return game;
}
