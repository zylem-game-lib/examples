import { Howl } from '@zylem/game-lib/audio';
import { getGlobal, setGlobal } from '@zylem/game-lib/globals';
import { art } from './art';
import { getCharacter } from './characters';

// Offset and duration in milliseconds within effects.wav.
const cues = {
	start: [0, 270], jump: [340, 160], coin: [580, 235], hurt: [900, 260],
	checkpoint: [1240, 520], victory: [1840, 1020], 'game-over': [2960, 830],
} satisfies Record<string, [number, number]>;

export function createSound() {
	const effects = new Howl({ src: [art('effects.wav')], format: ['wav'], sprite: cues, volume: 0.58 });
	const howl = new Howl({ src: [art('howl.wav')], format: ['wav'], volume: 0.55 });
	let music: Howl | undefined;
	let musicId: number | undefined;
	let track: string | undefined;

	function sync() {
		if (!track || getGlobal('muted') || document.hidden) {
			if (musicId !== undefined && music?.playing(musicId)) music.pause(musicId);
			return;
		}
		music ??= new Howl({ src: [art(track)], format: ['flac'], loop: true, volume: 0.28, onload: sync });
		if (music.state() === 'loaded' && !music.playing(musicId)) musicId = music.play(musicId);
	}

	function course(active: boolean) {
		const next = active ? getCharacter(getGlobal<string>('character')).music : undefined;
		// Keep the same playback position through the gate between courses.
		if (track === next) return;
		music?.unload();
		music = undefined;
		musicId = undefined;
		track = next;
		sync();
	}

	document.addEventListener('visibilitychange', sync);
	return {
		play(cue: keyof typeof cues | 'howl') {
			if (getGlobal('muted')) return;
			if (cue === 'howl') howl.play();
			else if (effects.state() === 'loaded' || cue === 'start') effects.play(cue);
		},
		course,
		toggle() {
			setGlobal('muted', !getGlobal('muted'));
		},
		setMuted(muted: boolean) {
			effects.mute(muted);
			if (muted) howl.stop();
			if (muted) effects.stop();
			sync();
		},
		dispose() {
			document.removeEventListener('visibilitychange', sync);
			course(false);
			effects.unload();
			howl.unload();
		},
	};
}
