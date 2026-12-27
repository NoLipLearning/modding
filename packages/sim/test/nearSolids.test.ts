import { expect, test } from 'vitest';
import { levelGeometry, type Level } from '@ci/shared';
import { CATALOG } from './content';
import { walksOf } from '../src/brain/life';
import { coverPoints } from '../src/driver/shootout';
import { solidTops } from '../src/jump';

/** How often anybody asks a wall where it is, while `work` runs. */
function looks(level: Level, work: () => void): number {
  let n = 0;
  const { solids } = levelGeometry(level);
  const was = solids.map((s) => s.minX);
  solids.forEach((s, i) =>
    Object.defineProperty(s, 'minX', { configurable: true, get: () => (n++, was[i]) }),
  );
  work();
  solids.forEach((s, i) => Object.defineProperty(s, 'minX', { value: was[i], writable: true }));
  return n;
}

// Every spot was held against every wall of the map, which stopped the picture: 0.3 s at the first tick of a call,
// 0.14 s when a robber first looked for cover (Unity version, Dec 27).
test('walks and cover are worked out from the walls beside them, not from all of the map', () => {
  const level = structuredClone(CATALOG.levels.neighborhood!);
  const walls = levelGeometry(level).solids.length;
  const corners = level.walks!.reduce((n, w) => n + w.points.length, 0);
  expect(looks(level, () => walksOf(level))).toBeLessThan(walls * corners * 6);
  expect(looks(level, () => coverPoints(level))).toBeLessThan(walls * walls * 2);
});

test('cover is the same as when every wall of the map is looked at', () => {
  const level = CATALOG.levels.neighborhood!;
  const { solids } = levelGeometry(level);
  const inside = (x: number, z: number) =>
    solids.some((o) => x > o.minX - 0.3 && x < o.maxX + 0.3 && z > o.minZ - 0.3 && z < o.maxZ + 0.3);
  const all = solids
    .filter((s, i) => solidTops(level)[i]! >= 1 && s.maxX - s.minX <= 40 && s.maxZ - s.minZ <= 40)
    .flatMap((s) => {
      const [x, z, m] = [(s.minX + s.maxX) / 2, (s.minZ + s.maxZ) / 2, 0.55];
      const [w, e, n, o] = [s.minX - m, s.maxX + m, s.minZ - m, s.maxZ + m];
      return [[w, n], [e, n], [w, o], [e, o], [x, n], [x, o], [w, z], [e, z]]; // prettier-ignore
    })
    .filter(([x, z]) => !inside(x!, z!));
  expect(coverPoints(level).map((p) => [p.x, p.z])).toEqual(all);
});
