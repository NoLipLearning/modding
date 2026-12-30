import * as THREE from 'three';
import { groundY } from './terrain';
import { toonUnique } from './style';
import { rng } from './sculpt/sdf';
import { elsewhere } from './elsewhere';

/** Chips (and glass shards) kept in the world; the oldest are reused. */
const MAXCHIPS = 480;
const MAXPUFFS = 48;
const REST_Y = 0.014;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);

export type ThrowOpts = {
  /** Outward speed of the burst, m/s. */
  speed: number;
  /** Chip size multiplier. */
  size: number;
  /** Flat slivers instead of chunks (glass). */
  flat?: boolean;
  /** For the Unity version: what was hit, and the six corners (x, y, z) of a window that comes down whole. */
  what?: string;
  pane?: number[];
};

export type Chips = {
  /**
   * Flings `n` chips out of `from` along the surface normal `n`. Colours are picked from `colours`.
   * All randomness comes from `seed`; with `fly` false (seeking) they are placed where they land.
   */
  throw(
    from: THREE.Vector3Like,
    normal: THREE.Vector3Like,
    n: number,
    seed: number,
    colours: readonly number[],
    fly: boolean,
    o: ThrowOpts,
  ): void;
  /** A rising, spreading puff of dust that thins out and is gone. */
  puff(from: THREE.Vector3Like, normal: THREE.Vector3Like, n: number, seed: number, colour: number): void;
  update(dt: number): void;
  reset(): void;
  count(): number;
  /** Only in the Unity version: blood thrown out of `from`, in place of the dots of gore.ts. */
  blood?(from: THREE.Vector3Like, way: THREE.Vector3Like, n: number, speed: number, seed: number): void;
  /** Where its drops came down since the last call, which way that side looks, how large a mark they leave, and how they flew. */
  landed?(): {
    x: number;
    y: number;
    z: number;
    n: THREE.Vector3Like;
    size: number;
    way: number;
    fast: number;
  }[];
};

/**
 * Chunky debris for bullet impacts: an instanced pool of tumbling shards that come to rest on the
 * ground, and a smaller pool of dust puffs. Both are built (and their shaders compiled) up front;
 * unused instances are collapsed to nothing.
 */
