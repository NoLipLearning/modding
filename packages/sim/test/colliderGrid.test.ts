import { describe, expect, test } from 'vitest';
import { levelGeometry, normalize, seededRng } from '@ci/shared';
import { boxesNearRay, solidsNearPoint } from '../src/colliderGrid';
import { rayBox } from '../src/raycast';
import { CATALOG } from './content';

const town = levelGeometry(CATALOG.levels.neighborhood!).colliders;

describe('the short list of boxes a ray might touch', () => {
  test('never misses a box the ray really hits, anywhere in town, at any angle or length', () => {
    const r = seededRng('grid');
    const axis = [-1, 0, 1];
    for (let n = 0; n < 4000; n++) {
      const b = town[Math.floor(r() * town.length)]!.center;
      const o = { x: b.x + (r() - 0.5) * 30, y: r() * 2, z: b.z + (r() - 0.5) * 30 };
      // Every fourth ray runs dead straight along the walls, where rounding is most likely to bite.
      const d =
        n % 4
          ? { x: r() - 0.5, y: (r() - 0.5) * 0.3, z: r() - 0.5 }
          : { x: axis[n % 3]!, y: 0, z: n % 3 === 1 ? 1 : 0 };
      const rd = normalize(d);
      const max = [2, 14, 60, 400][(n % 7) % 4]!;
      const near = boxesNearRay(town, o, rd, max);
      const hits: number[] = [];
      town.forEach((c, i) => {
        const h = rayBox(o, rd, c.center, c.half);
        if (h && h.t <= max) hits.push(i);
      });
      const set = new Set(near);
      expect(hits.filter((i) => !set.has(i))).toEqual([]);
      expect(near).toEqual([...near].sort((a, z) => a - z));
    }
  });

  test('a look across a room checks a small part of town, not all of it', () => {
    let most = 0;
    for (const c of town)
      most = Math.max(
        most,
        boxesNearRay(town, { ...c.center, y: 1.5 }, normalize({ x: 1, y: 0, z: 0.4 }), 14).length,
      );
    expect(town.length).toBeGreaterThan(1000);
    expect(most).toBeLessThan(town.length / 5);
  });

  test('a car near a wall is still told about every wall it could touch', () => {
    const { solids } = levelGeometry(CATALOG.levels.neighborhood!);
    const r = seededRng('cars');
    const R = 0.95;
    for (let n = 0; n < 4000; n++) {
      const s = solids[Math.floor(r() * solids.length)]!;
      const x = s.minX + (r() - 0.5) * 8;
      const z = s.minZ + (r() - 0.5) * 8;
      const touching = solids.filter(
        (b) =>
          Math.hypot(x - Math.max(b.minX, Math.min(x, b.maxX)), z - Math.max(b.minZ, Math.min(z, b.maxZ))) <
          R,
      );
      const near = new Set(solidsNearPoint(solids, x, z, R));
      expect(touching.filter((b) => !near.has(b))).toEqual([]);
    }
  });
});
