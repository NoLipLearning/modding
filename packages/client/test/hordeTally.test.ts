import { expect, test } from 'vitest';
import type { World } from '@ci/sim';
import { coopTally } from '../src/hordeHud';

const world = (by: number[] | undefined, names: (string | undefined)[]) =>
  ({ officers: names.map((name) => ({ name })), horde: { downedBy: by } }) as unknown as World;

test('co-op horde results: each officer counted, the top one gets the plaque', () => {
  expect(coopTally(world([3], ['Ann']), 0)).toBe('');
  expect(coopTally(world([5, 9], ['Ann', 'Bo']), 0)).toBe(
    ' (you 5, Bo 9). Employee of the Month: Bo. Their union rep has been notified.',
  );
  expect(coopTally(world([9, 5], ['Ann', undefined]), 0)).toContain('Employee of the Month: you.');
  expect(coopTally(world([4, 4], ['Ann', undefined]), 1)).toBe(
    ' (Ann 4, you 4). A tie. Internal Affairs will split the paperwork.',
  );
  // An officer who joined after the run began (no count yet) shows 0.
  expect(coopTally(world([2], ['Ann', undefined]), 0)).toContain('Unit 2 0');
});