export function createChips(
  scene: THREE.Scene,
  boxes: () => readonly { center: THREE.Vector3Like; half: THREE.Vector3Like }[] = () => [],
): Chips {
  if (elsewhere.chips) return elsewhere.chips(boxes);
  const mesh = new THREE.InstancedMesh(
    new THREE.TetrahedronGeometry(0.03, 0),
    toonUnique({ roughness: 0.6, raw: true }),
    MAXCHIPS,
  );
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const white = new THREE.Color(1, 1, 1);
  for (let i = 0; i < MAXCHIPS; i++) {
    mesh.setMatrixAt(i, ZERO);
    mesh.setColorAt(i, white);
  }
  scene.add(mesh);
  const cp = new Float32Array(MAXCHIPS * 3);
  const cv = new Float32Array(MAXCHIPS * 3);
  const cr = new Float32Array(MAXCHIPS * 3);
  const cs = new Float32Array(MAXCHIPS * 3);
  const spin = new Float32Array(MAXCHIPS * 3);
  const flying = new Uint8Array(MAXCHIPS);
  let head = 0;
  let used = 0;
  let flyingCount = 0;
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const write = (i: number) => {
    _q.setFromEuler(_e.set(cr[i * 3]!, cr[i * 3 + 1]!, cr[i * 3 + 2]!));
    _m.compose(
      _p.set(cp[i * 3]!, cp[i * 3 + 1]!, cp[i * 3 + 2]!),
      _q,
      _s.set(cs[i * 3]!, cs[i * 3 + 1]!, cs[i * 3 + 2]!),
    );
    mesh.setMatrixAt(i, _m);
  };

  const puffMesh = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 0),
    toonUnique({ roughness: 1, raw: true }),
    MAXPUFFS,
  );
  puffMesh.frustumCulled = false;
  for (let i = 0; i < MAXPUFFS; i++) {
    puffMesh.setMatrixAt(i, ZERO);
    puffMesh.setColorAt(i, white);
  }
  scene.add(puffMesh);
  const pp = new Float32Array(MAXPUFFS * 3);
  const pv = new Float32Array(MAXPUFFS * 3);
  const pAge = new Float32Array(MAXPUFFS);
  const pLife = new Float32Array(MAXPUFFS);
  const pSize = new Float32Array(MAXPUFFS);
  const pSpin = new Float32Array(MAXPUFFS);
  let puffHead = 0;
  let puffsAlive = 0;

  const throwChips: Chips['throw'] = (from, normal, n, seed, colours, fly, o) => {
    const r = rng(seed);
    const c = new THREE.Color();
    for (let k = 0; k < n; k++) {
      const i = head++ % MAXCHIPS;
      used = Math.min(MAXCHIPS, used + 1);
      if (flying[i]) flyingCount--;
      const speed = o.speed * (0.35 + r() * 0.9);
      // A cone round the normal, thrown a little upwards so the chips arc.
      const vx = normal.x * speed + (r() - 0.5) * o.speed * 0.9;
      const vy = normal.y * speed + (r() - 0.2) * o.speed * 0.9 + 0.5;
      const vz = normal.z * speed + (r() - 0.5) * o.speed * 0.9;
      const x0 = from.x + (r() - 0.5) * 0.05;
      const floor = groundY(from.x, from.z) + REST_Y;
      const y0 = Math.max(floor, from.y + (r() - 0.5) * 0.05);
      const z0 = from.z + (r() - 0.5) * 0.05;
      const sc = (0.55 + r() * 1.35) * o.size;
      cs[i * 3] = sc;
      cs[i * 3 + 1] = o.flat ? sc * 0.22 : sc * (0.6 + r() * 0.5);
      cs[i * 3 + 2] = o.flat ? sc * 1.1 : sc * (0.8 + r() * 0.6);
      cr[i * 3] = r() * 6.28;
      cr[i * 3 + 1] = r() * 6.28;
      cr[i * 3 + 2] = r() * 6.28;
      spin[i * 3] = (r() - 0.5) * 18;
      spin[i * 3 + 1] = (r() - 0.5) * 18;
      spin[i * 3 + 2] = (r() - 0.5) * 18;
      c.setHex(colours[Math.floor(r() * colours.length)]!);
      mesh.setColorAt(i, c.multiplyScalar(0.85 + r() * 0.3));
      if (fly) {
        cp[i * 3] = x0;
        cp[i * 3 + 1] = y0;
        cp[i * 3 + 2] = z0;
        cv[i * 3] = vx;
        cv[i * 3 + 1] = vy;
        cv[i * 3 + 2] = vz;
        flying[i] = 1;
        flyingCount++;
      } else {
        // Time to fall to the ground, and the drift on the way.
        const t = (vy + Math.sqrt(vy * vy + 19.6 * Math.max(0, y0 - floor))) / 9.8;
        cp[i * 3] = x0 + vx * t;
        cp[i * 3 + 1] = groundY(x0 + vx * t, z0 + vz * t) + REST_Y;
        cp[i * 3 + 2] = z0 + vz * t;
        flying[i] = 0;
      }
      write(i);
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  };

  return {
    throw: throwChips,
    puff(from, normal, n, seed, colour) {
      const r = rng(seed);
      const c = new THREE.Color(colour);
      for (let k = 0; k < n; k++) {
        const i = puffHead++ % MAXPUFFS;
        if (pLife[i]! <= 0) puffsAlive++;
        pp[i * 3] = from.x + normal.x * 0.04 + (r() - 0.5) * 0.08;
        pp[i * 3 + 1] = from.y + normal.y * 0.04 + (r() - 0.5) * 0.08;
        pp[i * 3 + 2] = from.z + normal.z * 0.04 + (r() - 0.5) * 0.08;
        const s = 0.5 + r() * 0.9;
        pv[i * 3] = normal.x * s + (r() - 0.5) * 0.7;
        pv[i * 3 + 1] = normal.y * s + 0.35 + r() * 0.5;
        pv[i * 3 + 2] = normal.z * s + (r() - 0.5) * 0.7;
        pAge[i] = 0;
        pLife[i] = 0.55 + r() * 0.45;
        pSize[i] = 0.08 + r() * 0.08;
        pSpin[i] = r() * 6.28;
        puffMesh.setColorAt(i, c.clone().multiplyScalar(0.9 + r() * 0.2));
      }
      if (puffMesh.instanceColor) puffMesh.instanceColor.needsUpdate = true;
    },
    update(dt) {
      if (dt <= 0) return;
      if (flyingCount > 0) {
        for (let i = 0; i < used; i++) {
          if (!flying[i]) continue;
          cv[i * 3 + 1]! -= 9.8 * dt;
          cp[i * 3]! += cv[i * 3]! * dt;
          cp[i * 3 + 1]! += cv[i * 3 + 1]! * dt;
          cp[i * 3 + 2]! += cv[i * 3 + 2]! * dt;
          cr[i * 3]! += spin[i * 3]! * dt;
          cr[i * 3 + 1]! += spin[i * 3 + 1]! * dt;
          cr[i * 3 + 2]! += spin[i * 3 + 2]! * dt;
          const floor = groundY(cp[i * 3]!, cp[i * 3 + 2]!) + REST_Y;
          if (cp[i * 3 + 1]! <= floor && cv[i * 3 + 1]! < 0) {
            cp[i * 3 + 1] = floor;
            flying[i] = 0;
            flyingCount--;
          }
          write(i);
        }
        mesh.instanceMatrix.needsUpdate = true;
      }
      if (puffsAlive > 0) {
        for (let i = 0; i < MAXPUFFS; i++) {
          if (pLife[i]! <= 0) continue;
          pAge[i]! += dt;
          const u = pAge[i]! / pLife[i]!;
          if (u >= 1) {
            pLife[i] = 0;
            puffsAlive--;
            puffMesh.setMatrixAt(i, ZERO);
            continue;
          }
          const drag = Math.max(0, 1 - 3 * dt);
          pv[i * 3]! *= drag;
          pv[i * 3 + 1]! *= drag;
          pv[i * 3 + 2]! *= drag;
          pp[i * 3]! += pv[i * 3]! * dt;
          pp[i * 3 + 1]! += pv[i * 3 + 1]! * dt;
          pp[i * 3 + 2]! += pv[i * 3 + 2]! * dt;
          // Swells fast, then thins away.
          const s = pSize[i]! * (0.4 + 0.9 * (1 - (1 - u) * (1 - u))) * (1 - u * u * u);
          _q.setFromEuler(_e.set(pSpin[i]!, pSpin[i]! * 0.7, 0));
          _m.compose(_p.set(pp[i * 3]!, pp[i * 3 + 1]!, pp[i * 3 + 2]!), _q, _s.set(s, s * 0.85, s));
          puffMesh.setMatrixAt(i, _m);
        }
        puffMesh.instanceMatrix.needsUpdate = true;
      }
    },
    reset() {
      for (let i = 0; i < used; i++) mesh.setMatrixAt(i, ZERO);
      mesh.instanceMatrix.needsUpdate = true;
      head = 0;
      used = 0;
      flyingCount = 0;
      flying.fill(0);
      for (let i = 0; i < MAXPUFFS; i++) puffMesh.setMatrixAt(i, ZERO);
      puffMesh.instanceMatrix.needsUpdate = true;
      pLife.fill(0);
      puffsAlive = 0;
      puffHead = 0;
    },
    count: () => used,
  };
}
