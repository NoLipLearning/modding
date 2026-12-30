import { viewPass } from './viewPass';
const ground = viewPass('ground', 4801);
import * as THREE from 'three';
import { groundY, layOnHill } from './terrain';

/**
 * The blood trail behind a wounded person on the move. The rules say where each drop falls (a
 * `drip` event), so both co-op players and the replay see the same trail; this only draws them.
 * One instanced mesh, so a long trail costs one draw call.
 */
export const TRAIL_MAX = 400;

export type BloodTrail = {
  /** Draws drop number `n` (from the event) at a place on the ground, `size` metres across. */
  drop(x: number, z: number, size: number, n: number): void;
  reset(): void;
  count(): number;
};

export function createBloodTrail(
  scene: THREE.Scene,
  blob: THREE.BufferGeometry,
  material: THREE.Material,
  amount: () => number,
): BloodTrail {
  const mesh = new THREE.InstancedMesh(blob, material, TRAIL_MAX);
  mesh.count = 0;
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  scene.add(mesh);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
  const spin = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 0, 1);
  let used = 0;
  return {
    drop(x, z, size, n) {
      if (amount() === 0) return;
      const i = used % TRAIL_MAX;
      used++;
      // Turned and stretched by the drop's number, so the same trail always looks the same.
      if (ground) {
        ground.data.set([n, size, amount()]);
        ground.run(2, 3, 4);
      }
      spin.setFromAxisAngle(up, ground?.data[0] ?? n * 2.399);
      layOnHill(q.copy(flat).multiply(spin), x, z);
      const s = ground?.data[1] ?? size * (amount() > 0.5 ? 1 : 0.7);
      m.compose(
        new THREE.Vector3(x, groundY(x, z) + (ground?.data[3] ?? 0.009 + (n % 5) * 0.0006), z),
        q,
        new THREE.Vector3(ground?.data[2] ?? s * (1 + (n % 3) * 0.25), s, 1),
      );
      mesh.setMatrixAt(i, m);
      mesh.count = Math.min(used, TRAIL_MAX);
      mesh.instanceMatrix.needsUpdate = true;
    },
    reset() {
      used = 0;
      mesh.count = 0;
    },
    count() {
      return mesh.count;
    },
  };
}

export type Pool = { m: THREE.Mesh; r: number; max: number; age?: number; rate: number };
/** Where a body was wounded (the exit side), on the limb it is stuck to. */
export type WoundSpot = { pivot: THREE.Object3D; local: THREE.Vector3 };
const spot = new THREE.Vector3();

/**
 * Starts a pool that grows from under the lowest wound near the body (or from `x`, `z` when there
 * is none), faster and wider the more the person is bleeding.
 */
export function startPool(
  scene: THREE.Scene,
  circle: THREE.BufferGeometry,
  material: THREE.Material,
  wounds: readonly WoundSpot[],
  layer: number,
  x: number,
  z: number,
  max: number,
  bleed: number,
  amount: number,
  reuse?: THREE.Mesh,
): Pool {
  const originX = x,
    originZ = z;
  let low = 0.6 + groundY(x, z);
  for (const w of wounds) {
    w.pivot.updateWorldMatrix(true, false);
    w.pivot.localToWorld(spot.copy(w.local));
    if (spot.y < low && Math.hypot(spot.x - originX, spot.z - originZ) < 1.3) {
      low = spot.y;
      x = spot.x;
      z = spot.z;
    }
  }
  const m = reuse ?? new THREE.Mesh(circle, material);
  m.rotation.x = -Math.PI / 2;
  // Vary the silhouette without a new geometry or an ever higher stack of decals.
  m.rotation.z = (x * 7.17 + z * 3.1) % (Math.PI * 2);
  layOnHill(m.quaternion, x, z);
  m.position.set(x, groundY(x, z) + 0.011 + (layer % 8) * 0.0005, z);
  m.scale.setScalar(0.05);
  if (!reuse) scene.add(m);
  if (ground) {
    ground.data.set([bleed, max, amount]);
    const a = ground.run(1, 3, 2);
    return { m, r: 0.05, max: a[0]!, rate: a[1]!, age: 0 };
  }
  const k = Math.min(3, Math.max(0.4, bleed));
  return { m, r: 0.05, max: max * (0.8 + 0.12 * k) * (amount > 0.5 ? 1 : 0.5), rate: 0.025 + 0.025 * k };
}

// One shared silhouette. Periodic offsets close the rim at the seam and are stable on replay.
export function poolOutline() {
  const g = new THREE.CircleGeometry(1, 64);
  const p = g.getAttribute('position');
  if (ground) {
    const data = ground.run(0, 1, 130);
    for (let i = 1; i < p.count; i++) p.setXY(i, data[i * 2 - 2]!, data[i * 2 - 1]!);
  } else
    for (let i = 1; i < p.count; i++) {
      const t = ((i - 1) * Math.PI * 2) / 64;
      const r =
        0.95 +
        0.08 * Math.sin(3 * t) +
        0.052 * Math.cos(5 * t) +
        0.035 * Math.sin(9 * t) +
        0.022 * Math.cos(14 * t);
      p.setXY(i, Math.cos(t) * r * 1.09, Math.sin(t) * r * 0.91);
    }
  g.computeBoundingSphere();
  return g;
}
