/**
 * Keeps a drawn body out of the ground (Eric, Dec 24: nothing goes "through bodies or ground"). The poses and
 * the falls know where the joints are, not how thick the flesh round them is or that a hand has fingers. So,
 * last of all: a body whose knee, chest or head is in the floor is lifted out of it, and a hand or foot that
 * points into the floor bends at the wrist or ankle until it lies on it. It works for hills too, and for
 * everybody, because everybody is drawn by the same `humanView`.
 */
import * as THREE from 'three';
import { BODY_SCALE, HAND_SIZE } from '@ci/sim';
import { deepIn, type Solid } from './offWalls';
import { groundY } from './terrain';

type Pivots = Record<string, THREE.Object3D>;

/** The thick parts: which joint, how far along it the middle is, and how thick (rig units). */
const FLESH: readonly (readonly [joint: string, up: number, r: number])[] = [
  ['kneeL', -0.02, 0.115],
  ['kneeR', -0.02, 0.115],
  // The ankles: getting up or sitting down, a foot was under the floor and its toes couldn't bend out of it.
  ['kneeL', -0.205, 0.07],
  ['kneeR', -0.205, 0.07],
  ['hips', 0, 0.165],
  ['spine', 0.25, 0.165],
  ['neck', 0.3, 0.26],
  ['elbowL', 0, 0.09],
  ['elbowR', 0, 0.09],
];
/** How far flesh gives where it rests on something (m). */
const PRESS = 0.02;
/** A joint further up than this (m) has nothing near the floor. */
const NEAR = 0.42;
/** Hips further up than this (m) are on two straight legs. */
const UPRIGHT = 0.56;

/** The outside of a hand (its own space, rig units): open and curled fingers, thumb, edges and back. */
const hand = (side: 1 | -1): readonly THREE.Vector3[] =>
  [
    [0, -0.37, 0],
    [0, -0.3, 0.1],
    [-0.08, -0.24, 0.17],
    [-0.09, -0.14, 0.04],
    [0.05, -0.16, 0],
    [0, -0.2, -0.06],
  ].map(([x, y, z]) => new THREE.Vector3(x! * side, y, z).multiplyScalar(HAND_SIZE));
export const HAND_POINTS = { L: hand(1), R: hand(-1) };
/** A shoe, from the ankle: toe, ball and heel, both edges, and the instep. */
export const FOOT_POINTS: readonly THREE.Vector3[] = [
  [0, -0.08, 0.26],
  [0.07, -0.08, 0.18],
  [-0.07, -0.08, 0.18],
  [0, 0, 0.2],
  [0.05, -0.08, -0.08],
  [-0.05, -0.08, -0.08],
].map((p) => new THREE.Vector3(...p));

/** The end of a shin, all round the ankle: a leg folded under somebody on the floor lies on it. */
export const SHIN_POINTS: readonly THREE.Vector3[] = [
  [0, -0.21, 0.07],
  [0, -0.21, -0.07],
  [0.06, -0.21, 0],
  [-0.06, -0.21, 0],
].map((p) => new THREE.Vector3(...p));

const _p = new THREE.Vector3();
const _r = new THREE.Vector3();
const _low = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _was = new THREE.Quaternion();
const _turn = new THREE.Quaternion();
const _s = new THREE.Vector3();
/** The furthest a wrist or an ankle gives (radians). */
const MOST = 1.7;

/** Lifts the hips until nothing thick is in the floor. The root is placed and the pose is set. False when they are up. */
export function liftOut(piv: Pivots): boolean {
  const hips = piv.hips!;
  hips.updateWorldMatrix(true, false);
  // Somebody on their feet: nothing but shoes is near the floor, and the steps have those.
  _p.setFromMatrixPosition(hips.matrixWorld);
  const high = _p.y - groundY(_p.x, _p.z);
  // (Far under it is out of sight on purpose: taken away in the ambulance.)
  if (high > UPRIGHT || high < -5) return false;
  hips.updateWorldMatrix(false, true);
  let deep = 0;
  for (const [joint, up, r] of FLESH) {
    _p.set(0, up, 0).applyMatrix4(piv[joint]!.matrixWorld);
    deep = Math.max(deep, groundY(_p.x, _p.z) + r * BODY_SCALE - PRESS - _p.y);
  }
  if (deep > 0) hips.position.y += deep / BODY_SCALE;
  return true;
}

/**
 * Turns `q` (how a hand or foot sits on `parent`, hung at `at`) the shortest way that brings `points` out of the
 * floor.
 */
