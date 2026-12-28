import * as THREE from 'three';

/**
 * Arms crossed over the chest, wrapped round oneself, a phone at the ear, or writing on what the other hand holds. A pose
 * has two angles for a shoulder and one for an elbow, and with those a forearm can't lie across the body:
 * they came out as two straight arms held out in front with the wrists crossed. Here the shoulder also
 * turns, so the upper arms hang down and the forearms go over each other in front.
 */
export type Folded = 'foldArms' | 'hugSelf' | 'signing' | 'call' | 'hugBag' | 'holdL' | 'holdR';
type Arm = { sh: THREE.Object3D; el: THREE.Object3D };
type V3 = readonly [number, number, number];
const HOLD: readonly [V3, V3] = [
  [0.05, -0.85, 0.5],
  [-0.95, 0.4, 0.24],
];
/** Which way the upper arm and the forearm point, for the left arm (+x out, +z ahead); the right one is mirrored. */
const WAYS: Record<Folded, readonly [left: readonly [V3, V3] | null, right: readonly [V3, V3] | null]> = {
  // The phone at the right ear, the elbow out in front; the left arm does as it likes.
  call: [
    null,
    [
      [0.53, -0.65, 0.4],
      [-0.03, 0.96, 0.13],
    ],
  ],
  foldArms: [
    [
      [0.26, -0.95, 0.8],
      [-0.93, 0.04, 0.3],
    ],
    [
      [0.25, -1, 0.52],
      [-0.89, 0.08, 0.4],
    ],
  ],
  // The book across the front in the right hand, the left one writing on it.
  signing: [
    [
      [0.3, -0.55, 0.85],
      [-0.64, 0.14, 0.76],
    ],
    [
      [0.12, -0.95, 0.15],
      [-0.5, 0.1, 0.85],
    ],
  ],
  // The shopping held to the chest in the right arm.
  hugBag: [
    null,
    [
      [0.29, -0.89, 0.27],
      [-0.57, -0.03, 0.74],
    ],
  ],
  // The good hand on the arm that was shot.
  holdL: [null, HOLD],
  holdR: [HOLD, null],
  hugSelf: [
    [
      [-0.09, -0.45, 0.72],
      [-0.84, 0.14, 0.19],
    ],
    [
      [0.16, -0.7, 0.7],
      [-1, 0.2, 0.41],
    ],
  ],
};

const _u = new THREE.Vector3();
const _x = new THREE.Vector3();
const _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
/** The shoulder's turn and the elbow's bend for an upper arm along `up` and a forearm along `fore`. */
export function solve(up: V3, fore: V3, side: 1 | -1 = 1): { q: THREE.Quaternion; bend: number } {
  _u.set(up[0] * side, up[1], up[2]).normalize();
  const f = new THREE.Vector3(fore[0] * side, fore[1], fore[2]).normalize();
  const bend = -_u.angleTo(f);
  // The forearm bends towards +z of the upper arm, which hangs along -y.
  _z.copy(f).addScaledVector(_u, -f.dot(_u)).normalize();
  _u.negate();
  _x.crossVectors(_u, _z);
  return { q: new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(_x, _u, _z)), bend };
}
const SOLVED = Object.fromEntries(
  (Object.keys(WAYS) as Folded[]).map((k) => {
    const [l, r] = WAYS[k];
    return [k, [l && solve(l[0], l[1], 1), r && solve(r[0], r[1], -1)]];
  }),
) as Record<Folded, (ReturnType<typeof solve> | null)[]>;

/** How fast arms fold and unfold (per second). */
const RATE = 7;

export function createFold() {
  const k = [0, 0];
  let kind: Folded = 'foldArms';
  let last = -1;
  return {
    /** Lays the arms over the chest. `busy`: a hand that is doing something with a word stays out of it. */
    apply(arms: readonly [Arm, Arm], want: Folded | undefined, busy: readonly [boolean, boolean], t: number) {
      const dt = t - last;
      last = t;
      const step = dt < 0 || dt > 0.5 ? 1 : 1 - Math.exp(-RATE * dt);
      if (want) kind = want;
      arms.forEach((arm, i) => {
        const to = SOLVED[kind][i];
        k[i]! += ((want && to && !busy[i] ? 1 : 0) - k[i]!) * step;
        const w = k[i]!;
        if (w < 0.002 || !to) return;
        // A breath lifts them.
        const breath = 0.02 * Math.sin(t * 1.7);
        arm.sh.quaternion.slerp(to.q, w);
        arm.el.rotation.x += (to.bend + breath - arm.el.rotation.x) * w;
      });
    },
  };
}
