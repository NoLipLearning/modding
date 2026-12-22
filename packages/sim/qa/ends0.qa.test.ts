import { expect, test } from 'vitest';
import { callsThatNeverEnd } from './ends';

// Shard 0 of 4: the calls are split over four files so they run on four cores at once.
test('the new-player bot can finish every call', () => {
  expect(callsThatNeverEnd(0, 4)).toEqual([]);
}, 240_000);
