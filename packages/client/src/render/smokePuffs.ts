import { viewPass } from './viewPass';
const microFX = viewPass('microFX', 512);
import * as THREE from 'three';
import { elsewhere } from './elsewhere';
import { toonUnique } from './style';
import { wetAt, type Cut } from './waterCuts';

/**
 * Smoke and steam as fat cartoon puffs that rise, swell, drift and hang about. Solid ones:
 * you see round them, not through them, and they get the same ink line as everything else. They are
 * lit like everything else too (white steam does not glow at night) and there are never more than `max`.
 */
export type Puffs = {
  mesh: THREE.InstancedMesh;
  add(
    x: number,
    y: number,
    z: number,
    o: { up?: number; vx?: number; vz?: number; r?: number; grow?: number; life?: number; color?: number },
  ): void;
  /** `cuts`: water that blows them apart. `eye`: where it is seen from. A puff that would swallow the camera shrinks out of its way. */
  update(dt: number, eye?: { x: number; y: number; z: number }, cuts?: readonly Cut[]): void;
  clear(): void;
  count(): number;
};

/** One puff: a handful of balls run together, like a cloud in a comic. About a metre across the middle. */
export function cloud(): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const balls = [
    [0, 0, 0, 0.66],
    [0.52, -0.08, 0.12, 0.44],
    [-0.5, -0.02, 0.2, 0.46],
    [0.08, -0.12, -0.52, 0.46],
    [-0.12, 0.42, -0.08, 0.46],
    [0.26, 0.24, 0.42, 0.4],
    [-0.16, -0.3, 0.44, 0.4],
  ] as const;
  for (const [x, y, z, r] of balls) {
    const p = new THREE.IcosahedronGeometry(1, 1).attributes.position!;
    for (let i = 0; i < p.count; i++) {
      pos.push(x + p.getX(i) * r, y + p.getY(i) * r, z + p.getZ(i) * r);
      nor.push(p.getX(i), p.getY(i), p.getZ(i));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

export function createPuffs(max: number, tyres = false): Puffs {
  if (elsewhere.puffs) return elsewhere.puffs(max);
  // Per puff: x y z vx vy vz r0 r1 age life.
  const W = 10;
  const a = new Float32Array(max * W);
  const tint = new Float32Array(max * 3);
  let n = 0;
  const mat = toonUnique({ color: 0xffffff, raw: true, smooth: true, emissive: 0x2c2e32 });
  const mesh = new THREE.InstancedMesh(cloud(), mat, max);
  mesh.name = 'smokePuffs';
  mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
  mesh.frustumCulled = false;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.visible = false;
  mesh.count = 0;
  const m4 = new THREE.Matrix4();
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const c = new THREE.Color();
  return {
    mesh,
    add(x, y, z, { up = 0.6, vx = 0, vz = 0, r = 0.25, grow = 1.4, life = 6, color = 0xd8dadc }) {
      if (n >= max) return;
      a.set([x, y, z, vx, up, vz, r, grow, 0, life], n * W);
      c.set(color).toArray(tint, n * 3);
      n++;
    },
    update(dt, eye, cuts = []) {
      for (let i = 0; i < n; i++) {
        const o = i * W;
        a[o + 8]! += dt;
        if (cuts.length && dt > 0) {
          const wet = wetAt(cuts, a[o]!, a[o + 1]!, a[o + 2]!, 2.1);
          if (wet.k > 0) {
            // Shouldered out of the way, and gone sooner for it.
            a[o + 3]! += wet.x * wet.k * 26 * dt;
            a[o + 5]! += wet.z * wet.k * 26 * dt;
            a[o + 8]! = Math.max(a[o + 8]!, Math.min(a[o + 9]! * 0.8, a[o + 8]! + wet.k * 14 * dt));
          }
        }
        if (a[o + 8]! >= a[o + 9]!) {
          n--;
          a.copyWithin(o, n * W, n * W + W);
          tint.copyWithin(i * 3, n * 3, n * 3 + 3);
          i--;
          continue;
        }
        if (tyres && microFX) continue;
        // It loses its push quickly and then only drifts.
        const slow = Math.exp(-0.9 * dt);
        for (let k = 0; k < 3; k++) {
          a[o + k]! += a[o + 3 + k]! * dt;
          a[o + 3 + k]! *= slow;
        }
        a[o]! += 0.18 * dt;
        a[o + 1]! += 0.05 * dt;
      }
      if (tyres && microFX && n) {
        const d = microFX.data;
        d[0] = n;
        d[1] = dt;
        d.set(a, 2);
        microFX.run(4, 2 + n * W, 2 + n * W);
        for (let j = 0; j < n * W; j++) a[j] = d[j + 2]!;
      }
      mesh.visible = n > 0;
      mesh.count = n;
      if (!n) return;
      for (let i = 0; i < n; i++) {
        const o = i * W;
        const k = a[o + 8]! / a[o + 9]!;
        // Swells fast, hangs, then shrinks away to nothing instead of fading (one material for all).
        const r =
          (a[o + 6]! + (a[o + 7]! - a[o + 6]!) * (1 - (1 - k) ** 2.5)) *
          Math.min(1, (1 - k) * 3.2) *
          Math.min(1, k * 14);
        const off = eye ? Math.hypot(a[o]! - eye.x, a[o + 1]! - eye.y, a[o + 2]! - eye.z) : 9;
        const room = Math.min(1, Math.max(0, off - 1.3) / (r * 2.4 + 0.3));
        // Each turned its own way (its size to come is as good a number as any), and rolling slowly.
        q.setFromAxisAngle(UP, a[o + 7]! * 97 + a[o + 8]! * 0.25);
        m4.compose(p.set(a[o]!, a[o + 1]!, a[o + 2]!), q, s.set(r * room, r * 0.86 * room, r * room));
        mesh.setMatrixAt(i, m4);
      }
      (mesh.instanceColor!.array as Float32Array).set(tint.subarray(0, n * 3));
      mesh.instanceColor!.needsUpdate = true;
      mesh.instanceMatrix.needsUpdate = true;
    },
    clear() {
      n = 0;
      mesh.count = 0;
      mesh.visible = false;
    },
    count: () => n,
  };
}