export function bendOut(
  parent: THREE.Object3D,
  at: THREE.Vector3,
  q: THREE.Quaternion,
  points: readonly THREE.Vector3[],
): void {
  _r.copy(at).applyMatrix4(parent.matrixWorld);
  const [x, y, z] = _r.toArray() as [number, number, number];
  const floor = groundY(x, z);
  if (y - floor > NEAR) return;
  parent.matrixWorld.decompose(_p, _q, _s);
  const [px, py, pz, pw] = _q.toArray() as [number, number, number, number];
  _was.copy(q);
  for (let round = 0; round < 8; round++) {
    let deep = 0.004;
    _turn.set(px, py, pz, pw).multiply(q);
    for (const p of points) {
      _p.copy(p).multiplyScalar(BODY_SCALE).applyQuaternion(_turn);
      const d = groundY(x + _p.x, z + _p.z) - PRESS / 2 - (y + _p.y);
      if (d > deep) {
        deep = d;
        _low.copy(_p);
      }
    }
    if (deep <= 0.004) return;
    // Straight down there is no nearest way: the fingers (and toes) go forwards.
    _axis.set(0, 0, 0.03).applyQuaternion(_turn);
    _low.x += _axis.x;
    _low.z += _axis.z;
    const flat = Math.hypot(_low.x, _low.z);
    if (flat < 1e-4) return;
    _axis.set(-_low.z / flat, 0, _low.x / flat);
    const by = Math.min(0.45, (deep + 0.004) / Math.max(0.06, flat));
    _turn.premultiply(_q.setFromAxisAngle(_axis, by));
    q.copy(_q.set(px, py, pz, pw).invert().multiply(_turn));
    const far = q.angleTo(_was);
    if (far > MOST) {
      q.copy(_q.copy(_was).slerp(q, MOST / far));
      return;
    }
  }
}

/** How far a hand or foot of the fallen may sink into a cushion or a mattress (m). */
const SOFT = 0.02;
const _out = new THREE.Vector3();
const _mid = new THREE.Vector3();
/** Where the arm or leg comes from: a hand goes back out of the side it came in by. */
const _elbow = new THREE.Vector3();
/**
 * The same for furniture, walls and cars: a hand or a foot of somebody who fell beside one bends at the wrist or
 * the ankle until it is out of it. The fall itself only knows where the wrist is, not where the fingers go.
 */
export function bendClear(
  parent: THREE.Object3D,
  at: THREE.Vector3,
  q: THREE.Quaternion,
  points: readonly THREE.Vector3[],
  near: readonly Solid[],
): void {
  if (!near.length) return;
  _mid.copy(at).applyMatrix4(parent.matrixWorld);
  _elbow.setFromMatrixPosition(parent.matrixWorld);
  parent.matrixWorld.decompose(_p, _q, _s);
  const [px, py, pz, pw] = _q.toArray() as [number, number, number, number];
  _was.copy(q);
  for (let round = 0; round < 10; round++) {
    let deep = SOFT;
    _turn.set(px, py, pz, pw).multiply(q);
    for (const p of points) {
      _p.copy(p).multiplyScalar(BODY_SCALE).applyQuaternion(_turn);
      const d = deepIn(near, _r.copy(_mid).add(_p), _elbow, 0, _axis);
      if (d <= deep) continue;
      deep = d;
      _low.copy(_p);
      _out.copy(_axis);
    }
    if (deep <= SOFT) return;
    // About the axis that takes the deepest spot straight out.
    _axis.crossVectors(_low, _out);
    const arm = _axis.length();
    // Pointing straight in there is no nearest way: over the back of the hand, or the toes up.
    if (arm < 0.03) _axis.set(1, 0, 0).applyQuaternion(_turn);
    _axis.normalize();
    const by = Math.min(0.4, (deep - SOFT + 0.004) / Math.max(0.05, arm));
    _turn.premultiply(_q.setFromAxisAngle(_axis, by));
    q.copy(_q.set(px, py, pz, pw).invert().multiply(_turn));
    const far = q.angleTo(_was);
    if (far > MOST) {
      q.copy(_q.copy(_was).slerp(q, MOST / far));
      return;
    }
  }
}

const LOLL = 1.2;
const TIPS = -0.55;
const TIPPING = 0.12;
const _up = new THREE.Vector3();
/**
 * Flat on their back, the head of somebody with a bun or a fire helmet rolls over to one side: it lies on its
 * round side there, and not on the bun, which went 13 to 20 cm into the ground. Everybody else keeps their face
 * up. `LOLL`: how far it is turned (radians). `TIPS` is where it goes from the one side to the other, away from
 * where bodies come to rest, so that none of them lies in between.
 */
export function lollOver(neck: THREE.Object3D): void {
  neck.updateWorldMatrix(true, false);
  // Which way is up, for the head.
  _up.set(0, 1, 0).applyQuaternion(neck.getWorldQuaternion(_q).invert());
  const flat = Math.hypot(_up.x, _up.z);
  const u = Math.min(1, Math.max(0, (flat - 0.5) / 0.35));
  const round = Math.atan2(_up.x, _up.z);
  if (u === 0 || Math.abs(round) >= LOLL) return;
  const k = Math.min(1, Math.max(-1, (round - TIPS) / TIPPING));
  neck.quaternion.multiply(
    _q.setFromAxisAngle(_axis.set(0, 1, 0), -(LOLL * k - round) * u * u * (3 - 2 * u)),
  );
}
