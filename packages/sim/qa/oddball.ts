import { expect } from 'vitest';
import { createWorld, emptyInput, sceneChoices, step, type World } from '../src/index';
import { findPath } from '../src/nav';
import { CATALOG } from '../test/content';
import { callOf } from './talkAt';

/** The oddball and story calls (Dec 23): each conversation plays to its end whatever is picked. */
export const ODDBALLS = [
  'bake-sale',
  'birch-produce',
  'case-bake-sale-cartel',
  'case-chiefs-parking-spot',
  'case-complaint-unit-12',
  'case-do-not-disturb',
  'case-duck-pond-accords',
  'case-hoa-standoff',
  'case-influencer-hostage',
  'case-karaoke-night',
  'case-union-party',
  'checkout-time',
  'end-of-the-pier',
  'evidence-return',
  'flamingo-violation',
  'free-refill',
  'motel-noise',
  'park-streaker',
  'report-an-officer',
  'room-four',
  'spin-cycle',
  'unit-13',
];
/** Who starts behind a door or in the water, the choices that talk them out, and when they are out. */
const OUT: Record<string, (p: { x: number; z: number }) => boolean> = {
  'case-do-not-disturb': (p) => p.x < 74.9,
  'checkout-time': (p) => p.x < 74.9,
  'motel-noise': (p) => p.x < 74.9,
  'case-duck-pond-accords': (p) => p.x > -31.7,
  'case-hoa-standoff': (p) => p.x > -31.5,
  'flamingo-violation': (p) => p.x > -31.5,
};

/** Walks up to them and takes the choices wanted, for as long as they talk (`tail`: and a bit more). */
export function talk(id: string, wants: string[], tail: number): World {
  const call = callOf(id);
  const w = createWorld(CATALOG.levels[call.level]!, call, { seed: 2, driverMode: 'comply', twists: 'none' });
  const met = () => w.scene?.done.some((d) => (call.scenes![d.i]?.with ?? 'driver') === 'driver');
  let aim = w.driver.pos;
  let left = tail * 30;
  let was = { ...w.officer.pos };
  for (let i = 0; i < 30 * 330 && !w.mission.ended && left > 0; i++) {
    if (met()) left--;
    const input = emptyInput(w);
    const near = Math.hypot(w.driver.pos.x - w.officer.pos.x, w.driver.pos.z - w.officer.pos.z) < 1.9;
    // Round the walls, like anyone; a new look at the way three times a second is plenty.
    if (near) aim = w.driver.pos;
    else if (i % 10 === 0) aim = findPath(w.level, w.officer.pos, w.driver.pos)?.[0] ?? w.driver.pos;
    input.yaw = Math.atan2(w.officer.pos.x - aim.x, w.officer.pos.z - aim.z);
    if (!near && !met()) {
      input.move = { x: 0, z: 1 };
      // Held up by a door: opens it.
      if (i % 15 === 0) {
        input.interact = Math.hypot(w.officer.pos.x - was.x, w.officer.pos.z - was.z) < 0.15;
        was = { ...w.officer.pos };
      }
    }
    const open = sceneChoices(w);
    if (open.length) input.ask = (open.find((o) => wants.includes(o.choice.label)) ?? open[0]!).id;
    step(w, input);
  }
  return w;
}

/** Plays `id` with the choices that come `i`-th everywhere; says whether the talk got them outside. */
export function check(id: string, i: number): boolean {
  const scene = callOf(id).scenes!.find((s) => (s.with ?? 'driver') === 'driver')!;
  const forks = scene.nodes.flatMap((n) => (n.fork ? [n.fork.choices] : []));
  const want = forks.map((all) => all[i % all.length]!.label);
  const w = talk(id, want, OUT[id] ? 6 : 1);
  const where = `${id}, ${want[0]}: ${w.driver.state} at ${w.driver.pos.x.toFixed(1)}, ${w.driver.pos.z.toFixed(1)}`;
  expect(w.t, `${where} (still talking)`).toBeLessThan(329);
  expect(w.events.filter((e) => e.type === 'speak').length, where).toBeGreaterThan(8);
  const out = !!OUT[id] && w.mission.flags.includes('out');
  if (out) expect(OUT[id]!(w.driver.pos), `${where} (never came out)`).toBe(true);
  return out;
}
