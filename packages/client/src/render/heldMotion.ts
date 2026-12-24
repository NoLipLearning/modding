import * as THREE from 'three';

/**
 * What a held thing does between being empty-handed and held, and while it is carried: it comes into
 * the closing hand and leaves it over a few frames instead of popping in and out, and a bag on its
 * handles hangs straight down and swings when the hand moves.
 */
/** How long a thing takes to come into the hand, and to leave it (seconds). */
export const TAKE_S = 0.16;
export const LEAVE_S = 0.12;

/** How big a thing is `s` seconds after it was taken, or let go. It is held about the middle of the fist, so it grows in the fist. */
export const taken = (s: number, leaving: boolean): number => {
  const k = Math.min(1, Math.max(0, s / (leaving ? LEAVE_S : TAKE_S)));
  const e = k * k * (3 - 2 * k);
  return leaving ? Math.max(0.001, 1 - e) : 0.2 + 0.8 * e;
};

/** How long a thing takes to turn over to a new way of being held (seconds), and how far it is after `s`. */
export const TURN_S = 0.3;
export const turned = (s: number): number => {
  const k = Math.min(1, Math.max(0, s / TURN_S));
  return k * k * (3 - 2 * k);
};

const LENGTH = 0.28;
const GRAVITY = 9.8;
/** The part of its speed a swinging bag loses in a second. */
const DRAG = 4;
const MAX_STEP = 1 / 60;
const _at = new THREE.Vector3();
const _way = new THREE.Vector3();
const _up = new THREE.Vector3();
const _along = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _m = new THREE.Matrix4();

/** A bag on its handles. `node` sits where the fist is, its x along the handles, the bag down its -y. */
export function createSwing(node: THREE.Object3D) {
  const bob = new THREE.Vector3();
  const speed = new THREE.Vector3();
  const was = new THREE.Vector3();
  const rest = node.quaternion.clone();
  let last: number | undefined;
  return (t: number) => {
    const hand = node.parent!;
    hand.updateWorldMatrix(true, false);
    _at.copy(node.position).applyMatrix4(hand.matrixWorld);
    const dt = last === undefined ? -1 : t - last;
    last = t;
    if (dt < 0 || dt > 0.5 || was.distanceTo(_at) > 0.6) {
      bob.copy(_at).y -= LENGTH;
      speed.set(0, 0, 0);
    } else {
      const n = Math.max(1, Math.ceil(dt / MAX_STEP));
      const h = dt / n;
      for (let i = 1; i <= n && h > 0; i++) {
        _way.lerpVectors(was, _at, i / n);
        speed.y -= GRAVITY * h;
        speed.multiplyScalar(Math.exp(-DRAG * h));
        _up.copy(bob);
        bob.addScaledVector(speed, h).sub(_way).setLength(LENGTH).add(_way);
        speed.copy(bob).sub(_up).divideScalar(h);
      }
    }
    was.copy(_at);
    // Down the string is down the bag; it faces the way the handles lie in the fist.
    _up.copy(_at).sub(bob).normalize();
    hand.getWorldQuaternion(_q);
    _along.set(1, 0, 0).applyQuaternion(rest).applyQuaternion(_q);
    _along.addScaledVector(_up, -_along.dot(_up));
    // The handles point straight up: any way round will do, so it keeps to the fingers' way.
    if (_along.lengthSq() < 0.02) _along.set(0, 0, 1).applyQuaternion(rest).applyQuaternion(_q);
    _along.addScaledVector(_up, -_along.dot(_up)).normalize();
    _m.makeBasis(_along, _up, _way.crossVectors(_along, _up));
    node.quaternion.setFromRotationMatrix(_m).premultiply(_q.invert());
  };
}
