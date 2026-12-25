import { describe, expect, test } from 'vitest';
import { createShift, emptyInput, shiftWorld, stepShift, type Shift } from '../src/index';
import { CATALOG } from '../test/content';

/**
 * One 30 minute shift sent the slumped driver four times (measured Dec 24). A call you have had does
 * not come from dispatch again until your next shift.
 */
const hood = CATALOG.levels.neighborhood!;

/** The calls dispatch sends, one after another, each closed at once. */
function sent(s: Shift, n: number): string[] {
  s.nextOnViewAt = Infinity;
  for (let i = 0; i < n; i++) {
    const c = s.calls.at(-1);
    if (c) c.state = 'done';
    s.nextCallAt = 0;
    stepShift(
      s,
      shiftWorld(s).officers.map((_o, k) => emptyInput(shiftWorld(s), k)),
    );
  }
  return s.calls.map((c) => c.incidentId);
}

describe('calls in one shift', () => {
  for (const time of ['day', 'night'] as const)
    test(`none comes twice (${time})`, () => {
      for (let seed = 1; seed <= 12; seed++) {
        const s = createShift(hood, { seed, incidents: CATALOG.incidents, length: 1800, time });
        const ids = sent(s, 10);
        expect(ids.length, `seed ${seed}: calls sent`).toBeGreaterThanOrEqual(9);
        expect([...new Set(ids)], `seed ${seed}`).toEqual(ids);
      }
    });

  test('a first shift has no repeats either', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const s = createShift(hood, {
        seed,
        incidents: CATALOG.incidents,
        length: 900,
        time: 'day',
        firstShift: true,
      });
      const ids = sent(s, 5);
      expect([...new Set(ids)], `seed ${seed}`).toEqual(ids);
    }
  });

  test('with every call used up, dispatch still has work', () => {
    const few = CATALOG.incidents.filter((i) => ['noise-complaint', 'motel-noise'].includes(i.id));
    const s = createShift(hood, { seed: 3, incidents: few, length: 1800, time: 'night' });
    expect(sent(s, 5).length).toBeGreaterThan(2);
  });
});
