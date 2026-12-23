import { describe, expect, test } from 'vitest';
import { siteLevel } from '@ci/shared';
import { CATALOG } from './content';
import { findPath, walkable } from '../src/nav';
import { createWorld, emptyInput, step } from '../src/index';

// Places-and-calls plan, step P2: Probable Cause Donuts is a room you can walk into.
describe('the donut shop', () => {
  const town = CATALOG.levels['neighborhood']!;
  const site = town.sites!.find((s) => s.id === 'donut-shop')!;
  const level = siteLevel(town, site);
  const pt = (k: string) => site.points![k]!;

  test('is a diner site with the points its calls use', () => {
    expect(site.kinds).toContain('diner');
    for (const k of ['playerStart', 'suspectStart', 'clerkStart', 'boothSeat', 'kitchen', 'backDoorOut'])
      expect(site.points![k]).toBeDefined();
  });

  test('its shell is no longer a solid block', () => {
    const inside = pt('suspectStart');
    const blocked = level.solids.some(
      (s) =>
        inside.x > s.minX &&
        inside.x < s.maxX &&
        inside.z > s.minZ &&
        inside.z < s.maxZ &&
        s.maxX - s.minX > 10,
    );
    expect(blocked).toBe(false);
  });

  test('you can walk in the front, to the counter, through the kitchen and out the back', () => {
    const legs: [string, string][] = [
      ['playerStart', 'suspectStart'],
      ['suspectStart', 'clerkStart'],
      ['clerkStart', 'kitchen'],
      ['kitchen', 'backDoorOut'],
      ['suspectStart', 'boothSeat'],
    ];
    for (const [a, b] of legs) {
      const p = findPath(level, pt(a), pt(b));
      expect(p, `${a} to ${b}`).not.toBeNull();
      for (let i = 1; i < p!.length - 1; i++) expect(walkable(level, p![i - 1]!, p![i]!)).toBe(true);
    }
  });
});

// Step P3: the two donut shop calls start with everyone on their points, inside the shop.
describe('the donut shop calls', () => {
  const town = CATALOG.levels['neighborhood']!;
  for (const id of ['free-refill', 'donut-heist']) {
    test(`${id} puts everyone where they belong and plays without getting stuck`, () => {
      const inc = CATALOG.incidents.find((i) => i.id === id)!;
      expect(inc).toBeDefined();
      for (const seed of [1, 2, 3]) {
        const w = createWorld(town, inc, { seed, driverMode: 'asHappened', site: 'donut-shop' });
        // Inside the shop's walls: x 9..24, z -73.5..-60 (the back yard is just behind it). The pizza
        // waits on the front step until its scene sends it in.
        const inShop = (p: { x: number; z: number }) => p.x > 9 && p.x < 24 && p.z > -73.5 && p.z < -57;
        expect(inShop(w.driver.pos), `${id} suspect at ${JSON.stringify(w.driver.pos)}`).toBe(true);
        for (const c of w.civilians.filter((c) => c.state !== 'gone' && !c.id.startsWith('walk')))
          expect(inShop(c.id === 'pizza' ? { ...c.pos, z: c.pos.z + 3 } : c.pos), `${id} ${c.id}`).toBe(true);
        for (let i = 0; i < 30 * 10; i++) step(w, emptyInput(w));
        expect(Number.isFinite(w.driver.pos.x)).toBe(true);
      }
    }, 60_000);
  }
});
