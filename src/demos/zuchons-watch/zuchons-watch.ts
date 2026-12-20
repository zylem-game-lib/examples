import { createGame, createStage } from '@zylem/game-lib/core';
import { getGlobal, setGlobal } from '@zylem/game-lib/globals';
import { registerCoastActors } from './actors';
import { art, characterImageUrls, preloadImages, questCursor } from './art';
import { createCharacterSelectCamera, setupCharacterSelectStage } from './character-select';
import { defaultCharacterId, type CharacterId } from './characters';
import { addResultMenu, addSoundButton } from './interface';
import { courses } from './courses';
import { createTrail, setUpCourse } from './level';
import { heroName } from './names';
import { coinTotal } from './resources';
import { createSound } from './sound';
import { createTitleScreen } from './title-screen';

const startingLives = 3;

export default function createDemo() {
	const cover = art('coast-cover.png');
	const trails = courses.map(createTrail);
	const times = courses.map(() => 0);
	const titleScreen = createTitleScreen();

	// Workbench discovers stages from the createStage calls in this file.
	const title = createStage({ defaultLighting: false }, titleScreen.camera);
	const characterSelect = createStage(
		{ backgroundImage: cover, defaultLighting: false },
		createCharacterSelectCamera(),
	);
	const courseStages = [
		createStage(...trails[0]!.stageArgs), // Harbor Approach
		createStage(...trails[1]!.stageArgs), // Copper Coast
		createStage(...trails[2]!.stageArgs), // Captain's Cove
		createStage(...trails[3]!.stageArgs), // Lighthouse Pier
		createStage(...trails[4]!.stageArgs), // Swing Street
		createStage(...trails[5]!.stageArgs), // Jazz Row
		createStage(...trails[6]!.stageArgs), // Crown Gardens
		createStage(...trails[7]!.stageArgs), // Rose Terrace
		createStage(...trails[8]!.stageArgs), // Lunar Lookout
		createStage(...trails[9]!.stageArgs), // Station Deck
	];
	const youWin = createStage({ backgroundImage: cover });
	const gameOver = createStage({ backgroundImage: cover });

	const game = createGame({
		id: 'zuchons-watch',
		aspectRatio: 'SixteenByNine',
		resolution: { width: 768, height: 432 },
		mobile: { aspectRatio: 'FourByThree', resolution: { width: 576, height: 432 } },
		globals: {
			lives: startingLives,
			coins: 0,
			coinTotal,
			level: 0,
			character: defaultCharacterId,
			muted: false,
			notice: '',
		},
	}, title, characterSelect, ...courseStages, youWin, gameOver);

	game.setInputConfiguration({
		cursor: questCursor,
		p1: {
			includeDefaults: false,
			key: {
				ArrowLeft: ['axes.Left'], a: ['axes.Left'], A: ['axes.Left'],
				ArrowRight: ['axes.Right'], d: ['axes.Right'], D: ['axes.Right'],
				' ': ['buttons.A'], ArrowUp: ['buttons.A', 'axes.Up'], w: ['buttons.A', 'axes.Up'], W: ['buttons.A', 'axes.Up'],
				ArrowDown: ['axes.Down'], s: ['axes.Down'], S: ['axes.Down'],
				Shift: ['buttons.B'], x: ['buttons.X'], X: ['buttons.X'],
				Enter: ['buttons.Start'], m: ['buttons.Select'], M: ['buttons.Select'],
			},
		},
	});

	const sound = createSound();
	game.onGlobalChange('muted', sound.setMuted);
	const unregister = registerCoastActors();

	function changeStage(next: typeof title, prepare?: (signal: AbortSignal) => Promise<unknown>) {
		const isCourse = (stage: typeof title | null) => stage !== null && courseStages.includes(stage);
		const current = game.getCurrentStage();
		const duration = 1.2;
		const restore = current === title || current === characterSelect
			? sound.fadeMusic(duration / 2 * 1000)
			: undefined;
		return game.goToStage(next, { transition: {
			duration,
			cover: {
				close: isCourse(current) ? 'iris' : 'dissolve',
				open: isCourse(next) ? 'iris' : 'dissolve',
				color: '#000000', focus: heroName, animation: next === gameOver ? 'ghost' : 'idle', prepare,
			},
		} }).finally(restore);
	}

	async function advanceMenu() {
		const current = game.getCurrentStage();
		if (game.isTransitioning() || (current !== title && current !== youWin && current !== gameOver)) return;
		setGlobal('notice', '');
		try {
			if (current === youWin) await changeStage(title, titleScreen.preload);
			else await changeStage(characterSelect, () => preloadImages(characterImageUrls()));
		} catch (error) {
			if (game.getCurrentStage() !== current) return;
			const destination = current === youWin ? 'title screen' : 'Character Select';
			console.error('Could not load ' + destination, error);
			setGlobal('notice', `Could not load ${destination}. Try again.`);
		}
	}

	async function startCourse() {
		const current = game.getCurrentStage();
		if (game.isTransitioning() || current !== characterSelect) return;
		setGlobal('notice', '');
		try {
			await changeStage(courseStages[0]!, async signal => {
				await prepareCourses[0]!();
				if (signal.aborted) return;
				setGlobal('coins', 0);
				times.fill(0);
				setGlobal('lives', startingLives);
				sound.play('start');
			});
		} catch (error) {
			if (game.getCurrentStage() !== current) return;
			console.error('Could not load Harbor Approach', error);
			setGlobal('notice', 'Could not load Harbor Approach. Try again.');
		}
	}

	titleScreen.setup(title, advanceMenu);
	setupCharacterSelectStage(characterSelect, () => void startCourse());
	addResultMenu(youWin, 'You Win', advanceMenu, times);
	addResultMenu(gameOver, 'Game Over', advanceMenu, times);
	for (const stage of [characterSelect, ...courseStages, youWin, gameOver]) {
		addSoundButton(stage, sound.toggle);
	}

	const prepareCourses: Array<() => Promise<unknown>> = courseStages.map((stage, i) => {
		const next = courseStages[i + 1];
		return setUpCourse(stage, {
			trail: trails[i]!, number: i + 1, name: courses[i]!.name, sound, times,
			prefetchNext: trails[i + 1]?.prefetch,
			prepareNext: () => next ? prepareCourses[i + 1]!() : preloadImages([cover]),
			leave: async (cleared, prepare) => {
				const destination = cleared ? next ?? youWin : gameOver;
				const winner = destination === youWin ? getGlobal<CharacterId>('character') : undefined;
				await changeStage(destination, prepare);
				if (winner && game.getCurrentStage() === youWin) titleScreen.recordWin(winner);
			},
		});
	});

	for (const [menu, track] of [
		[title, 'beyond-the-lighthouse.flac'],
		[characterSelect, 'paws-on-deck.flac'],
		[youWin, undefined],
		[gameOver, undefined],
	] as const) {
		menu.onSetup(() => {
			sound.setMusic(track);
			setGlobal('notice', '');
			void trails[0]!.prefetch().catch(() => {});
		});
	}
	youWin.onSetup(() => sound.play('victory'));
	gameOver.onSetup(() => sound.play('game-over'));

	game.onUpdate(({ inputs }) => {
		if (inputs.p1.buttons.Select.pressed) sound.toggle();
		if (inputs.p1.buttons.Start.pressed) {
			if (game.getCurrentStage() === characterSelect) void startCourse();
			else void advanceMenu();
		}
	});
	game.onDestroy(() => {
		unregister();
		sound.dispose();
	});
	return game;
}
