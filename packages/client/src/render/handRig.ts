import * as THREE from 'three';
import { DEFAULT_HAND_LOOK, handMaterial, paintHand, sculptHand, type HandLook } from './handSculpt';
import type { HandShape, Vec } from './handSculpt';
import { PartKit } from './partKit';
import { mats } from './weaponModels';

/**
 * A hand whose every joint bends: the hands of the gestures, the fists and the shove. The palm is
 * the sculpted one; each finger is a tube redrawn along its own bend whenever the pose changes, so a
 * finger curls like a finger instead of one stiff hand being swapped for another. Behind it run a
 * wrist, a forearm and an upper arm to a shoulder just under the camera.
 *
 * Hand space is handSculpt.ts's: wrist at the origin, fingers +y, thumb +x (-x on the left), palm +z.
 */

/** A pose as plain numbers, so any two can be mixed: 12 finger joints, 4 leans, 3 thumb directions. */
export const POSE_N = 25;
export type FingerPose = Float32Array | readonly number[];

export function packPose(s: HandShape): number[] {
  return [...s.fingers.flat(), ...(s.spread ?? [0, 0, 0, 0]), ...s.thumb.flatMap(unit)];
}
const unit = (v: Vec): number[] => {
  const l = Math.hypot(...v) || 1;
  return v.map((x) => x / l);
};

const SEG = 12;
/** Rings along a finger; more would not show. */
const RINGS = 22;
const KNUCKLE: readonly Vec[] = [
  [0.0295, 0.087, 0],
  [0.0098, 0.091, 0],
  [-0.0098, 0.088, 0],
  [-0.028, 0.08, 0],
];
const BONES: readonly Vec[] = [
  [0.044, 0.028, 0.025],
  [0.049, 0.031, 0.026],
  [0.045, 0.029, 0.025],
  [0.035, 0.023, 0.022],
];
const THUMB_ROOT: Vec = [0.024, 0.02, 0.009];
const THUMB_BONES: Vec = [0.046, 0.034, 0.03];
/** Chunky cartoon fingers, but slim enough to tell apart. */
const THICK = [0.0142, 0.0146, 0.0139, 0.0124];
const THUMB_THICK = 0.0165;
const SLOT = { glove: 0, skin: 1, guard: 2 } as const;
const NAIL = 5;
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

/** Where along a digit (0..1 of its length) each ring sits; the glove's hem is two rings in one place. */
function rings(len: number, r: number, hem: number): { s: number; r: number; slot: number }[] {
  const out: { s: number; r: number; slot: number }[] = [];
  const gloveN = 6;
  for (let i = 0; i < gloveN; i++) out.push({ s: (hem * i) / (gloveN - 1), r: r * 1.1, slot: SLOT.glove });
  // A rolled hem, then bare skin a little thinner.
  out.push({ s: hem + 0.0015, r: r * 1.06, slot: SLOT.glove });
  const n = RINGS - gloveN - 1;
  for (let i = 0; i < n; i++) {
    const s = hem + 0.0015 + ((len - hem - 0.0015) * i) / (n - 1);
    out.push({ s, r: r * (1 - 0.16 * (s / len)), slot: SLOT.skin });
  }
  return out;
}

type Digit = {
  rows: { s: number; r: number; slot: number }[];
  bones: Vec;
  root: Vec;
  len: number;
  at: number;
  nailAt: number;
  r: number;
  hem: number;
};
const NAIL_U = 5;
const NAIL_V = 4;

function layout(): { digits: Digit[]; verts: number; index: number[]; slots: number[] } {
  const digits: Digit[] = [];
  const index: number[] = [];
  const slots: number[] = [];
  let at = 0;
  for (let f = 0; f < 5; f++) {
    const thumb = f === 4;
    const bones = thumb ? THUMB_BONES : BONES[f]!;
    const len = bones[0] + bones[1] + bones[2];
    const r = thumb ? THUMB_THICK : THICK[f]!;
    const hem = bones[0] * (thumb ? 0.95 : 0.72);
    const rows = rings(len, r, hem);
    const d: Digit = { rows, bones, root: thumb ? THUMB_ROOT : KNUCKLE[f]!, len, at, nailAt: 0, r, hem };
    for (let i = 0; i < rows.length; i++)
      for (let j = 0; j < SEG; j++) {
        slots.push(rows[i]!.slot);
        if (i === rows.length - 1) continue;
        const a = at + i * SEG + j;
        const b = at + i * SEG + ((j + 1) % SEG);
        index.push(a, b, a + SEG, b, b + SEG, a + SEG);
      }
    at += rows.length * SEG;
    d.nailAt = at;
    for (let i = 0; i < NAIL_U; i++)
      for (let j = 0; j < NAIL_V; j++) {
        slots.push(NAIL);
        if (i === NAIL_U - 1 || j === NAIL_V - 1) continue;
        const a = at + i * NAIL_V + j;
        index.push(a, a + 1, a + NAIL_V, a + 1, a + NAIL_V + 1, a + NAIL_V);
      }
    at += NAIL_U * NAIL_V;
    digits.push(d);
  }
  return { digits, verts: at, index, slots };
}
const LAY = layout();

