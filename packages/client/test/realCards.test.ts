import { existsSync, statSync } from 'node:fs';
import { expect, test } from 'vitest';
import { REAL_CALLS } from '../src/content';

const at = (file: string) => new URL(`../public/menu/calls/${file}`, import.meta.url);

test.each(REAL_CALLS.map((c) => c.id))('%s has a moving picture and a still for its card', (id) => {
  // Missing one? Add the call to CARDS in tools/film/cards.mjs and run it.
  expect(existsSync(at(`${id}.webp`)), 'still').toBe(true);
  expect(existsSync(at(`${id}.webm`)), 'film').toBe(true);
  expect(statSync(at(`${id}.webm`)).size, 'small enough to start at once').toBeLessThan(900_000);
});
