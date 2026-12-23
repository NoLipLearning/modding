import * as THREE from 'three';
import { expect, test } from 'vitest';
import { LevelSchema } from '@ci/shared';
import raw from '../../../content/levels/route9.json';
import { Batch } from '../src/render/batch';
import { fir, firTrunk } from '../src/render/raccoonPlace';
import { buildSet } from '../src/render/setKit';

/** The tall firs and the verge along Route 9: in nobody's way, and as solid as they look. */
const level = LevelSchema.parse(raw);
const params = (p: { params?: unknown }) => (p.params ?? {}) as Record<string, number>;
const firs = level.props.filter((p) => p.kind === 'tree' && params(p).h);
const houses = level.props.filter((p) => p.kind === 'house');

const cost = (g: THREE.Object3D) => {
  let draws = 0;
  let tris = 0;
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    draws++;
    tris += (m.geometry.index ?? m.geometry.attributes.position!).count / 3;
  });
  return { draws, tris };
};

test('every fir has a solid to walk round and a trunk that stops a bullet, both its own size', () => {
  expect(firs.length).toBeGreaterThan(100);
  for (const { pos, params: q } of firs) {
    const h = (q as { h: number }).h;
    const solid = level.solids.filter(
      (s) => Math.abs((s.minX + s.maxX) / 2 - pos.x) < 0.01 && Math.abs((s.minZ + s.maxZ) / 2 - pos.z) < 0.01,
    );
    const box = level.colliders.filter(
      (c) => c.tag === 'tree' && c.center.x === pos.x && c.center.z === pos.z,
    );
    expect(solid).toHaveLength(1);
    expect(box).toHaveLength(1);
    expect((solid[0]!.maxX - solid[0]!.minX) / 2 / firTrunk(h)).toBeCloseTo(1.15, 1);
    expect(box[0]!.half.y * 2).toBeCloseTo(h, 1);
  }
});

test('firs keep off the road, the houses, their driveways and the shops', () => {
  for (const { pos } of firs) {
    const at = `${pos.x}, ${pos.z}`;
    expect(Math.abs(pos.x), at).toBeGreaterThan(11);
    for (const h of houses) {
      const { w, d } = params(h) as { w: number; d: number };
      const inFront = pos.x > h.pos.x - w / 2 - 3 && pos.x < 0;
      expect(inFront && Math.abs(pos.z - h.pos.z) < d / 2 + 2, at).toBe(false);
    }
    expect(pos.x > 0 && pos.x < 31 && pos.z > -30 && pos.z < 43, at).toBe(false);
  }
  // Room for a man on the run to get between any two trunks.
  for (const [i, a] of firs.entries())
    for (const b of firs.slice(i + 1))
      if (Math.abs(a.pos.x) < 40 && Math.abs(b.pos.x) < 40)
        expect(Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z)).toBeGreaterThan(2);
});

test('the grass stays off the gravel, the driveways and the paths, and low by the stop', () => {
  const grass = level.props.filter((p) => params(p).model === ('tallGrass' as unknown));
  expect(grass.length).toBeGreaterThan(10);
  for (const g of grass) {
    const { len, d, h } = params(g) as { len: number; d: number; h: number };
    expect(Math.abs(g.pos.x) - d / 2).toBeGreaterThan(6.8);
    if (Math.abs(g.pos.z) < 20) expect(h).toBeLessThanOrEqual(0.4);
    if (g.pos.x > 0) continue;
    for (const { pos } of houses)
      for (const [from, to] of [
        [-1.6, -0.4],
        [1.9, 4.5],
      ] as const)
        expect(g.pos.z + len / 2 <= pos.z + from || g.pos.z - len / 2 >= pos.z + to).toBe(true);
  }
});

test('all of it is cheap to draw', () => {
  const b = new Batch();
  for (const { pos, params: q } of firs) fir(b, pos.x, pos.z, (q as { h: number }).h, 3, false);
  const woods = new THREE.Group();
  b.flush(woods, false);
  const sum = cost(woods);
  for (const p of level.props.filter((q) => q.kind === 'set')) {
    const c = cost(buildSet(String(params(p).model), params(p))!.group);
    sum.draws += c.draws;
    sum.tris += c.tris;
  }
  expect(sum.draws).toBeLessThan(45);
  expect(sum.tris).toBeLessThan(60000);
});
