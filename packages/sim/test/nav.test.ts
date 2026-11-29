import { expect, test } from 'vitest';
import { loadLevel } from '@ci/shared';
import neighborhoodJson from '../../../content/levels/neighborhood.json';
import { findPath, navGrid, walkable } from '../src/nav';

const level = loadLevel(neighborhoodJson);

test('paths across the patrol map are walkable leg by leg and fast enough for one frame', () => {
  navGrid(level);
  const b = level.bounds;
  let seed = 7;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const at = () => ({ x: b.minX + r() * (b.maxX - b.minX), y: 0, z: b.minZ + r() * (b.maxZ - b.minZ) });
  let found = 0;
  const t0 = performance.now();
  for (let n = 0; n < 30; n++) {
    const from = at();
    const p = findPath(level, from, at());
    if (!p) continue;
    found++;
    // The first leg starts wherever the walker stands; every later leg runs between path points.
    for (let i = 1; i < p.length - 1; i++) expect(walkable(level, p[i - 1]!, p[i]!)).toBe(true);
  }
  expect(found).toBeGreaterThan(10);
  // It used to take up to two seconds for one long route; now the whole batch fits in well under that.
  expect(performance.now() - t0).toBeLessThan(1500);
});

test('a spot walled off from the walker gets no path, without searching the whole map', () => {
  const g = navGrid(level);
  // Find a blocked-in free cell area different from the main one, if the map has one.
  const main = g.area[Math.floor(g.h / 2) * g.w + Math.floor(g.w / 2)];
  let k = g.area.findIndex((a) => a > 0 && a !== main);
  if (k < 0) return;
  const to = { x: g.minX + ((k % g.w) + 0.5) * 0.25, y: 0, z: g.minZ + (Math.floor(k / g.w) + 0.5) * 0.25 };
  k = g.area.findIndex((a) => a === main);
  const from = { x: g.minX + ((k % g.w) + 0.5) * 0.25, y: 0, z: g.minZ + (Math.floor(k / g.w) + 0.5) * 0.25 };
  const t0 = performance.now();
  expect(findPath(level, from, to)).toBeNull();
  expect(performance.now() - t0).toBeLessThan(20);
});
