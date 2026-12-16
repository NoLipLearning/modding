import { describe, expect, test } from 'vitest';
import { canSearch } from '../src/commands';
import { driverReady } from '../test/helpers';

/** One check per bug fixed in the Dec 16 bug cleanup. */
describe('bug cleanup', () => {
  test('a dead suspect cannot be patted down; a downed live one can', () => {
    const w = driverReady('fight', 'armed', { seed: 2 });
    w.driver.state = 'down';
    w.officer.pos = { x: w.driver.pos.x + 0.8, y: 0, z: w.driver.pos.z };
    w.driver.hp = 50;
    expect(canSearch(w)).toBe(true);
    w.driver.hp = 0;
    expect(canSearch(w)).toBe(false);
  });
});
