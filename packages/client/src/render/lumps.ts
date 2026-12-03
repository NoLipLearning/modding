import * as THREE from 'three';
import { toonUnique } from './style';
import { rng } from './sculpt/sdf';

/** Torn lumps kept on the ground (the oldest are reused). */
const MAXLUMPS = 400;
const LUMP_FLESH = [0x7a0a0a, 0x5a0404, 0x9a1414, 0x6a0808];
const LUMP_Y = 0.006;

export type Lumps = {
  /**
   * Throws `n` lumps out of `from` along `dir`. All randomness comes from `seed`, so a replay gives
   * the same lumps; with `fly` false (seeking) they are placed where they would have come to rest.
   * `area` is the clothing or skin colour of the part that was hit.
   */
  throw(
    from: THREE.Vector3Like,
    dir: THREE.Vector3Like,
    n: number,
    seed: number,
    area: number,
    fly: boolean,
  ): void;
  update(dt: number): void;
  reset(): void;
  count(): number;
};

/** Low-poly bits of flesh and clothing flung out of an exit wound; they stay where they land. */
export function createLumps(scene: THREE.Scene): Lumps {
  const lumpMesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.02, 0),
    toonUnique({ roughness: 0.45 }),
    MAXLUMPS,
  );
  lumpMesh.count = 0;
  lumpMesh.castShadow = true;
  lumpMesh.receiveShadow = true;
  lumpMesh.frustumCulled = false;
  lumpMesh.setColorAt(0, new THREE.Color(0));
  scene.add(lumpMesh);
  const lp = new Float32Array(MAXLUMPS * 3);
  const lv = new Float32Array(MAXLUMPS * 3);
  const lr = new Float32Array(MAXLUMPS * 3);
  const ls = new Float32Array(MAXLUMPS * 3);
  const spin = new Float32Array(MAXLUMPS * 3);
  const flying = new Uint8Array(MAXLUMPS);
  let lumpHead = 0;
  let lumpsUsed = 0;
  let flyingCount = 0;
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const writeLump = (i: number) => {
    _q.setFromEuler(_e.set(lr[i * 3]!, lr[i * 3 + 1]!, lr[i * 3 + 2]!));
    _m.compose(
      _p.set(lp[i * 3]!, lp[i * 3 + 1]!, lp[i * 3 + 2]!),
      _q,
      _s.set(ls[i * 3]!, ls[i * 3 + 1]!, ls[i * 3 + 2]!),
    );
    lumpMesh.setMatrixAt(i, _m);
  };
  /**
   * Throws `n` lumps out of `from` along `dir`. All randomness comes from `seed`, so a replay gives
   * the same lumps; with `fly` false (seeking) they are placed where they would have come to rest.
   */
  const throwLumps = (
    from: THREE.Vector3Like,
    dir: THREE.Vector3Like,
    n: number,
    seed: number,
    area: number,
    fly: boolean,
  ) => {
    const r = rng(seed);
    const c = new THREE.Color();
    for (let k = 0; k < n; k++) {
      const i = lumpHead++ % MAXLUMPS;
      lumpsUsed = Math.min(MAXLUMPS, lumpsUsed + 1);
      lumpMesh.count = lumpsUsed;
      if (flying[i]) flyingCount--;
      const speed = 0.8 + r() * 2.6;
      const vx = dir.x * speed + (r() - 0.5) * 1.6;
      const vy = dir.y * speed + 0.4 + r() * 1.8;
      const vz = dir.z * speed + (r() - 0.5) * 1.6;
      const x0 = from.x + (r() - 0.5) * 0.04;
      const y0 = Math.max(LUMP_Y, from.y + (r() - 0.5) * 0.04);
      const z0 = from.z + (r() - 0.5) * 0.04;
      // Mostly chunks, with the odd big one (playtest: "needs to be more chunky").
      const sc = (0.5 + r() * 0.9) * (r() < 0.2 ? 1.8 : 1);
      ls[i * 3] = sc;
      ls[i * 3 + 1] = sc * (0.55 + r() * 0.35);
      ls[i * 3 + 2] = sc * (0.9 + r() * 0.5);
      lr[i * 3] = r() * 6.28;
      lr[i * 3 + 1] = r() * 6.28;
      lr[i * 3 + 2] = r() * 6.28;
      spin[i * 3] = (r() - 0.5) * 14;
      spin[i * 3 + 1] = (r() - 0.5) * 14;
      spin[i * 3 + 2] = (r() - 0.5) * 14;
      c.setHex(r() < 0.62 ? LUMP_FLESH[Math.floor(r() * LUMP_FLESH.length)]! : area);
      lumpMesh.setColorAt(i, c.multiplyScalar(0.8 + r() * 0.3));
      if (fly) {
        lp[i * 3] = x0;
        lp[i * 3 + 1] = y0;
        lp[i * 3 + 2] = z0;
        lv[i * 3] = vx;
        lv[i * 3 + 1] = vy;
        lv[i * 3 + 2] = vz;
        flying[i] = 1;
        flyingCount++;
      } else {
        // Time to fall back to the ground, then a little tumble on top.
        const t = (vy + Math.sqrt(vy * vy + 19.6 * Math.max(0, y0 - LUMP_Y))) / 9.8;
        lp[i * 3] = x0 + vx * t * 1.1;
        lp[i * 3 + 1] = LUMP_Y;
        lp[i * 3 + 2] = z0 + vz * t * 1.1;
        flying[i] = 0;
      }
      writeLump(i);
    }
    lumpMesh.instanceMatrix.needsUpdate = true;
    if (lumpMesh.instanceColor) lumpMesh.instanceColor.needsUpdate = true;
  };
  return {
    throw: throwLumps,
    update(dt) {
      if (flyingCount === 0 || dt <= 0) return;
      for (let i = 0; i < lumpsUsed; i++) {
        if (!flying[i]) continue;
        lv[i * 3 + 1]! -= 9.8 * dt;
        lp[i * 3]! += lv[i * 3]! * dt;
        lp[i * 3 + 1]! += lv[i * 3 + 1]! * dt;
        lp[i * 3 + 2]! += lv[i * 3 + 2]! * dt;
        lr[i * 3]! += spin[i * 3]! * dt;
        lr[i * 3 + 1]! += spin[i * 3 + 1]! * dt;
        lr[i * 3 + 2]! += spin[i * 3 + 2]! * dt;
        if (lp[i * 3 + 1]! <= LUMP_Y && lv[i * 3 + 1]! < 0) {
          lp[i * 3 + 1] = LUMP_Y;
          flying[i] = 0;
          flyingCount--;
        }
        writeLump(i);
      }
      lumpMesh.instanceMatrix.needsUpdate = true;
    },
    reset() {
      lumpHead = 0;
      lumpsUsed = 0;
      flyingCount = 0;
      flying.fill(0);
      lumpMesh.count = 0;
    },
    count: () => lumpsUsed,
  };
}
