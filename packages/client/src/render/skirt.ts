import * as THREE from 'three';
import { RIG } from '@ci/sim';
import { foldAt, GOWN_FOLDS } from './sculpt/anatomy';

/**
 * Cloth that hangs all the way round the hips: a bathrobe, the tail of a firefighter's coat (Eric, Dec 26:
 * "make sure their clothes and garments look good and dont clip through themselves"). It used to be a stiff
 * bucket: the legs came straight through it whenever somebody sat, squatted or fell. Now it is cut to the
 * waist it hangs from, and every spot of it goes with the leg under it (`drapeSkirt`).
 */

/** A ring of the skirt: how high (hips joint 0), and half its width and depth, as drawn on an average body. */
export type Ring = readonly [y: number, x: number, z: number];
/** Who it is cut for: the belly (0 to 2), and how much wider or slimmer than average the body is. */
export type Cut = { belly: number; wide: number };
/** How a skirt falls: its rings from top to bottom, its folds and how deep they are at the hem. */
/** `snug`: how close it lies on a lifted thigh, 0 to 1 (a short coat falls onto it, a long robe spans the lap). */
/** `pleats`: the folds are pressed in from the shoulders down, dark between them, with a closing down the front. */
export type Fall = { rings: readonly Ring[]; folds: number; deep: number; snug: number; pleats?: true };

/** From under the sash, over the hips, to below the knee. */
export const ROBE: Fall = {
  rings: [
    [0.135, 0.232, 0.152],
    [0.1, 0.272, 0.19],
    [0, 0.31, 0.222],
    [-0.2, 0.322, 0.236],
    [-0.45, 0.335, 0.25],
  ],
  folds: 11,
  deep: 0.014,
  snug: 0,
};
/** A judge's gown: out from under its own chest, wide and straight down to the middle of the shin. */
export const JUDGE: Fall = {
  rings: [
    [0.21, 0.268, 0.188],
    [0.14, 0.308, 0.226],
    [0.06, 0.322, 0.242],
    [0, 0.33, 0.25],
    [-0.2, 0.34, 0.26],
    [-0.53, 0.362, 0.282],
  ],
  folds: GOWN_FOLDS,
  deep: 0.016,
  snug: 0,
  pleats: true,
};
/** From inside the hem of the coat to the middle of the thigh. */
export const COAT: Fall = {
  rings: [
    [0.075, 0.24, 0.155],
    [0.03, 0.29, 0.2],
    [-0.04, 0.312, 0.222],
    [-0.18, 0.326, 0.238],
  ],
  folds: 5,
  deep: 0.004,
  snug: 1,
};

/** A hospital gown, over whatever else they have on: from the belly to the knees. */
export const GOWN: Fall = {
  rings: [
    [0.2, 0.302, 0.26],
    [-0.03, 0.33, 0.284],
    [-0.28, 0.347, 0.299],
  ],
  folds: 7,
  deep: 0.008,
  snug: 0,
};

/** The name of cloth put on later that has to be laid over the legs too. */
export const LAID = 'laid';

const ROUND = 56;
/** A little squarer than an oval, as the hips are. */
const SQUARE = 2 / 2.4;
const bow = (v: number) => Math.sign(v) * Math.abs(v) ** SQUARE;

