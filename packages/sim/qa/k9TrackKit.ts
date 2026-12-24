import { createWorld, emptyInput, step, type World } from '../src';
import { walkable } from '../src/nav';
import { CATALOG } from '../test/content';
import { callOf } from './talkAt';

/** What the checks of runners who hide share (k9Track.qa.test.ts, k9TrackGun.qa.test.ts). */
export const run = (w: World, s: number, until: () => boolean = () => false) => {
  for (let i = 0; i < s * 30 && !until(); i++) step(w, emptyInput(w));
  return until();
};
export const gap = (a: { x: number; z: number }, b: { x: number; z: number }) =>
  Math.hypot(a.x - b.x, a.z - b.z);
export const CALLS = [
  'shoplifter',
  'case-karaoke-night',
  'alley-prowler',
  'case-mailbox-bandit',
  'case-pump-three',
];

/** Suspect `si` has just run off, with the officer a few steps behind and not following. */
export function fled(id: string, seed: number, si = 0): World {
  const inc = callOf(id);
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed, driverMode: 'flee', twists: 'none' });
  run(w, 2);
  w.scene = undefined as never;
  const start = { ...w.driver.pos };
  const all = [w.driver, ...w.extras];
  all.forEach((x, i) => {
    if (i !== si) Object.assign(x, { state: 'cuffed', t: 0, waistGun: false });
  });
  const d = all[si]!;
  Object.assign(d, { pos: start, state: 'flee', fledOnce: true, t: 0, waistGun: false });
  delete d.stage;
  // A few steps off, on the same side of any fence.
  const near = [2.5, -2.5].flatMap((x) => [-2, 2].map((z) => ({ x: start.x + x, y: 0, z: start.z + z })));
  w.officer.pos = near.find((p) => walkable(w.level, start, p)) ?? { ...start };
  return w;
}
