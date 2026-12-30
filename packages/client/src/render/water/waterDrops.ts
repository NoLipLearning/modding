import * as THREE from 'three';
import { GRAVITY } from '@ci/sim';
import { elsewhere } from '../elsewhere';
import { LIQUID, liquidMaterial } from '../liquid';

/**
 * Water in the air: drops that are thrown, fall under gravity on their own, and burst where they land.
 * A stream is just a lot of them close together, so when the nozzle swings the stream bends behind it
 * as a real one does. One draw however many there are, and never more than `max` of them.
 */
export type Drops = {
  mesh: THREE.InstancedMesh;
  /** Throws one: from, speed, how fat, how long until it hits something (or `null`: when it reaches the ground). */
  throw(x: number, y: number, z: number, vx: number, vy: number, vz: number, r: number, until?: number): void;
  /** A burst of small ones going up and out. */
  burst(x: number, y: number, z: number, n: number, speed: number, r?: number): void;
  /** `eye`: where it is seen from. One right in front of the camera is drawn small, not as a great blue melon. */
  update(dt: number, eye?: { x: number; y: number; z: number }): void;
  clear(): void;
  count(): number;
};

export function createDrops(
  max: number,
  /** Where a thrown drop (not one of a burst) ends up, and how fat it was. */
  landed: (x: number, y: number, z: number, r: number) => void = () => {},
): Drops {
  const cs = elsewhere.drops?.(max, landed);
  let salt = 1;
  const rnd = () => {
    salt = (salt * 16807) % 2147483647;
    return salt / 2147483647;
  };
  const burst =
    (put: (...v: number[]) => void): Drops['burst'] =>
    (x, y, z, count, speed, r = 0.03) => {
      for (let i = 0; i < count; i++) {
        const w = rnd() * Math.PI * 2;
        const out = speed * (0.25 + 0.75 * rnd());
        put(
          x,
          Math.max(0.03, y),
          z,
          Math.cos(w) * out,
          speed * (0.5 + rnd()),
          Math.sin(w) * out,
          r * (0.5 + rnd()),
          1.2,
          1,
        );
      }
    };
  if (cs)
    return {
      ...cs,
      throw: (x, y, z, vx, vy, vz, r, until = 9) => cs.put(x, y, z, vx, vy, vz, r, until, 0),
      burst: burst(cs.put),
    };
  // Per drop: x y z vx vy vz r, seconds left, 1 if it is only spray, age.
  const W = 10;
  const a = new Float32Array(max * W);
  let n = 0;
  const mat = liquidMaterial(LIQUID.water.air, true);
  const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 2), mat, max);
  mesh.name = 'waterDrops';
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.visible = false;
  mesh.count = 0;
  const put = (...v: number[]) => {
    if (n >= max) return;
    // The age is the last of them.
    a.fill(0, n * W, n * W + W);
    a.set(v, n * W);
    n++;
  };
  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const FWD = new THREE.Vector3(0, 0, 1);
  const drops: Drops = {
    mesh,
    throw: (x, y, z, vx, vy, vz, r, until = 9) => put(x, y, z, vx, vy, vz, r, until, 0, 0),
    burst: burst(put),
    update(dt, eye) {
      for (let i = 0; i < n; i++) {
        const o = i * W;
        a[o + 7]! -= dt;
        a[o + 9]! += dt;
        a[o + 4]! -= GRAVITY * dt;
        for (let k = 0; k < 3; k++) a[o + k]! += a[o + 3 + k]! * dt;
        if (a[o + 7]! > 0 && a[o + 1]! > 0) continue;
        const spray = a[o + 8]!;
        const [x, y, z, r] = [a[o]!, Math.max(0, a[o + 1]!), a[o + 2]!, a[o + 6]!];
        // The last one takes its place.
        n--;
        a.copyWithin(o, n * W, n * W + W);
        i--;
        if (!spray) landed(x, y, z, r);
      }
      mesh.visible = n > 0;
      mesh.count = n;
      if (!n) return;
      for (let i = 0; i < n; i++) {
        const o = i * W;
        dir.set(a[o + 3]!, a[o + 4]!, a[o + 5]!);
        const v = dir.length();
        q.setFromUnitVectors(FWD, v > 1e-3 ? dir.divideScalar(v) : FWD);
        // Thin and tight as it leaves, fatter as the air breaks it up.
        const off = eye ? Math.hypot(a[o]! - eye.x, a[o + 1]! - eye.y, a[o + 2]! - eye.z) : 9;
        const small = Math.min(1, 0.12 + off * 0.3);
        const r = small * a[o + 6]! * (a[o + 8] ? 1 : Math.min(1, 0.45 + a[o + 9]! * 1.1));
        // Drawn out along the way it is going, so a stream has no gaps in it.
        s.set(r, r, r + small * a[o + 6]! * v * Math.max(0.2, 0.34 - a[o + 9]! * 0.3));
        mesh.setMatrixAt(i, m4.compose(p.set(a[o]!, a[o + 1]!, a[o + 2]!), q, s));
      }
      mesh.instanceMatrix.needsUpdate = true;
    },
    clear() {
      n = 0;
      mesh.count = 0;
      mesh.visible = false;
    },
    count: () => n,
  };
  return drops;
}
