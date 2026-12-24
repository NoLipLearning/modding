import { describe, expect, test } from 'vitest';
import { actorFor } from '@ci/shared';
import {
  COP_LINES,
  STREET_LINES,
  createShift,
  emptyInput,
  reel,
  shiftWorld,
  stepShift,
  streetSlot,
  streetVoice,
  type Shift,
} from '../src/index';
import { walkerId } from '../src/raycast';
import { CATALOG } from '../test/content';

/** Eric, Dec 24: people on the street and Unit 14 say funny things, in character, and never as a wall of noise. */
const hood = CATALOG.levels.neighborhood!;
const patrol = (seed: number, firstShift = false): Shift => {
  const s = createShift(hood, { seed, incidents: CATALOG.incidents, length: 1200, time: 'day', firstShift });
  s.nextCallAt = s.nextOnViewAt = s.nextSightAt = 1e9;
  return s;
};
const run = (s: Shift, seconds: number, press: object = {}): void => {
  for (let i = 0; i < seconds * 30; i++) {
    const w = shiftWorld(s);
    stepShift(
      s,
      w.officers.map((_o, k) => ({ ...emptyInput(w, k), ...(i === 0 ? press : {}) })),
    );
  }
};
/** Out of the car, a few steps from walker `wi`, facing away unless told otherwise. */
const beside = (s: Shift, wi: number, d: number): void => {
  const w = shiftWorld(s);
  const o = w.officers[0]!;
  const p = w.walkers[wi]!;
  o.seated = false;
  o.pos.x = p.pos.x;
  o.pos.z = p.pos.z + d;
};
const said = (s: Shift) => s.radio.filter((l) => l.who === 'local' && l.at);

describe('street talk', () => {
  test('every walker has a character with a real voice, of the sex of the body', () => {
    for (let i = 0; i < 40; i++) expect(actorFor(streetSlot(i))).toBe('w-' + streetVoice(i));
    const all = Object.values(STREET_LINES).flatMap((c) => Object.values(c).flat());
    expect(new Set(all).size).toBe(all.length);
    for (const t of [...all, ...Object.values(COP_LINES).flat()])
      expect(t.split(' ').length, t).toBeLessThanOrEqual(18);
  });

  test('a shot next to people gets a line about it from the one who was there', () => {
    let heard = 0;
    for (let seed = 1; seed <= 6; seed++) {
      const s = patrol(seed);
      run(s, 10);
      beside(s, 3, 4);
      const w = shiftWorld(s);
      w.officers[0]!.yaw = 0;
      w.officers[0]!.weapon = 1;
      const n = s.radio.length;
      w.events.push({
        t: w.t,
        type: 'shot',
        by: 'officer',
        from: { ...w.officers[0]!.pos, y: 1.5 },
        to: { ...w.officers[0]!.pos, y: 30 },
        hit: null,
      } as never);
      run(s, 5, { weapon: 1 });
      const l = s.radio.slice(n).filter((x) => x.at);
      heard += l.length ? 1 : 0;
      for (const x of l) {
        const who = x.slot!.split('/')[1]!;
        expect(STREET_LINES[who]!.shot).toContain(x.text);
      }
    }
    expect(heard).toBeGreaterThanOrEqual(5);
  });

  test('somebody who is bumped says so once, and the dead say nothing', () => {
    const s = patrol(4);
    run(s, 10);
    beside(s, 2, 1.5);
    const w = shiftWorld(s);
    reel(w, walkerId(2), { x: 0, z: -1 }, 1, 1);
    run(s, 0.5);
    expect(said(s).map((l) => STREET_LINES[streetVoice(2)]!.bump.includes(l.text))).toEqual([true]);
    const t = patrol(4);
    run(t, 10);
    beside(t, 2, 1.5);
    shiftWorld(t).walkers[2]!.down = true;
    reel(shiftWorld(t), walkerId(2), { x: 0, z: -1 }, 1, 1);
    run(t, 3);
    expect(said(t).some((l) => l.slot === streetSlot(2))).toBe(false);
  });

  test('stand and look at anybody, and they say something', () => {
    for (let wi = 0; wi < 8; wi++) {
      const s = patrol(3);
      run(s, 8);
      const w = shiftWorld(s);
      w.walkers[wi]!.waitT = 20;
      beside(s, wi, 2.5);
      for (let k = 0; k < 6; k++) {
        const [o, p] = [w.officers[0]!, w.walkers[wi]!];
        o.yaw = Math.atan2(o.pos.x - p.pos.x, o.pos.z - p.pos.z);
        run(s, 1);
      }
      expect(
        said(s).some((l) => l.slot === streetSlot(wi)),
        `walker ${wi}`,
      ).toBe(true);
    }
  });

  test('five minutes in a crowd is a few remarks, none twice, and a first shift has none', () => {
    const s = patrol(7);
    const f = patrol(7, true);
    for (let k = 0; k < 30; k++)
      for (const x of [s, f]) {
        beside(x, k % shiftWorld(x).walkers.length, 2);
        run(x, 10);
      }
    const l = said(s);
    expect(l.length).toBeGreaterThanOrEqual(2);
    expect(l.length).toBeLessThanOrEqual(20);
    expect(new Set(l.map((x) => x.text)).size).toBe(l.length);
    expect(said(f)).toEqual([]);
  });
});
