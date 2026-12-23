import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { expect, test } from 'vitest';
import { Batch, FAR, TILE } from '../src/render/batch';
import { createBloodSplats } from '../src/render/bloodSplats';
import { toon } from '../src/render/style';

/** Triangles drawn from `x`, picking near or far copies the way the renderer does. */
function drawn(root: THREE.Object3D, x: number): number {
  const cam = new THREE.PerspectiveCamera();
  cam.position.set(x, 1.4, 0);
  root.updateMatrixWorld(true);
  cam.updateMatrixWorld(true);
  root.traverse((o) => {
    if (o instanceof THREE.LOD) o.update(cam);
  });
  let n = 0;
  root.traverseVisible((o) => {
    if (o instanceof THREE.Mesh) n += (o.geometry as THREE.BufferGeometry).getAttribute('position').count / 3;
  });
  return n;
}

/** Two shops full of small rounded goods, far apart. */
function town(): THREE.Group {
  const b = new Batch();
  const geo = new RoundedBoxGeometry(0.3, 0.2, 0.2, 1, 0.02);
  for (const at of [10, 10 + TILE * 4])
    for (let i = 0; i < 100; i++) b.add(toon(0xaa3322), geo, at + (i % 10), i * 0.02, 3);
  const root = new THREE.Group();
  b.flush(root, true);
  return root;
}

test('rounded boxes far away are drawn square, near ones in full', () => {
  const root = town();
  const [near, far] = [100 * 108, 100 * 12];
  expect(drawn(root, 14)).toBe(near + far);
  expect(drawn(root, -FAR * 3)).toBe(far * 2);
});

test('the far copy stands exactly where the near one does', () => {
  const root = town();
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!(o instanceof THREE.LOD)) return;
    const [a, b] = o.levels.map((l) => new THREE.Box3().setFromObject(l.object));
    expect(a!.min.distanceTo(b!.min)).toBeLessThan(1e-3);
    expect(a!.max.distanceTo(b!.max)).toBeLessThan(1e-3);
  });
});

test('a wall the incident video hides stays hidden when the near and far copies are picked', () => {
  const root = town();
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) o.visible = false;
  });
  expect(drawn(root, 14)).toBe(0);
});

test('a clean street draws no blood, and one splash draws one', () => {
  const mat = new THREE.MeshBasicMaterial();
  const s = createBloodSplats(new THREE.Scene(), {
    max: 240,
    blobs: [new THREE.CircleGeometry(1, 8)],
    streak: new THREE.CircleGeometry(1, 8),
    blood: mat,
  });
  const total = () => s.meshes().reduce((n, m) => n + m.count, 0);
  expect(total()).toBe(0);
  s.add(0, 0, 0.1);
  expect(total()).toBe(1);
  s.reset();
  expect(total()).toBe(0);
});
