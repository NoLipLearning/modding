import { expect, test } from 'vitest';
import { LATER_CALLS } from '../src/index';
import { offered } from './offered';

// The other half of laterCalls.test.ts.
test('the weakest calls in the call table wait until after the first three shifts (seeds 8 to 14)', () => {
  const early = offered(true, 8, 14);
  expect(early.length).toBeGreaterThan(10);
  expect(early.filter((id) => LATER_CALLS.has(id))).toEqual([]);
}, 120_000);
