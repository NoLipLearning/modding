import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { LevelSchema, TOWN_SECRETS, secretInView } from '../src/index';

const town = LevelSchema.parse(
  JSON.parse(readFileSync(new URL('../../../content/levels/neighborhood.json', import.meta.url), 'utf8')),
);

describe('town secrets', () => {
  test('36 on the list, numbered 1 to 36, ids unique', () => {
    expect(TOWN_SECRETS.length).toBe(36);
    expect(TOWN_SECRETS.map((s) => s.n)).toEqual(Array.from({ length: 36 }, (_, i) => i + 1));
    expect(new Set(TOWN_SECRETS.map((s) => s.id)).size).toBe(36);
  });

  test('every built one has a spot inside the town', () => {
    const b = town.bounds;
    for (const s of TOWN_SECRETS.filter((x) => x.built)) {
      expect(s.at, s.id).toBeDefined();
      expect(s.at!.x).toBeGreaterThan(b.minX);
      expect(s.at!.x).toBeLessThan(b.maxX);
      expect(s.at!.z).toBeGreaterThan(b.minZ);
      expect(s.at!.z).toBeLessThan(b.maxZ);
    }
  });

  test('found by looking straight at it from close by, not from behind or far away', () => {
    const none = new Set<string>();
    // Regret is on the Quik Fuel pylon at (10.6, -10.8).
    expect(secretInView(10.6, -16, 0, 1, none)?.id).toBe('regret');
    expect(secretInView(10.6, -16, 0, -1, none)).toBeNull();
    expect(secretInView(10.6, -40, 0, 1, none)).toBeNull();
    expect(secretInView(10.6, -16, 0, 1, new Set(['regret']))).toBeNull();
  });
});
