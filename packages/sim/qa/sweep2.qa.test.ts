import { expect, test } from 'vitest';
import { sweep } from './sweep';

// Shard 2 of 4: the calls are split over four files so they run on four cores at once.
test('every call type plays its first 90 s without a crash, a NaN, a desync or a nonsense review', () => {
  expect(sweep(2, 4)).toEqual([]);
}, 240_000);
