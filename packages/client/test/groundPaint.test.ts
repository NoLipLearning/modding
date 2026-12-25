import { readdirSync, readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const dir = new URL('../src/render/', import.meta.url);

/**
 * Paint on the ground (`flat`) ignores depth and is drawn before everybody. A see-through one is drawn after them, so
 * "FIRE LANE" on the plaza ran straight across people's faces.
 */
it('paint on the ground is never drawn over people', () => {
  const bad = readdirSync(dir)
    .filter((f) => f.endsWith('.ts'))
    .flatMap((f) =>
      [...readFileSync(new URL(f, dir), 'utf8').matchAll(/\bflat\([^;]*?transparent: true/g)].map(
        (m) => `${f}: ${m[0].slice(0, 80)}`,
      ),
    );
  expect(bad).toEqual([]);
});
