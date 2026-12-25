import { expect, test } from 'vitest';
import { SIGN_NEWS, signAt } from '../src/render/parkKit';

test('the church sign: its own text without a shift, then three messages in order', () => {
  expect(signAt(undefined)).toBe(0);
  expect([0, 0.2, 0.4, 0.7, 1, 1.3].map(signAt)).toEqual([1, 1, 2, 3, 3, 3]);
  expect(SIGN_NEWS).toHaveLength(3);
});
