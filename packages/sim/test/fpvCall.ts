import { buildCatalog } from '@ci/shared';
import { createWorld, type World } from '../src/index';
import { contentFolder } from './content';

const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
export const FPV_CALL = REAL.incidents.find((i) => i.id === 'real-drone-shoplifters')!;

/** The drone call, from its files. */
export const fpvCall = (seed: number): World =>
  createWorld(REAL.levels[FPV_CALL.level]!, FPV_CALL, { seed, driverMode: 'asHappened' });

/** The drone call's talk starts when the flying is done (the flight has its own tests). */
export const landed = (w: World) => {
  w.fpv!.phase = 'done';
  w.mission.flags.push('fpvDone');
  for (const d of [w.driver, w.extras[0]!])
    Object.assign(d, { state: 'hands_up', intent: 'comply', compliance: 100 });
};
