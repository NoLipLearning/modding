import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createCutaway } from '../src/video/cutaway';

/** Walls, crates, a big ball of many triangles and a row of copies, all over the place. */
function town() {
  const root = new THREE.Group();
  let n = 5;
  const dice = () => (n = (n * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 120; i++) {
    const g = i % 6 === 0 ? new THREE.SphereGeometry(2, 40, 30) : new THREE.BoxGeometry(1 + dice() * 4, 0.5 + dice() * 5, 0.3); // prettier-ignore
    const m = new THREE.Mesh(i % 9 ? g : g.toNonIndexed(), new THREE.MeshBasicMaterial());
    m.position.set(dice() * 30 - 15, dice() * 3, dice() * 30 - 15);
    m.rotation.set(0, dice() * 6, dice() * 0.3);
    m.scale.setScalar(0.6 + dice());
    root.add(m);
  }
  const row = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 3, 0.5), new THREE.MeshBasicMaterial(), 9);
  for (let i = 0; i < 9; i++) row.setMatrixAt(i, new THREE.Matrix4().makeTranslation(i - 4, 1.5, 6));
  root.add(row);
  root.updateMatrixWorld();
  return root;
}
const gone = (root: THREE.Object3D) => root.children.flatMap((o, i) => (o.visible ? [] : [i]));

/** The long way: every triangle of everything, for every sight line. */
function byHand(root: THREE.Object3D, cam: THREE.Vector3, targets: THREE.Vector3[]): number[] {
  const out = new Set<number>();
  for (const t of targets)
    for (const [a, b] of [
      [cam, t],
      [t, cam],
    ] as const) {
      // prettier-ignore
      const ray = new THREE.Raycaster(a, b.clone().sub(a).normalize(), 0, a.distanceTo(b));
      for (const { object } of ray.intersectObject(root, true)) {
        const g = (object as THREE.Mesh).geometry;
        g.computeBoundingBox();
        const box = g.boundingBox!.clone().applyMatrix4(object.matrixWorld);
        if (box.max.y - box.min.y > 1.9 || box.min.y > 1.9) out.add(root.children.indexOf(object));
      }
    }
  return [...out].sort((a, b) => a - b);
}

describe('the cutaway of the 3D reconstruction', () => {
  it('hides exactly what stands in the way, and brings it back', () => {
    const root = town();
    const cut = createCutaway(root);
    const targets = [0, 1, 2, 3].map((i) => new THREE.Vector3(i - 1.5, 0.4 + i * 0.4, 0));
    let most = 0;
    for (let i = 0; i < 12; i++) {
      const cam = new THREE.Vector3(Math.sin(i / 2) * 14, 1 + i * 0.4, Math.cos(i / 2) * 14);
      const want = byHand(root, cam, targets);
      cut.clear(cam, targets);
      expect(gone(root)).toEqual(want);
      most = Math.max(most, want.length);
      cut.restore();
      expect(gone(root)).toEqual([]);
      cut.again();
      expect(gone(root)).toEqual(want);
      cut.restore();
    }
    expect(most).toBeGreaterThan(8);
  });

  it('does not go through all the triangles of a big shape', () => {
    const big = new THREE.Mesh(new THREE.PlaneGeometry(400, 400, 200, 200), new THREE.MeshBasicMaterial());
    const root = new THREE.Group().add(big);
    let read = 0;
    const cut = createCutaway(root);
    const [cam, him] = [new THREE.Vector3(1.3, 1.2, 9), new THREE.Vector3(1.3, 1.2, -1)];
    cut.clear(cam, [him]);
    expect(gone(root)).toEqual([0]);
    cut.restore();
    const at = big.geometry.index!;
    const getX = at.getX.bind(at);
    at.getX = (i) => (read++, getX(i));
    cut.clear(cam, [him]);
    expect(gone(root)).toEqual([0]);
    expect(read).toBeLessThan(at.count / 50);
    expect(big.geometry.drawRange).toEqual({ start: 0, count: Infinity });
  });
});
