import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel } from '@ci/shared';
import hoodJson from '../../../content/levels/neighborhood.json';
import gasJson from '../../../content/incidents/gas-station-armed.json';
import { createWorld, type World, type WorldOpts } from '../src/index';
import { heard, runUntil } from './helpers';

const hood = loadLevel(hoodJson);
const gas = IncidentSchema.parse(gasJson);
const P = (x: number, y: number, z: number) => ({ x, y, z });

function world(opts: Partial<WorldOpts> = {}): World {
  return createWorld(hood, gas, { seed: 4, driverMode: 'asHappened', ...opts });
}
/** Officer just inside the store's front door, facing the suspect. */
function inside(w: World, at = P(27, 0, -25.5)): void {
  w.officer.pos = at;
  w.officer.yaw = Math.atan2(-(w.driver.pos.x - at.x), -(w.driver.pos.z - at.z));
}
const still = (w: World) => ({ yaw: w.officer.yaw, pitch: 0 });

describe('mission 3: armed man at the gas station (made from its beat sheet)', () => {
  test('plays at the gas station with the clerk behind the counter', () => {
    const w = world();
    expect(w.site?.id).toBe('gas-station');
    expect(w.civilians.map((c) => [c.name, c.behavior])).toEqual([['Clerk', 'freeze']]);
    // At the counter, trying to look like a customer.
    expect(w.driver.pos).toMatchObject({ x: 29.5, z: -22.85 });
  });

  test('as it happened he talks for a while, gets no answer, and pulls a gun', () => {
    const w = world();
    expect(runUntil(w, (x) => x.driver.state === 'armed', 4)).toBe(false);
    inside(w);
    expect(runUntil(w, (x) => x.driver.state === 'armed', 150, still)).toBe(true);
    expect(w.driver.gunOut).toBe(true);
    expect(w.events.filter((e) => e.type === 'reveal').map((e) => e.type === 'reveal' && e.item)).toEqual([
      'gun',
    ]);
    expect(w.events.some((e) => e.type === 'speak' && e.who === 'driver')).toBe(true);
  });

  test('every way the call can go runs without getting stuck', () => {
    for (const driverMode of ['fight', 'comply', 'flee'] as const) {
      const w = world({ driverMode });
      inside(w);
      runUntil(w, () => false, 40, still);
      expect(w.t).toBeGreaterThan(39);
    }
  });

  test('a suspect who runs gets out of the store and away', () => {
    const w = world({ driverMode: 'flee' });
    inside(w, P(28.6, 0, -27.2));
    expect(runUntil(w, (x) => x.driver.state === 'flee', 150, still)).toBe(true);
    expect(runUntil(w, (x) => x.driver.escaped, 40, still)).toBe(true);
    heard(w, 0, true);
    expect(w.events.some((e) => e.type === 'radio' && /behind the station/.test(e.text))).toBe(true);
  });
});