/** Redraws the five digits of a right hand (`flip` -1: a left one) into `pos` and `nor`. */
export function drawDigits(p: FingerPose, flip: 1 | -1, pos: Float32Array, nor: Float32Array): void {
  const put = (i: number, x: number, y: number, z: number, nx: number, ny: number, nz: number) => {
    const l = Math.hypot(nx, ny, nz) || 1;
    pos[i * 3] = x * flip;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = z;
    nor[i * 3] = (nx / l) * flip;
    nor[i * 3 + 1] = ny / l;
    nor[i * 3 + 2] = nz / l;
  };
  for (let f = 0; f < 5; f++) {
    const d = LAY.digits[f]!;
    const [b0, b1] = d.bones;
    let [x, y, z] = d.root;
    let last = 0;
    // The sideways axis of the finger's bend (constant for a finger; carried along for the thumb).
    const lean = f < 4 ? p[12 + f]! : 0;
    let sx = Math.cos(lean);
    let sy = -Math.sin(lean);
    let sz = 0;
    const h = 0.011;
    const dir = (s: number): [number, number, number] => {
      const j1 = smooth((s - b0 + h) / (2 * h));
      const j2 = smooth((s - b0 - b1 + h) / (2 * h));
      if (f < 4) {
        const a = p[f * 3]! * smooth((s + 0.012) / 0.022) + p[f * 3 + 1]! * j1 + p[f * 3 + 2]! * j2;
        return [Math.sin(lean) * Math.cos(a), Math.cos(lean) * Math.cos(a), Math.sin(a)];
      }
      const q = [0, 1, 2].map((k) => {
        const u = p[16 + k]!;
        const v = p[19 + k]!;
        const w = p[22 + k]!;
        return (u + (v - u) * j1) * (1 - j2) + w * j2;
      });
      const l = Math.hypot(q[0]!, q[1]!, q[2]!) || 1;
      return [q[0]! / l, q[1]! / l, q[2]! / l];
    };
    if (f === 4) [sx, sy, sz] = [0.35, -0.3, 0.88];
    let tipX = 0;
    let tipY = 0;
    let tipZ = 0;
    let T: [number, number, number] = [0, 1, 0];
    let N: [number, number, number] = [0, 0, 1];
    for (let i = 0; i < d.rows.length; i++) {
      const row = d.rows[i]!;
      // Walk the bend in small steps, so a tight curl keeps the finger's length.
      const steps = Math.max(1, Math.ceil((row.s - last) / 0.003));
      const ds = (row.s - last) / steps;
      for (let k = 0; k < steps; k++) {
        T = dir(last + ds * (k + 0.5));
        x += T[0] * ds;
        y += T[1] * ds;
        z += T[2] * ds;
      }
      last = row.s;
      T = dir(row.s);
      const t = sx * T[0] + sy * T[1] + sz * T[2];
      sx -= T[0] * t;
      sy -= T[1] * t;
      sz -= T[2] * t;
      const l = Math.hypot(sx, sy, sz) || 1;
      sx /= l;
      sy /= l;
      sz /= l;
      // Palm side of the finger: side x along.
      N = [sy * T[2] - sz * T[1], sz * T[0] - sx * T[2], sx * T[1] - sy * T[0]];
      // The round end, the pad of the fingertip and a little bulge at each joint.
      const left = d.len - row.s;
      const dome = left < row.r ? Math.sqrt(Math.max(0, 1 - ((row.r - left) / row.r) ** 2)) : 1;
      const bump =
        1 + 0.05 * (Math.exp(-(((row.s - b0) / 0.007) ** 2)) + Math.exp(-(((row.s - b0 - b1) / 0.006) ** 2)));
      const r = row.r * dome * (row.slot === SLOT.skin ? bump : 1);
      const tip = left < row.r ? (row.r - left) / row.r : 0;
      for (let j = 0; j < SEG; j++) {
        const a = (j / SEG) * Math.PI * 2;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const nx = sx * c + N[0] * s;
        const ny = sy * c + N[1] * s;
        const nz = sz * c + N[2] * s;
        const flat = s < 0 ? 0.93 : 1;
        put(
          d.at + i * SEG + j,
          x + (sx * c + N[0] * s * flat) * r,
          y + (sy * c + N[1] * s * flat) * r,
          z + (sz * c + N[2] * s * flat) * r,
          nx * (1 - tip) + T[0] * tip,
          ny * (1 - tip) + T[1] * tip,
          nz * (1 - tip) + T[2] * tip,
        );
      }
      if (left >= d.r * 1.15) [tipX, tipY, tipZ] = [x, y, z];
    }
    // The nail: a small curved plate on the back of the last bone.
    const w = d.r * 0.62;
    const long = d.r * 1.35;
    for (let i = 0; i < NAIL_U; i++)
      for (let j = 0; j < NAIL_V; j++) {
        const u = i / (NAIL_U - 1);
        const v = (j / (NAIL_V - 1)) * 2 - 1;
        const wide = w * (i === 0 ? 0.7 : i === NAIL_U - 1 ? 0.75 : 1);
        const a = u * long - d.r * 0.35;
        const lift = d.r * (0.9 - 0.22 * v * v - 0.42 * Math.max(0, u - 0.45) ** 1.6);
        put(
          d.nailAt + i * NAIL_V + j,
          tipX + T[0] * a + sx * wide * v - N[0] * lift,
          tipY + T[1] * a + sy * wide * v - N[1] * lift,
          tipZ + T[2] * a + sz * wide * v - N[2] * lift,
          -N[0] + sx * v * 0.5,
          -N[1] + sy * v * 0.5,
          -N[2] + sz * v * 0.5,
        );
      }
  }
}

