import { describe, expect, test } from 'vitest';
import { LATER_CALLS } from '../src/index';
import { incs, offered } from './offered';

// Seeds 1 to 7; laterCallsMore.test.ts plays 8 to 14 at the same time, so neither file holds the check up.
describe('every call earns its place (plan W11)', () => {
  test('the weakest calls in the call table wait until after the first three shifts', () => {
    const early = offered(true, 1, 7);
    expect(early.length).toBeGreaterThan(10);
    expect(early.filter((id) => LATER_CALLS.has(id))).toEqual([]);
  }, 120_000);

  test('they are still in the game for everyone else', () => {
    for (const id of LATER_CALLS) expect(incs.some((i) => i.id === id)).toBe(true);
  });
});
