import { describe, expect, test } from 'vitest';
import { siteLevel } from '@ci/shared';
import { CATALOG } from '../test/content';
import { findPath } from '../src/nav';
import { createWorld, emptyInput, step } from '../src/index';

/**
 * The grill call's smoker and notice board are solid (Dec 22). Nobody may end up standing in the
 * smoker, everyone can still walk round it, and a man who runs still gets away between the trailers.
 */
const town = CATALOG.levels['neighborhood']!;
const site = town.sites!.find((s) => s.id === 'trailer-court')!;
const call = CATALOG.incidents.find((i) => i.id === 'grill-incident')!;
const pieces = (town.landmarks ?? []).filter((l) => l.kind === 'smoker' || l.kind === 'noticeboard');
const boxes = pieces.map((l) => ({
  kind: l.kind,
  box: town.solids.find((s) => l.at!.x > s.minX && l.at!.x < s.maxX && l.at!.z > s.minZ && l.at!.z < s.maxZ),
}));
const inside = (p: { x: number; z: number }) =>
  boxes.find(
    ({ box: s }) =>
      s && p.x > s.minX + 0.05 && p.x < s.maxX - 0.05 && p.z > s.minZ + 0.05 && p.z < s.maxZ - 0.05,
  )?.kind;

describe('the shared grill', () => {
  test('the smoker and the board block people and bullets', () => {
    expect(pieces.map((l) => l.kind).sort()).toEqual(['noticeboard', 'smoker']);
    for (const { kind, box } of boxes) {
      expect(box, kind).toBeDefined();
      const cx = (box!.minX + box!.maxX) / 2;
      const cz = (box!.minZ + box!.maxZ) / 2;
      const hit = town.colliders.some(
        (c) => Math.abs(c.center.x - cx) < 0.01 && Math.abs(c.center.z - cz) < 0.01 && c.center.y < 1,
      );
      expect(hit, kind).toBe(true);
    }
  });

  test('everyone starts clear of them and can reach everyone else', () => {
    const level = siteLevel(town, site);
    const start = site.points!['playerStart']!;
    for (const [k, p] of Object.entries(site.points!)) {
      expect(inside(p), k).toBeUndefined();
      if (k !== 'playerStart') expect(findPath(level, start, p), k).not.toBeNull();
    }
  });

  for (const mode of ['fight', 'comply', 'flee'] as const)
    test(`nobody ends up in the smoker (${mode}), and it stays in sync`, () => {
      let ran = 0;
      for (const seed of [1, 2, 3, 4]) {
        const run = () => {
          const w = createWorld(town, call, { seed, driverMode: mode, site: 'trailer-court' });
          const from = { ...w.driver.pos };
          let far = 0;
          for (let i = 0; i < 30 * 60; i++) {
            // Walk up to him and give an order: that is what makes a runner run.
            const input = emptyInput(w);
            const dx = w.driver.pos.x - w.officer.pos.x;
            const dz = w.driver.pos.z - w.officer.pos.z;
            input.yaw = Math.atan2(-dx, -dz);
            if (far < 1 && Math.hypot(dx, dz) > 1.8) input.move = { x: 0, z: 1 };
            if (i % 90 === 0) input.command = 'hands';
            step(w, input);
            expect(inside(w.officer.pos), `officer, seed ${seed}`).toBeUndefined();
            expect(inside(w.driver.pos), `suspect, seed ${seed}, ${w.t.toFixed(1)} s`).toBeUndefined();
            for (const c of w.civilians)
              expect(inside(c.pos), `${c.id}, seed ${seed}, ${w.t.toFixed(1)} s`).toBeUndefined();
            far = Math.max(far, Math.hypot(w.driver.pos.x - from.x, w.driver.pos.z - from.z));
          }
          return { far, end: JSON.stringify([w.driver.pos, w.civilians.map((c) => c.pos)]) };
        };
        const a = run();
        if (a.far > 8) ran++;
        if (seed === 1) expect(run().end).toBe(a.end);
      }
      if (mode === 'flee') expect(ran, 'runners who got away between the trailers').toBeGreaterThan(0);
    }, 60_000);
});
