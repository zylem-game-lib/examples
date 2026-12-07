import { Howl } from '@zylem/game-lib/audio';
import { getGlobal, setGlobal } from '@zylem/game-lib/globals';
import { art } from './art';

// Offset and duration in milliseconds within effects.wav.
const cues = {
	start: [0, 270], jump: [340, 160], coin: [580, 235], hurt: [900, 260],
	checkpoint: [1240, 520], victory: [1840, 1020], 'game-over': [2960, 830],
} satisfies Record<string, [number, number]>;

export function createSound() {
	const effects = new Howl({ src: [art('effects.wav')], format: ['wav'], sprite: cues, volume: 0.58 });
	let music: Howl | undefined;
	let musicId: number | undefined;
	let onCourse = false;

	function sync() {
		if (!onCourse || getGlobal('muted') || document.hidden) {
			if (musicId !== undefined && music?.playing(musicId)) music.pause(musicId);
			return;
		}
		music ??= new Howl({ src: [art('copper-coast.flac')], format: ['flac'], loop: true, volume: 0.28, onload: sync });
		if (music.state() === 'loaded' && !music.playing(musicId)) musicId = music.play(musicId);
	}
	document.addEventListener('visibilitychange', sync);
	return {
		play(cue: keyof typeof cues) {
			if (!getGlobal('muted') && (effects.state() === 'loaded' || cue === 'start')) effects.play(cue);
		},
		course(active: boolean) {
			onCourse = active;
			if (!active && musicId !== undefined) {
				music?.stop(musicId);
				musicId = undefined;
			}
			sync();
		},
		toggle() {
			setGlobal('muted', !getGlobal('muted'));
		},
		setMuted(muted: boolean) {
			effects.mute(muted);
			if (muted) effects.stop();
			sync();
		},
		dispose() {
			onCourse = false;
			document.removeEventListener('visibilitychange', sync);
			music?.unload();
			effects.unload();
		},
	};
}
