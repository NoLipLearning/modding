import {
  createShift,
  emptyInput,
  shiftWorld,
  stepShift,
  type PlayerInput,
  type Shift,
  type Walker,
} from '../src/index';
import { CATALOG } from '../test/content';

/**
 * Eric, Dec 26: a rough free roam. No clock and you sign off whenever you like, anyone on the street can be
 * stopped and cuffed, more people out, one ignored call that visibly goes wrong. Today's shift stays as it is.
 */
export const hood = CATALOG.levels.neighborhood!;
export const roam = (seed: number, quiet = true): Shift => {
  const s = createShift(hood, { seed, incidents: CATALOG.incidents, freeRoam: true });
  if (quiet) s.nextCallAt = s.nextOnViewAt = s.nextSightAt = 1e9;
  return s;
};
export const step = (s: Shift, extra: Partial<PlayerInput> = {}): void => {
  const w = shiftWorld(s);
  stepShift(
    s,
    w.officers.map((_o, i) => ({ ...emptyInput(w, i), ...(i === 0 ? extra : {}) })),
  );
};
export const run = (s: Shift, seconds: number, extra: Partial<PlayerInput> = {}): void => {
  for (let i = 0; i < Math.round(seconds * 30); i++) step(s, extra);
};
/** On foot, a step in front of them, looking at them. */
export const faceTo = (s: Shift, w: Walker, d = 1.4): void => {
  const o = shiftWorld(s).officers[0]!;
  o.seated = false;
  o.pos.x = w.pos.x;
  o.pos.z = w.pos.z + d;
  o.yaw = 0;
};
export const tap = (s: Shift): void => {
  step(s, { interact: true });
  step(s);
};
/** Stopped, and caught if they ran for it. */
export const stop = (s: Shift, w: Walker): void => {
  faceTo(s, w);
  tap(s);
  if (w.stop?.phase === 'ran') {
    run(s, 1);
    faceTo(s, w);
    tap(s);
  }
};
export const cuff = (s: Shift, w: Walker): void => {
  faceTo(s, w);
  run(s, 1.8, { interact: true });
  step(s);
};
/** The taser, from a couple of steps away. */
export const tase = (s: Shift, w: Walker): boolean => {
  const pw = shiftWorld(s);
  const o = pw.officers[0]!;
  o.taser = 1;
  for (let i = 0; i < 40 && !w.down; i++) {
    faceTo(s, w, 2.4);
    step(s, { weapon: 2, aim: true, yaw: 0, pitch: -0.18, fire: i > 25 && i % 5 === 0 });
  }
  run(s, 2.5, { weapon: 0 });
  return !!w.down;
};
export const freeWalkers = (s: Shift) =>
  shiftWorld(s).walkers.filter((w) => !w.post && w.job === undefined && !w.down);
