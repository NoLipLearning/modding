import { viewmodelPass as native } from './handMotion';
import * as THREE from 'three';

/**
 * What a held thing does between being empty-handed and held, and while it is carried: it comes into
 * the closing hand and leaves it over a few frames instead of popping in and out, and a bag on its
 * handles hangs straight down and sways a little when the hand moves. `bagClear.ts` keeps it out of the body.
 */
/** How long a thing takes to come into the hand, and to leave it (seconds). */
export const TAKE_S = 0.16;
export const LEAVE_S = 0.12;

/** How big a thing is `s` seconds after it was taken, or let go. It is held about the middle of the fist, so it grows in the fist. */
export const taken = (s: number, leaving: boolean): number => {
  if (native) {
    const b = native.data;
    b[0] = s;
    b[1] = +leaving;
    b[2] = TAKE_S;
    b[3] = LEAVE_S;
    b[4] = TURN_S;
    native.run(2, 5, 1);
    return b[0];
  }
  const k = Math.min(1, Math.max(0, s / (leaving ? LEAVE_S : TAKE_S)));
  const e = k * k * (3 - 2 * k);
  return leaving ? Math.max(0.001, 1 - e) : 0.2 + 0.8 * e;
};

/** How long a thing takes to turn over to a new way of being held (seconds), and how far it is after `s`. */
export const TURN_S = 0.3;
export const turned = (s: number): number => {
  if (native) {
    const b = native.data;
    b[0] = s;
    b[1] = 2;
    b[2] = TAKE_S;
    b[3] = LEAVE_S;
    b[4] = TURN_S;
    native.run(2, 5, 1);
    return b[0];
  }
  const k = Math.min(1, Math.max(0, s / TURN_S));
  return k * k * (3 - 2 * k);
};

/** Where the weight of a bag is under the fist (m). */
const LENGTH = 0.28;
/** How fast it swings back under the hand (per second), and how fast it comes to rest: heavy, so once over and still. */
const SPRING = 6.5;
const DRAG = 8;
/** The furthest a carried bag leans (radians): it is held, not whirled about. */
const LEAN = 0.13;
const MAX_STEP = 1 / 60;
const _at = new THREE.Vector3();
const _up = new THREE.Vector3();
const _along = new THREE.Vector3();
const _side = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();

/** How the body stands to what it carries, in world space: the way it faces, and the way from the body out to the bag. */
export type Carrier = { forward: THREE.Vector3; away: THREE.Vector3 | null };

/**
 * How a bag hangs from the fist (world space): `up` is up the handles, and the handles lie the way the fist
 * does, but never far off the way the body faces, so it keeps its flat side to the leg. `rest` is how it sits in the hand.
 */
export function hangs(
  hand: THREE.Object3D,
  rest: THREE.Quaternion,
  up: THREE.Vector3,
  forward: THREE.Vector3 | undefined,
  out: THREE.Quaternion,
): THREE.Quaternion {
  hand.getWorldQuaternion(_q);
  _along.set(1, 0, 0).applyQuaternion(rest).applyQuaternion(_q);
  _along.addScaledVector(up, -_along.dot(up));
  if (forward) {
    const s = _along.dot(forward) < 0 ? -1 : 1;
    _along.addScaledVector(forward, 3 * s);
  } else if (_along.lengthSq() < 0.02) _along.set(0, 0, 1).applyQuaternion(rest).applyQuaternion(_q);
  _along.addScaledVector(up, -_along.dot(up)).normalize();
  return out.setFromRotationMatrix(_m.makeBasis(_along, up, _side.crossVectors(_along, up)));
}

/** A bag on its handles. `node` sits where the fist is, its x along the handles, the bag down its -y. */
export function createSwing(node: THREE.Object3D) {
  /** Where the weight is over the ground, and how fast it goes. */
  const bob = new THREE.Vector2();
  const speed = new THREE.Vector2();
  const was = new THREE.Vector3();
  const rest = node.quaternion.clone();
  let last: number | undefined;
  return (t: number, by?: Carrier) => {
    const hand = node.parent!;
    hand.updateWorldMatrix(true, false);
    _at.copy(node.position).applyMatrix4(hand.matrixWorld);
    const dt = last === undefined ? -1 : t - last;
    last = t;
    if (native) {
      const b = native.data;
      b[0] = dt;
      b[1] = was.x;
      b[2] = was.z;
      b[3] = _at.x;
      b[4] = _at.z;
      b[5] = bob.x;
      b[6] = bob.y;
      b[7] = speed.x;
      b[8] = speed.y;
      b[9] = was.distanceTo(_at);
      b[10] = by?.away?.x ?? 0;
      b[11] = by?.away?.z ?? 0;
      native.run(3, 12, 6);
      bob.set(b[0], b[1]);
      speed.set(b[2], b[3]);
      was.copy(_at);
      _up.set(b[4], 1, b[5]).normalize();
      hangs(hand, rest, _up, by?.forward, node.quaternion);
      node.quaternion.premultiply(hand.getWorldQuaternion(_q).invert());
      return;
    }
    if (dt < 0 || dt > 0.5 || was.distanceTo(_at) > 0.6) {
      bob.set(_at.x, _at.z);
      speed.set(0, 0);
    } else if (dt > 0) {
      const n = Math.ceil(dt / MAX_STEP);
      const h = dt / n;
      const vx = (_at.x - was.x) / dt;
      const vz = (_at.z - was.z) / dt;
      for (let i = 1; i <= n; i++) {
        const k = i / n;
        speed.x += (SPRING * SPRING * (was.x + (_at.x - was.x) * k - bob.x) + DRAG * (vx - speed.x)) * h;
        speed.y += (SPRING * SPRING * (was.z + (_at.z - was.z) * k - bob.y) + DRAG * (vz - speed.y)) * h;
        bob.addScaledVector(speed, h);
      }
    }
    was.copy(_at);
    let x = (bob.x - _at.x) / LENGTH;
    let z = (bob.y - _at.z) / LENGTH;
    // Against the leg it can only lean one way: out.
    const away = by?.away;
    const into = away ? Math.min(0, x * away.x + z * away.z) : 0;
    if (away) {
      x -= into * away.x;
      z -= into * away.z;
    }
    const far = Math.hypot(x, z);
    const k = far > 1e-6 ? Math.tan(LEAN * Math.tanh(far / LEAN)) / far : 0;
    // Down the string is down the bag.
    _up.set(-x * k, 1, -z * k).normalize();
    hangs(hand, rest, _up, by?.forward, node.quaternion);
    node.quaternion.premultiply(hand.getWorldQuaternion(_q).invert());
  };
}
