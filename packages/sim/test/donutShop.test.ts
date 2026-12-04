import { describe, expect, test } from 'vitest';
import { siteLevel } from '@ci/shared';
import { CATALOG } from './content';
import { findPath, walkable } from '../src/nav';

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
