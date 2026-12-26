import { expect, test } from 'vitest';
import { coopEvery } from './coopEvery';

// Shard 1 of 4: every call there is, for a second player.
test('co-op works on every call: room for five officers, and the second player can end it alone', () => {
  expect(coopEvery(1, 4)).toEqual([]);
}, 240_000);
