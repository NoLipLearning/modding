import { describe, expect, test } from 'vitest';
import { CATALOG } from './content';
import { createShift, emptyInput, LATER_CALLS, shiftWorld, stepShift } from '../src/index';

const incs = Object.values(CATALOG.incidents).filter((i) => i.site && !i.case && !i.tutorial);
const offered = (early: boolean, seeds: number) => {
  const ids: string[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    const s = createShift(CATALOG.levels.neighborhood!, { seed, incidents: incs, length: 900, early });
    // Never answer: offers come and go, so the shift shows what it would pick.
    for (let i = 0; i < 30 * 420; i++) stepShift(s, [emptyInput(shiftWorld(s))]);
    ids.push(...s.calls.map((c) => c.incidentId));
  }
  return ids;
};

describe('every call earns its place (plan W11)', () => {
  test('the weakest calls in the call table wait until after the first three shifts', () => {
    const early = offered(true, 14);
    expect(early.length).toBeGreaterThan(20);
    expect(early.filter((id) => LATER_CALLS.has(id))).toEqual([]);
  }, 120_000);

  test('they are still in the game for everyone else', () => {
    for (const id of LATER_CALLS) expect(incs.some((i) => i.id === id)).toBe(true);
  });
});
