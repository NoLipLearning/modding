import { expect, test, vi } from 'vitest';
import * as THREE from 'three';
import { createBloodSplats } from '../src/render/bloodSplats';
import { createGore } from '../src/render/gore';
import type { HumanView } from '../src/render/humanView';
vi.mock('../src/render/impacts', () => ({
  createImpacts: () => ({ count: () => 0, reset: () => {}, update: () => {} }),
}));

/**
 * Horde mode got laggier every wave (Eric, Dec 19): every blood splash on the ground was a mesh of
 * its own, so each wave added hundreds of draw calls. Splashes are instanced now: the scene holds the
 * same few meshes after a thousand splashes as after one.
 */
const shapes = () => [0, 1, 2, 3].map(() => new THREE.CircleGeometry(1, 8));

test('a thousand splashes cost the same draw calls as one', () => {
  for (const comic of [false, true]) {
    const scene = new THREE.Scene();
    const mat = new THREE.MeshBasicMaterial();
    const s = createBloodSplats(scene, {
      max: 240,
      blobs: shapes(),
      streak: new THREE.CircleGeometry(1, 8),
      blood: mat,
      ...(comic ? { comic: { ink: mat, shine: mat, disc: new THREE.CircleGeometry(1, 6) } } : {}),
    });
    const meshes = scene.children.length;
    expect(meshes).toBe(comic ? 11 : 5);
    s.add(0, 0, 0.1);
    for (let i = 0; i < 1000; i++) s.add(i * 0.01, 0, 0.1, i % 3 ? undefined : 1, 1.5);
    expect(scene.children.length).toBe(meshes);
    expect(s.count()).toBe(240);
    // Each slot is drawn by exactly one shape (a reused slot is cleared from its old shape).
    const shown = (i: number) =>
      s.meshes().filter((m) => {
        const k = new THREE.Matrix4();
        m.getMatrixAt(i, k);
        return k.determinant() !== 0 && m.material === mat && m.geometry.attributes.position!.count !== 7;
      }).length;
    if (!comic) for (let i = 0; i < 240; i++) expect(shown(i)).toBe(1);
    s.reset();
    expect(s.count()).toBe(0);
    for (const m of s.meshes())
      for (let i = 0; i < 240; i++) {
        const k = new THREE.Matrix4();
        m.getMatrixAt(i, k);
        expect(k.determinant()).toBe(0);
      }
  }
});

test('taser wires are freed on the graphics card when they go', () => {
  const scene = new THREE.Scene();
  const gore = createGore(scene, () => 1);
  const base = scene.children.length;
  const geo = vi.spyOn(THREE.BufferGeometry.prototype, 'dispose');
  const mat = vi.spyOn(THREE.Material.prototype, 'dispose');
  const who = { root: new THREE.Group() } as HumanView;
  for (let i = 0; i < 30; i++) {
    gore.applyEvent(
      { type: 'taser', t: i, hit: true, a: { x: 0, y: 1.5, z: 0 }, b: { x: 0, y: 1, z: 3 } },
      who,
      true,
    );
    gore.update(4);
  }
  // Two wires a shot, each gone and freed after its few seconds.
  expect(scene.children.length).toBe(base);
  expect(geo.mock.calls.length).toBeGreaterThanOrEqual(60);
  expect(mat.mock.calls.length).toBeGreaterThanOrEqual(60);
  geo.mockRestore();
  mat.mockRestore();
});
