import { expect, it, vi } from 'vitest';
import * as T from 'three';
import { probe } from '../src/render/impacts';
import { impactHits } from '../src/render/impactBounds';
it('limits triangle tests without changing moving wall hits', () => {
  const g = new T.PlaneGeometry(150, 100, 200, 100),
    wall = new T.Mesh(g, new T.MeshBasicMaterial());
  const dir = new T.Vector3(0, 0, -1),
    p = new T.Vector3(0.1, 0.2, 0);
  expect(probe(wall, p, dir)?.point.z).toBe(0);
  const spy = vi.spyOn(T.Ray.prototype, 'intersectTriangle');
  try {
    for (let i = 0; i < 30; i++) {
      wall.position.z = i * 0.01;
      wall.updateMatrixWorld();
      p.x = i - 15.13;
      expect(probe(wall, p, dir)?.point.z).toBeCloseTo(wall.position.z);
    }
    console.log('30 shots', spy.mock.calls.length);
    expect(spy.mock.calls.length).toBeLessThan(120000);
  } finally {
    spy.mockRestore();
  }
  expect(g.drawRange).toEqual({ start: 0, count: Infinity });
  g.setDrawRange(0, 3);
  expect(probe(wall, p, dir)).toBeNull();
});
it('matches Three on 300 rays including geometry edits', () => {
  const geometry = new T.SphereGeometry(2, 96, 48);
  const wall: T.Mesh = new T.Mesh(geometry, new T.MeshBasicMaterial({ side: T.DoubleSide }));
  const ray = new T.Raycaster();
  ray.far = 0.8;
  const simplify = (hits: T.Intersection[]) =>
    hits.map((h) => [h.faceIndex, h.distance, ...h.point.toArray()]);
  for (let i = 0; i < 300; i++) {
    if (i === 100) {
      geometry.translate(0.3, 0.2, 0);
      geometry.computeBoundingSphere();
    }
    if (i === 200) wall.geometry = geometry.toNonIndexed();
    wall.rotation.set(i * 0.02, i * 0.001, 0);
    wall.scale.set(0.9, 1.1, 1);
    wall.updateMatrixWorld();
    ray.set(new T.Vector3(Math.sin(i) * 1.4, Math.cos(i * 0.4), 2.3), new T.Vector3(0, 0, -1));
    expect(simplify(impactHits([wall], ray))).toEqual(simplify(ray.intersectObject(wall, false)));
  }
});
it('times warm bursts', () => {
  const wall = new T.Mesh(new T.PlaneGeometry(150, 100, 200, 100), new T.MeshBasicMaterial());
  const ray = new T.Raycaster();
  ray.far = 0.8;
  const meshes = [wall];
  function burst(fast: boolean) {
    const start = performance.now();
    let n = 0;
    for (let j = 0; j < 30; j++) {
      ray.set(new T.Vector3(j - 15.13, (j % 5) + 0.2, 0.5), new T.Vector3(0, 0, -1));
      n += (fast ? impactHits(meshes, ray) : ray.intersectObjects(meshes, false)).length;
    }
    const ms = performance.now() - start;
    expect(n).toBe(30);
    return ms;
  }
  burst(false);
  burst(true);
  const full: number[] = [],
    bounded: number[] = [];
  for (let i = 0; i < 7; i++) {
    if (i % 2) bounded.push(burst(true));
    full.push(burst(false));
    if (!(i % 2)) bounded.push(burst(true));
  }
  const median = (v: number[]) => v.sort((a, b) => a - b)[3]!.toFixed(2);
  console.log('Median ms per warm 30-shot burst, full vs bounded', median(full), median(bounded));
});
