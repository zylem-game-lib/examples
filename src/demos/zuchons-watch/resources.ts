import { loadTiledLevel, preloadTiledLevel } from '@zylem/game-lib/core';
import type { Course } from './courses';
export { coinTotal } from 'virtual:zuchons-watch-coin-total';

export const art = (file: string) => import.meta.env.BASE_URL + 'beacon-run/' + file;

export const prefetchCourse = (name: Course['id']) => preloadTiledLevel(art(name + '.tmj'));
export const loadCourse = (name: Course['id']) => loadTiledLevel(art(name + '.tmj'));
