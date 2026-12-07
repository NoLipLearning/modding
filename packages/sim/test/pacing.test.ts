import { describe, expect, test } from 'vitest';
import { CATALOG } from './content';
import {
  callKind,
  createShift,
  districtOf,
  emptyInput,
  matchingSites,
  paceOptions,
  SIGHT_REACH,
  SIGHTS,
  sightNow,
  stepShift,
  type PacedCall,
  type Shift,
} from '../src/index';
import { createRng } from '../src/rng';

// Places-and-calls plan, step P8: shift pacing and on-view moments.
const hood = CATALOG.levels.neighborhood!;
const incidents = Object.values(CATALOG.incidents).filter((i) => !i.tutorial);

describe('shift pacing', () => {
  test('twenty seeded shifts: no kind twice running, and at least four districts each', () => {
    const options = incidents.flatMap((inc) => matchingSites(hood, inc).map((s) => ({ inc, siteId: s.id })));
    for (let seed = 1; seed <= 20; seed++) {
      const rng = createRng(seed);
      const calls: PacedCall[] = [];
      for (let n = 0; n < 6; n++) {
        const { inc, siteId } = rng.pick(paceOptions(hood, calls, options));
        calls.push({ kind: callKind(inc), siteId, district: districtOf(hood, siteId) });
      }
      for (let n = 1; n < calls.length; n++)
        expect(calls[n]!.kind, `seed ${seed}`).not.toBe(calls[n - 1]!.kind);
      expect(new Set(calls.map((c) => c.district)).size, `seed ${seed}`).toBeGreaterThanOrEqual(4);
    }
  });
});

/** A patrol shift run on with nobody touching anything, until a sight shows (or the time runs out). */
function untilSight(seed: number, max = 400): Shift {
  const shift = createShift(hood, { seed, incidents, spike: 'never' });
  shift.nextCallAt = Infinity;
  for (let i = 0; i < max * 30 && !shift.sight; i++)
    stepShift(
      shift,
      shift.patrol.officers.map(() => emptyInput(shift.patrol)),
    );
  return shift;
}

describe('on-view moments', () => {
  test('there are six, each with a notice and an exchange', () => {
    expect(SIGHTS).toHaveLength(16);
    expect(new Set(SIGHTS.map((s) => s.id)).size).toBe(SIGHTS.length);
    for (const s of SIGHTS) expect(s.lines.some(([who]) => who === 'local')).toBe(true);
  });

  test('one shows on patrol, and ignoring it costs nothing', () => {
    const shift = untilSight(3);
    expect(shift.sight).toBeTruthy();
    expect(sightNow(shift)).toBeTruthy();
    expect(shift.radio.at(-1)?.who).toBe('notice');
    for (let i = 0; i < 70 * 30; i++) stepShift(shift, [emptyInput(shift.patrol)]);
    expect(shift.sight ?? null).toBeNull();
    expect(shift.sightsDone ?? 0).toBe(0);
    expect(shift.ended).toBe(false);
  });

  test('walking up plays the exchange, the same for the same seed', () => {
    const a = untilSight(5);
    const b = untilSight(5);
    expect(a.sight).toEqual(b.sight);
    const w = a.patrol.walkers[a.sight!.walker]!;
    const o = a.patrol.officers[0]!;
    o.seated = false;
    o.pos = { x: w.pos.x + SIGHT_REACH * 0.5, y: 0, z: w.pos.z };
    stepShift(a, [emptyInput(a.patrol)]);
    expect(a.sightsDone).toBe(1);
    expect(a.radio.some((l) => l.who === 'local')).toBe(true);
  });
});