/** Half the width and depth at height `y`, the belly's share of the front included. */
function ringAt(fall: Fall, y: number): [number, number] {
  const { rings } = fall;
  let i = 1;
  while (i < rings.length - 1 && rings[i]![0] > y) i++;
  const [a, b] = [rings[i - 1]!, rings[i]!];
  const t = Math.min(1, Math.max(0, (a[0] - y) / (a[0] - b[0])));
  return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/**
 * The cloth from `top` down to `low`, open at both ends, `off` metres outside the skirt (a band sewn on it).
 * The shape is divided by `chunk`, for the body scales whatever hangs from the hips by it.
 */
export function skirtShape(
  fall: Fall,
  cut: Cut,
  chunk: readonly [number, number],
  { top = fall.rings[0]![0], low = fall.rings.at(-1)![0], off = 0 } = {},
): THREE.BufferGeometry {
  const rows = Math.max(1, Math.round((top - low) / 0.035));
  const hem = low + 0.03;
  const ys = Array.from({ length: rows + 1 }, (_, i) => top + ((low - top) * i) / rows);
  if (!off) ys.splice(ys.filter((y) => y > hem).length, 0, hem + 0.003, hem); // a sharp edge to the hem
  const long = fall.rings[0]![0] - fall.rings.at(-1)![0];
  const [at, tint, faces]: [number[], number[], number[]] = [[], [], []];
  for (const y of ys) {
    const [hx, hz] = ringAt(fall, y);
    const down = (fall.rings[0]![0] - y) / long;
    const paunch = 0.036 * cut.belly * (1 - 0.6 * down);
    for (let k = 0; k <= ROUND; k++) {
      // The seam is behind. The two columns beside the closing in front are drawn in to make it a thin line.
      const mid = k - ROUND / 2;
      const near = fall.pleats && Math.abs(mid) === 1 ? 0.2 : 1;
      const a = Math.PI * 2 + ((mid * near) / ROUND) * Math.PI * 2;
      const [s, c] = [bow(Math.sin(a)), bow(Math.cos(a))];
      // Pleats run on from the ones in the trunk, which go by the angle itself.
      const round = foldAt(fall.pleats ? Math.atan2(s * hx, c * hz) : a, fall.folds);
      const fold = fall.deep * down * (1 + round);
      const x = s * (hx + 0.02 * cut.belly * (1 - down)) + Math.sin(a) * (fold + off);
      const z = c * (hz + (c > 0 ? paunch : 0)) + Math.cos(a) * (fold + off);
      at.push((x * cut.wide) / chunk[0], y / chunk[1], (z * cut.wide) / chunk[0]);
      let dark = !off && y <= hem ? 0.72 : 1;
      if (fall.pleats) dark = mid ? 1 - 0.36 * step(-round, 0.1, 0.9) : 0.3;
      tint.push(dark, dark, dark);
    }
  }
  const w = ROUND + 1;
  for (let r = 0; r < ys.length - 1; r++)
    for (let k = 0; k < ROUND; k++) {
      const i = r * w + k;
      faces.push(i, i + w, i + 1, i + 1, i + w, i + w + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  g.setIndex(faces);
  g.userData.snug = fall.snug;
  g.userData.off = off;
  g.userData.times = fall.pleats ? 10 : 2; // the longer it is, the longer the points it is pulled into
  smooth(g);
  return g;
}
/** Normals, the same on both sides of the seam up the back. */
function smooth(g: THREE.BufferGeometry): void {
  g.computeVertexNormals();
  const n = g.getAttribute('normal');
  const w = ROUND + 1;
  for (let i = 0; i < n.count; i += w) {
    a.fromBufferAttribute(n, i)
      .add(b.fromBufferAttribute(n, i + ROUND))
      .normalize();
    n.setXYZ(i, a.x, a.y, a.z);
    n.setXYZ(i + ROUND, a.x, a.y, a.z);
  }
}

/** The leg as it is drawn: how thick with its trousers on, from the bone. */
const THIGH = [0.158, 0.142] as const;
const SHIN = [0.142, 0.14] as const;
const CLEAR = 0.012;
const a = new THREE.Vector3();
const b = new THREE.Vector3();
const p0 = new THREE.Vector3();
const p1 = new THREE.Vector3();
const p2 = new THREE.Vector3();
const step = THREE.MathUtils.smoothstep;
type Leg = { hip: THREE.Object3D; knee: THREE.Object3D };
type Bone = { from: THREE.Vector3; to: THREE.Vector3; r: readonly [number, number] };

/** Out of a leg's way: straight out from the bone, until it lies on the trousers. */
function clearOf(p: THREE.Vector3, { from, to, r }: Bone, hug: number, off: number): void {
  a.subVectors(to, from);
  const u = Math.min(1, Math.max(0, b.subVectors(p, from).dot(a) / a.lengthSq()));
  b.copy(from).addScaledVector(a, u).sub(p).negate();
  const far = b.length();
  const thick = r[0] + (r[1] - r[0]) * u + CLEAR + off;
  const want = far < thick ? thick : far + (Math.min(far, thick + 0.01) - far) * hug;
  if (far > 1e-4) p.addScaledVector(b, (want - far) / far);
}

/**
 * Evens the folds out round each ring: where one leg's share ends and the other's begins the hem came to ragged
 * points on somebody sitting. Only as much as the cloth has moved: hanging straight it keeps its own folds.
 */
function even(
  pos: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  rest: typeof pos,
  times: number,
): void {
  const w = ROUND + 1;
  for (let pass = 0; pass < times; pass++)
    for (let r = 0; r < pos.count; r += w) {
      for (let k = 0; k < ROUND; k++) ring[k]!.fromBufferAttribute(pos, r + k);
      for (let k = 0; k < ROUND; k++) {
        const here = ring[k]!;
        a.addVectors(ring[(k + 1) % ROUND]!, ring[(k + ROUND - 1) % ROUND]!).multiplyScalar(0.5);
        const moved = b.fromBufferAttribute(rest, r + k).distanceTo(here);
        a.lerpVectors(here, a, 0.35 * step(moved, 0.05, 0.2));
        pos.setXYZ(r + k, a.x, a.y, a.z);
        if (!k) pos.setXYZ(r + ROUND, a.x, a.y, a.z);
      }
    }
}
const ring = Array.from({ length: ROUND }, () => new THREE.Vector3());

/**
 * Lays the skirt over the legs. Each spot goes with the thigh beside it, and below the knee with the shin; the
 * cloth between them is stretched from one leg to the other, as over a lap. Nothing of it ends up inside a leg.
 */
export function drapeSkirt(skirt: THREE.Mesh, legs: readonly Leg[]): void {
  const was = skirt.userData.lay as number[] | undefined;
  const now = legs.flatMap(({ hip, knee }) => [...hip.quaternion.toArray(), ...knee.quaternion.toArray(), hip.position.y]); // prettier-ignore
  now.push(skirt.scale.x, skirt.scale.y);
  if (was && now.every((v, i) => Math.abs(v - was[i]!) < 0.004)) return;
  skirt.userData.lay = now;
  const g = skirt.geometry;
  const [pos, rest] = [g.getAttribute('position'), g.getAttribute('rest')];
  const { scale } = skirt;
  const { snug = 0, off = 0, times = 2 } = g.userData as { snug?: number; off?: number; times?: number };
  const bones = legs.map(({ hip, knee }) => {
    const mid = new THREE.Vector3().copy(knee.position).applyQuaternion(hip.quaternion).add(hip.position);
    const end = new THREE.Vector3(0, -RIG.shin, 0)
      .applyQuaternion(knee.quaternion)
      .applyQuaternion(hip.quaternion)
      .add(mid);
    /** How far the thigh is lifted: the cloth behind it is then under it, flat against it. */
    const lift = step(b.set(0, -1, 0).applyQuaternion(hip.quaternion).z, 0.3, 0.9);
    /** Lifted, it has its crease at the belly: the cloth in front slides down the thigh to lie on it. */
    const slide = 0.6 * step(-hip.rotation.x, 0.5, 1.8);
    return {
      slide,
      thigh: { from: hip.position, to: mid, r: THIGH } satisfies Bone,
      shin: { from: mid, to: end, r: SHIN } satisfies Bone,
      lift,
    };
  });
  for (let i = 0; i < pos.count; i++) {
    p0.fromBufferAttribute(rest, i).multiply(scale);
    const { x, y, z } = p0;
    const left = step(x, -0.12, 0.12);
    const onThigh = step(RIG.hipY + 0.07 - y, 0, 0.16);
    const onShin = step(RIG.hipY - RIG.thigh + 0.05 - y, 0, 0.1);
    p2.set(0, 0, 0);
    legs.forEach(({ hip, knee }, k) => {
      const share = k ? 1 - left : left;
      if (!share) return;
      a.copy(p0).sub(hip.position);
      if (onShin) {
        p1.copy(a).sub(knee.position).applyQuaternion(knee.quaternion).add(knee.position);
        a.lerp(p1, onShin);
      }
      a.y -= bones[k]!.slide * Math.max(0, z) * onThigh * step(y, -0.45, -0.1);
      a.applyQuaternion(hip.quaternion).add(hip.position);
      p2.addScaledVector(p1.copy(p0).lerp(a, onThigh), share);
    });
    bones.forEach(({ thigh, shin, lift }, k) => {
      const own = Math.max(0, (k ? 1 - left : left) * 2 - 1); // each leg draws in its own side only
      if (y < 0.03) clearOf(p2, thigh, lift * onThigh * own * (z < 0 ? 1 : snug), off);
      if (onShin) clearOf(p2, shin, 0, off);
    });
    pos.setXYZ(i, p2.x / scale.x, p2.y / scale.y, p2.z / scale.z);
  }
  even(pos, rest, times);
  // Evened out that much, some of it is back in a leg: out again.
  if (times > 2)
    for (let i = 0; i < pos.count; i++) {
      p2.fromBufferAttribute(pos, i).multiply(scale);
      if (p2.y > 0.03) continue;
      for (const { thigh, shin } of bones) {
        clearOf(p2, thigh, 0, off);
        clearOf(p2, shin, 0, off);
      }
      pos.setXYZ(i, p2.x / scale.x, p2.y / scale.y, p2.z / scale.z);
    }
  pos.needsUpdate = true;
  smooth(g);
  g.computeBoundingSphere();
}