const NO_FINGERS: HandShape = {
  fingers: [
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
  ],
  thumb: [
    [1, 0, 0],
    [1, 0, 0],
    [1, 0, 0],
  ],
};

function digitsGeometry(left: boolean): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(LAY.verts * 3), 3).setUsage(THREE.DynamicDrawUsage)); // prettier-ignore
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(LAY.verts * 3), 3).setUsage(THREE.DynamicDrawUsage)); // prettier-ignore
  // Wound so that the outside is what shows (it was the inside, which lit fingers from behind).
  const ix = left ? LAY.index : LAY.index.slice();
  if (!left) for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2]!, ix[i + 1]!];
  geo.setIndex(ix);
  geo.userData.slot = Uint8Array.from(LAY.slots);
  paintHand(geo, DEFAULT_HAND_LOOK);
  return geo;
}

/** The five digits' vertex count, triangles and which vertices are nails, for a hand drawn in one piece. */
export function digitsLayout(left: boolean): {
  verts: number;
  index: readonly number[];
  nails: readonly boolean[];
} {
  return (LAYOUTS[left ? 1 : 0] ??= {
    verts: LAY.verts,
    index: left ? LAY.index : LAY.index.map((_, i, a) => a[i % 3 ? (i % 3 === 1 ? i + 1 : i - 1) : i]!),
    nails: LAY.slots.map((s) => s === NAIL),
  });
}
const LAYOUTS: ReturnType<typeof digitsLayout>[] = [];
/** The palm alone, coarser than the officer's own: it is seen from a metre or more. Shared, not to be changed. */
export const palmMesh = (left: boolean) => (PALMS[left ? 1 : 0] ??= sculptHand(NO_FINGERS, left, 0.006, []));
const PALMS: ReturnType<typeof sculptHand>[] = [];

function palmGeometry(left: boolean): THREE.BufferGeometry {
  const m = sculptHand(NO_FINGERS, left, 0.0042, []);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
  geo.setIndex(new THREE.BufferAttribute(m.index, 1));
  geo.userData.slot = m.slot;
  paintHand(geo, DEFAULT_HAND_LOOK);
  return geo;
}

/** The shoulder, in camera space for the right arm: the camera is on the chest, between the two. */
const SHOULDER: Vec = [0.21, -0.2, 0.14];
const UPPER = 0.3;
const FORE = 0.27;
const HAND_SCALE = 1.34;

export type JointedHand = {
  group: THREE.Group;
  /** The hand itself: what it holds hangs on this. */
  hand: THREE.Group;
  pose(at: { x: number; y: number; z: number }, q: THREE.Quaternion, fingers: FingerPose): void;
  setLook(look: HandLook): void;
  dispose(): void;
};

