import * as THREE from 'three';
import { elsewhere } from './elsewhere';
import { HOT, lump } from './flames';
import { toon } from './style';
import { groundY, layOnHill } from './terrain';
import { wetAt, type Cut } from './waterCuts';

/**
 * A line of fire running along the ground (`fireLines.ts` in the rules says where and how high): the same
 * fat balls of flame as every other fire, low and close together, and the black line they leave behind.
 */
const MAX_BITS = 220;
const EACH = 5;
const MAX_BURNT = 520;

const rnd = (i: number, k: number) => {
  const v = Math.sin(i * 91.7 + k * 233.1) * 43758.5453;
  return v - Math.floor(v);
};

export function createFireTrail(scene: THREE.Object3D) {
  // The Unity version draws the flames itself, with those of every other fire (Billows.cs); the black line stays here.
  const cs = elsewhere.running?.();
  if (cs) scene.add(cs.mesh);
  const body = new THREE.InstancedMesh(
    lump(),
    new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }),
    MAX_BITS * EACH,
  );
  body.name = 'fireTrail';
  body.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX_BITS * EACH * 3).fill(1), 3);
  const burnt = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 9).rotateX(-Math.PI / 2),
    toon(0x17120f, { transparent: true, opacity: 0.8, depthWrite: false }),
    MAX_BURNT,
  );
  burnt.name = 'fireTrailBurnt';
  for (const m of [body, burnt]) {
    m.frustumCulled = false;
    m.count = 0;
    m.visible = false;
    scene.add(m);
  }
  const mat4 = new THREE.Matrix4();
  const at = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const s = new THREE.Vector3();
  const tint = new THREE.Color();
  const seen = new Set<string>();
  let laid = 0;

  return {
    clear() {
      seen.clear();
      laid = burnt.count = 0;
      burnt.visible = false;
    },
    draw(line: readonly number[] | undefined, t: number, cuts: readonly Cut[]) {
      const bits = Math.min(MAX_BITS, (line?.length ?? 0) / 3);
      body.visible = bits > 0 && !cs;
      body.count = cs ? 0 : bits * EACH;
      cs?.start(t, cuts);
      if (!line || !bits) return;
      for (let b = 0; b < bits; b++) {
        const [x, z, h] = [line[b * 3]!, line[b * 3 + 1]!, line[b * 3 + 2]!];
        const floor = groundY(x, z);
        const key = `${x}|${z}`;
        if (!seen.has(key)) {
          seen.add(key);
          const r = 0.3 + 0.16 * rnd(x * 7 + z, 3);
          // Lifted a hair each, so they don't flicker through one another.
          burnt.setMatrixAt(
            laid % MAX_BURNT,
            mat4.compose(
              at.set(x, floor + 0.022 + (laid % 7) * 0.0004, z),
              layOnHill(q.identity(), x, z),
              s.set(r, 1, r),
            ),
          );
          burnt.instanceMatrix.needsUpdate = true;
          burnt.count = Math.min(MAX_BURNT, ++laid);
          burnt.visible = true;
        }
        if (cs) {
          cs.bit(x, floor, z, h);
          continue;
        }
        for (let n = 0; n < EACH; n++) {
          // Its own number for each place, so a flame stays itself while others go out beside it.
          const i = Math.round(x * 41 + z * 97) * EACH + n;
          const k = (((t * (0.9 + rnd(i, 1) * 0.6) + rnd(i, 2)) % 1) + 1) % 1;
          at.set(
            x + (rnd(i, 3) - 0.5) * 0.5 + Math.sin(t * 3 + i) * 0.07 * k,
            0.06 + k * h * 0.95,
            z + (rnd(i, 4) - 0.5) * 0.5 + Math.cos(t * 2.6 + i) * 0.07 * k,
          );
          const wet = 1 - Math.min(1, wetAt(cuts, at.x, at.y, at.z).k * 1.8);
          const r = Math.max(
            1e-4,
            h * (0.46 + 0.3 * rnd(i, 5)) * Math.min(1, 0.45 + k * 3) * (1 - k) ** 0.7 * wet,
          );
          at.y += floor;
          e.set(0, i, Math.sin(t * 2 + i) * 0.25 * k);
          mat4.compose(at, q.setFromEuler(e), s.set(r, r * (1.05 + 1.1 * k), r));
          body.setMatrixAt(b * EACH + n, mat4);
          const f = Math.min(HOT.length - 1.001, (0.3 + k * 1.5) * 3.3);
          tint.copy(HOT[Math.floor(f)]!).lerp(HOT[Math.floor(f) + 1]!, Math.round((f % 1) * 2) / 2);
          body.setColorAt(b * EACH + n, tint);
        }
      }
      body.instanceMatrix.needsUpdate = true;
      body.instanceColor!.needsUpdate = true;
    },
  };
}
