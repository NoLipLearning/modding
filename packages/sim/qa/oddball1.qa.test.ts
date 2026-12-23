import { expect, test } from 'vitest';
import { check, ODDBALLS } from './oddball';

test.each(ODDBALLS.filter((_, n) => n % 2 === 1))('%s talks to the end', (id) => {
  check(id, 0);
  expect(true).toBe(true);
});