export function createJointedHand(side: 'L' | 'R'): JointedHand {
  const left = side === 'L';
  const flip = left ? -1 : 1;
  const group = new THREE.Group();
  const hand = new THREE.Group();
  hand.scale.setScalar(HAND_SCALE);
  const palm = new THREE.Mesh(palmGeometry(left), handMaterial());
  const digits = new THREE.Mesh(digitsGeometry(left), handMaterial());
  hand.add(palm, digits);
  group.add(hand);
  const M = mats();
  if (left) {
    // The wristwatch, over the end of the glove.
    const watch = new PartKit()
      .tube(0x15161a, [0.0405, 0.0405, 0.017], [0, 0, 0], undefined, 18)
      .box(0x2a2d34, [0.034, 0.03, 0.01], [0, 0, -0.0425])
      .box(0x9fe8c0, [0.025, 0.021, 0.003], [0, 0, -0.048])
      .box(0x15161a, [0.0025, 0.009, 0.001], [0.001, 0.004, -0.05])
      .box(0x15161a, [0.0075, 0.0025, 0.001], [-0.003, 0, -0.05])
      .build('hold:watch', false);
    watch.position.y = -0.006;
    hand.add(watch);
  }
  // Unit-long pieces, stretched between the joints: the cuff, the forearm, the elbow and the upper arm.
  const limb = (m: THREE.Material, a: number, b: number) => {
    const g = new THREE.CylinderGeometry(b, a, 1, 14, 1);
    g.translate(0, 0.5, 0);
    return new THREE.Mesh(g, m);
  };
  const cuff = limb(M.cuff, 0.051, 0.0525);
  const fore = limb(M.sleeve, 0.048, 0.06);
  const upper = limb(M.sleeve, 0.06, 0.07);
  const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), M.sleeve);
  group.add(cuff, fore, upper, elbow);
  group.traverse((o) => (o.frustumCulled = false));
  const UP = new THREE.Vector3(0, 1, 0);
  const S = new THREE.Vector3(SHOULDER[0] * flip, SHOULDER[1], SHOULDER[2]);
  const W = new THREE.Vector3();
  const E = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const pole = new THREE.Vector3();
  const back = new THREE.Vector3();
  const span = (m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3) => {
    dir.subVectors(b, a);
    const l = dir.length() || 1e-6;
    m.position.copy(a);
    m.scale.set(1, l, 1);
    m.quaternion.setFromUnitVectors(UP, dir.divideScalar(l));
  };
  const old = new Float32Array(POSE_N).fill(NaN);
  return {
    group,
    hand,
    pose(at, q, fingers) {
      hand.position.set(at.x, at.y, at.z);
      hand.quaternion.copy(q);
      let moved = false;
      for (let i = 0; i < POSE_N; i++)
        if (!(Math.abs(old[i]! - fingers[i]!) < 1e-4)) {
          moved = true;
          old[i] = fingers[i]!;
        }
      if (moved) {
        const p = digits.geometry.getAttribute('position') as THREE.BufferAttribute;
        const n = digits.geometry.getAttribute('normal') as THREE.BufferAttribute;
        drawDigits(old, flip, p.array as Float32Array, n.array as Float32Array);
        p.needsUpdate = n.needsUpdate = true;
      }
      // The arm: the wrist is where the glove ends, the elbow hangs out and down from the line to the shoulder.
      back.set(0, -1, 0).applyQuaternion(q);
      W.set(at.x, at.y, at.z).addScaledVector(back, 0.03);
      dir.subVectors(W, S);
      const d = dir.length();
      dir.divideScalar(d || 1);
      const grow = Math.max(1, (d * 1.04) / (UPPER + FORE));
      const a = UPPER * grow;
      const b = FORE * grow;
      const along = (a * a - b * b + d * d) / (2 * d || 1);
      const off = Math.sqrt(Math.max(0, a * a - along * along));
      // The elbow sits behind the hand where it can, so the wrist never folds back on itself.
      pole.set(0.55 * flip, -1, 0.25).addScaledVector(back, 0.9);
      pole.addScaledVector(dir, -pole.dot(dir)).normalize();
      E.copy(S).addScaledVector(dir, along).addScaledVector(pole, off);
      span(fore, W, E);
      span(upper, E, S);
      elbow.position.copy(E);
      dir.subVectors(E, W).normalize();
      pole.copy(W).addScaledVector(dir, -0.022);
      E.copy(W).addScaledVector(dir, 0.03);
      span(cuff, pole, E);
    },
    setLook(look) {
      paintHand(palm.geometry, look);
      paintHand(digits.geometry, look);
    },
    dispose() {
      for (const m of [palm, digits, cuff, fore, upper, elbow]) m.geometry.dispose();
    },
  };
}
