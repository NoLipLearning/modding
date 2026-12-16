import { describe, expect, test } from 'vitest';
import { addOfficer } from '../src/index';
import { leadOfficer } from '../src/backup';
import { makeWorld } from '../test/helpers';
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

describe('bug cleanup: backup covers whoever is still on the call', () => {
  test('player 1 drops out of co-op: backup covers player 2', () => {
    const w = makeWorld();
    addOfficer(w);
    expect(leadOfficer(w)).toBe(w.officers[0]);
    w.officers[0]!.away = true;
    expect(leadOfficer(w)).toBe(w.officers[1]);
  });
});
