import { buildCatalog } from '@ci/shared';
import { createWorld, type World } from '../src/index';
import { contentFolder } from './content';

const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
export const FPV_CALL = REAL.incidents.find((i) => i.id === 'real-drone-shoplifters')!;

/** The drone call, from its files. */
export const fpvCall = (seed: number): World =>
  createWorld(REAL.levels[FPV_CALL.level]!, FPV_CALL, { seed, driverMode: 'asHappened' });
