import { loadTiledLevel, preloadTiledLevel } from '@zylem/game-lib/core';
export { coinTotal } from 'virtual:zuchons-watch-coin-total';

export const art = (file: string) => import.meta.env.BASE_URL + 'beacon-run/' + file;
type CourseName = 'harbor-approach' | 'copper-coast';
export const prefetchCourse = (name: CourseName) => preloadTiledLevel(art(name + '.tmj'));
export const loadCourse = (name: CourseName) => loadTiledLevel(art(name + '.tmj'));
