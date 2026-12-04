import * as THREE from 'three';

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
      spin.setFromAxisAngle(up, n * 2.399);
      q.copy(flat).multiply(spin);
      const s = size * (amount() > 0.5 ? 1 : 0.7);
      m.compose(
        new THREE.Vector3(x, 0.009 + (n % 5) * 0.0006, z),
        q,
        new THREE.Vector3(s * (1 + (n % 3) * 0.25), s, 1),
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

export type Pool = { m: THREE.Mesh; r: number; max: number; rate: number };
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
): Pool {
  let low = 0.6;
  for (const w of wounds) {
    w.pivot.updateWorldMatrix(true, false);
    w.pivot.localToWorld(spot.copy(w.local));
    if (spot.y < low && Math.hypot(spot.x - x, spot.z - z) < 1.3) {
      low = spot.y;
      x = spot.x;
      z = spot.z;
    }
  }
  const m = new THREE.Mesh(circle, material);
  m.rotation.x = -Math.PI / 2;
  m.position.set(x, 0.011 + layer * 0.001, z);
  m.scale.setScalar(0.05);
  scene.add(m);
  const k = Math.min(3, Math.max(0.4, bleed));
  return { m, r: 0.05, max: max * (0.8 + 0.12 * k) * (amount > 0.5 ? 1 : 0.5), rate: 0.025 + 0.025 * k };
}
