import * as THREE from 'three';
import { beforeAll, expect, test, vi } from 'vitest';
import { loadLevel } from '@ci/shared';
import hoodJson from '../../../content/levels/neighborhood.json';
import grillJson from '../../../content/incidents/grill-incident.json';
import { Batch } from '../src/render/batch';
import { buildShops } from '../src/render/shopKit';
import { EMPTY_CANS } from '../src/render/trailerKit';

/** The grill call's yard is dressed from the level file, and costs only a few draws of its own. */
const KINDS = ['smoker', 'noticeboard', 'yardline', 'cooler', 'lawnchair'];
beforeAll(() => {
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (o, k) => (k in o ? o[k as string] : k === 'measureText' ? () => ({ width: 10 }) : () => {}),
    set: (o, k, v) => ((o[k as string] = v), true),
  });
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) });
});
const level = loadLevel(hoodJson);
const court = (level.landmarks ?? []).filter(
  (l) => KINDS.includes(l.kind) || (l.kind === 'trailer' && l.text),
);
const build = (landmarks: typeof court) => {
  const root = new THREE.Group();
  const b = new Batch();
  const view = buildShops({ ...level, buildings: [], landmarks }, root, b);
  b.flush(root, true);
  return { root, view };
};

test('every piece of the yard is in the town', () => {
  for (const k of KINDS)
    expect(
      court.some((l) => l.kind === k),
      k,
    ).toBe(true);
  expect(
    court
      .filter((l) => l.kind === 'trailer')
      .map((l) => l.text)
      .sort(),
  ).toEqual(['1', '2', '3', '4']);
});

test('the whole yard costs at most eight draws and 15,000 triangles', () => {
  const { root } = build(court);
  const meshes = root.children as THREE.Mesh[];
  expect(meshes.length).toBeLessThanOrEqual(8);
  let tris = 0;
  for (const m of meshes)
    if (m.isMesh) tris += (m.geometry.index ?? m.geometry.attributes.position!).count / 3;
  expect(tris).toBeGreaterThan(1000);
  expect(tris).toBeLessThan(15_000);
});

test('the smoker as drawn fits the boxes that stop people and bullets, and its lid is on its hinge', () => {
  const at = court.find((l) => l.kind === 'smoker')!.at!;
  const { root } = build(court.filter((l) => l.kind === 'smoker'));
  const s = level.solids.find((b) => at.x > b.minX && at.x < b.maxX && at.z > b.minZ && at.z < b.maxZ)!;
  const boxes = level.colliders.filter(
    (c) => c.tag === 'prop' && Math.abs(c.center.x - at.x) < 0.5 && Math.abs(c.center.z - at.z) < 0.5,
  );
  expect(boxes.length).toBe(2);
  const top = Math.max(...boxes.map((c) => c.center.y + c.half.y));
  const drawn = new THREE.Box3();
  let hinge = false;
  for (const m of root.children as THREE.Mesh[]) {
    if (!m.isMesh || !m.geometry.attributes.color) continue;
    const p = m.geometry.attributes.position!;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      // The chimney is thin enough to miss.
      if (z < at.z + 0.69) drawn.expandByPoint(new THREE.Vector3(x, y, z));
      if (Math.hypot(x - (at.x - 0.38), y - 0.85) < 0.02 && Math.abs(z - at.z) > 0.6) hinge = true;
      // Above the brisket the smoker is open: only the flag is there.
      if (y > 1.2 && y < 1.5 && Math.abs(z - at.z) < 0.68 && x > at.x - 0.15)
        expect(x).toBeCloseTo(at.x + 0.17, 1);
    }
  }
  expect(hinge, 'the lid meets the rim').toBe(true);
  expect(drawn.min.x).toBeGreaterThan(s.minX - 0.1);
  expect(drawn.max.x).toBeLessThan(s.maxX + 0.05);
  expect(drawn.min.z).toBeGreaterThan(s.minZ - 0.05);
  expect(drawn.max.z).toBeLessThan(s.maxZ + 0.05);
  expect(drawn.max.y).toBeLessThan(top + 0.1);
});

test('the smoke drifts up and never adds anything to the scene', () => {
  const { root, view } = build(court);
  const smoke = root.getObjectByName('grillSmoke') as THREE.Points;
  const n = root.children.length;
  const y = () => smoke.geometry.attributes.position!.getY(1);
  view.update(1);
  const a = y();
  view.update(1.5);
  expect(y()).toBeGreaterThan(a);
  for (let t = 0; t < 300; t++) view.update(t);
  expect(root.children.length).toBe(n);
});

test('the empties on the ground match the count in the call', () => {
  expect(EMPTY_CANS).toBe(11);
  expect(JSON.stringify(grillJson)).toContain('eleven empty cans');
});
