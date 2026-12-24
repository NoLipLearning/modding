import * as THREE from 'three';
import { BODY_SCALE, type JointName } from '@ci/sim';
import { hangs, type Carrier } from './heldMotion';

/**
 * Keeps a carried bag out of the person carrying it. A bag that hangs beside the leg is as wide as the leg,
 * so with the arm straight down it sat in the hip and every step went through it. People hold a full bag a
 * little away from themselves and hardly swing that arm, and so they do here: the bag is slid out from the
 * body until all of it is clear, and the shoulder and elbow follow the hand. Next to a wall or in a doorway
 * it comes round to the front instead. Works for any thing whose grip says `hangs`,
 * on any body, and for the grocery bag hugged to the chest.
 */
type Joint = THREE.Object3D;
export type BagArm = { shoulder: Joint; elbow: Joint };
/** The parts a bag can get into, and how far from its joint each one reaches (rig units). */
const PARTS: readonly (readonly [JointName, number])[] = [
  ['spine', 0.75],
  ['hips', 0.5],
  ['hipL', 0.6],
  ['hipR', 0.6],
  ['kneeL', 0.6],
  ['kneeR', 0.6],
];
/** Daylight between the bag and the body, and between the bag and the ground (m). */
const GAP = 0.012;
const FLOOR = 0.04;
/** More of it in front, where the knees come up. */
const KNEES = 0.035;
/** How far a hugged bag may press into the clothes (m). */
const SINK = 0.01;
/** The furthest a bag is held away (m), and what is left of the arm's own swing with a bag in the hand. */
const MOST = 0.62;
const SWING = 0.3;
/** How straight an arm with a bag on it is. */
const STRAIGHT = 0.97;
/** How fast the bag goes out, comes back in, and goes round to the front (per second). */
const OUT = 24;
const IN = 0.8;
const ROUND = 5;
/** Points closer together than this on the bag count as one (m). */
const GRAIN = 0.04;

export type BagHold = { t: number; out: number; front: number; carrier: Carrier | null };
export const bagHold = (): BagHold => ({ t: -1, out: 0, front: 0, carrier: null });

const UP = new THREE.Vector3(0, 1, 0);
const _p = new THREE.Vector3();
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _at = new THREE.Vector3();
const _to = new THREE.Vector3();
const _hips = new THREE.Vector3();
const _s = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _right = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _turn = new THREE.Quaternion();
const _scale = new THREE.Vector3();

/** Points all over a thing, in the space of `spot`: below the fist when it hangs from it (`top`), not its handles. */
export function shellOf(spot: THREE.Object3D, top = Infinity): THREE.Vector3[] {
  const seen = new Map<string, THREE.Vector3>();
  const add = (p: THREE.Vector3) => {
    if (p.y > top) return;
    const key = `${Math.round(p.x / GRAIN)} ${Math.round(p.y / GRAIN)} ${Math.round(p.z / GRAIN)}`;
    const old = seen.get(key);
    // The outermost of the ones that share a spot.
    if (!old || p.x * p.x + p.z * p.z > old.x * old.x + old.z * old.z) seen.set(key, p.clone());
  };
  const into = (o: THREE.Object3D, m: THREE.Matrix4) => {
    for (const c of o.children) {
      c.updateMatrix();
      const at = m.clone().multiply(c.matrix);
      const mesh = c as THREE.Mesh;
      if (mesh.isMesh) {
        const pos = mesh.geometry.getAttribute('position');
        const { index } = mesh.geometry;
        const n = index?.count ?? pos.count;
        const corner = (i: number, v: THREE.Vector3) =>
          v.fromBufferAttribute(pos, index ? index.getX(i) : i).applyMatrix4(at);
        for (let i = 0; i + 2 < n; i += 3) {
          corner(i, _a);
          corner(i + 1, _b);
          corner(i + 2, _c);
          const long = Math.max(_a.distanceTo(_b), _b.distanceTo(_c), _c.distanceTo(_a));
          const k = Math.min(16, Math.ceil(long / GRAIN));
          for (let u = 0; u <= k; u++)
            for (let v = 0; u + v <= k; v++)
              add(_p.copy(_a).multiplyScalar(1 - (u + v) / k).addScaledVector(_b, u / k).addScaledVector(_c, v / k)); // prettier-ignore
        }
      }
      into(c, at);
    }
  };
  into(spot, new THREE.Matrix4());
  return [...seen.values()];
}

/** The lowest a thing reaches below the fist when it is turned by `q` (its own units, never above it). */
function bottomOf(shell: readonly THREE.Vector3[], q: THREE.Quaternion): number {
  let y = 0;
  for (const p of shell) y = Math.min(y, _c.copy(p).applyQuaternion(q).y);
  return y;
}

/**
 * The side of a thing that faces back along `dir`, turned by `q` and `size` times as big: whatever it is slid
 * clear of along `dir`, that side is the last to come out.
 */
function nearSide(
  shell: readonly THREE.Vector3[],
  q: THREE.Quaternion,
  size: number,
  dir: THREE.Vector3,
): THREE.Vector3[] {
  _a.crossVectors(UP, dir).normalize();
  _b.crossVectors(dir, _a);
  const best = new Map<number, { p: THREE.Vector3; d: number }>();
  for (const s of shell) {
    _c.copy(s).multiplyScalar(size).applyQuaternion(q);
    const key = Math.round(_c.dot(_a) / GRAIN) * 1000 + Math.round(_c.dot(_b) / GRAIN);
    const d = _c.dot(dir);
    const old = best.get(key);
    if (!old) best.set(key, { p: _c.clone(), d });
    else if (d < old.d) {
      old.d = d;
      old.p.copy(_c);
    }
  }
  return [...best.values()].map((b) => b.p);
}

/**
 * Moves the arm so that what hangs from its fist is clear of the body and the ground. `depth` is how far
 * outside a part of the body a spot is (its joint's space), `wall` how deep a spot is in a wall (world space).
 */
export function clearBag(
  arm: BagArm,
  spot: THREE.Object3D,
  shell: readonly THREE.Vector3[],
  piv: Partial<Record<JointName, Joint>>,
  root: THREE.Object3D,
  depth: (part: JointName, p: THREE.Vector3) => number,
  floor: (x: number, z: number) => number,
  wall: ((p: THREE.Vector3) => number) | undefined,
  rest: THREE.Quaternion,
  was: BagHold,
  t: number,
  /** How far the pose has the arm up in front, 0 (it hangs) to 1. */
  raised: number,
  /** Held to the chest in one arm instead: it rests on the body, whichever way the arm turns it. */
  hugged = false,
): void {
  const dt = t - was.t;
  was.t = t;
  // The first picture, or a jump in the replay: straight there.
  const cut = dt < 0 || dt > 0.5;
  root.updateWorldMatrix(true, true);
  const forward = (was.carrier?.forward ?? new THREE.Vector3()).setFromMatrixColumn(root.matrixWorld, 2);
  forward.setY(0).normalize();
  const away = was.carrier?.away ?? new THREE.Vector3();
  was.carrier = { forward, away };
  _right.crossVectors(UP, forward).multiplyScalar(Math.sign(arm.shoulder.position.x) || -1);

  const { shoulder, elbow } = arm;
  _s.setFromMatrixPosition(shoulder.matrixWorld);
  const fist = () => _at.setFromMatrixPosition(spot.matrixWorld);
  fist();
  const hips = _hips.setFromMatrixPosition(piv.hips!.matrixWorld);
  const side = _p.copy(_at).sub(hips).dot(_right);
  let ahead = _p.dot(forward);
  // Beside the leg: the arm hardly swings with a bag on it. Held up in front, it stays as posed.
  const low = hugged ? 0 : 1 - raised;
  ahead *= 1 - low * (1 - SWING);
  // Which way is out: to the side of the leg, or forward from the belly.
  const own = hugged ? 1 : Math.atan2(Math.max(0, ahead - 0.12) * 2, Math.max(0.05, side)) / (Math.PI / 2);

  // And it hangs all but straight, at one height whatever the legs are doing.
  const elbowAt = _a.setFromMatrixPosition(elbow.matrixWorld);
  const long = (elbowAt.distanceTo(_s) + elbowAt.distanceTo(_at)) * STRAIGHT;
  const across = Math.min(
    long * 0.95,
    Math.abs(side + was.out) - Math.abs(_p.copy(_s).sub(hips).dot(_right)),
  );
  const height = _at.y + (_s.y - Math.sqrt(long * long - across * across) - _at.y) * low;

  const quat = hugged ? spot.getWorldQuaternion(_q) : hangs(spot.parent!, rest, UP, forward, _q);
  const gap = hugged ? -SINK : 0;
  const daylight = hugged ? 0 : GAP + KNEES * was.front;
  const size = spot.parent!.getWorldScale(_scale).x;
  const lowest = bottomOf(shell, quat) * size;
  const parts = PARTS.flatMap(([name, reach]) => {
    const o = piv[name];
    if (!o) return [];
    const into = o.matrixWorld.clone().invert();
    return [{ name, into, far: reach + 0.05 }];
  });
  /** How far a bag at `at` has to go before it can be clear of the body (m). */
  const inBody = (at: THREE.Vector3, points: readonly THREE.Vector3[]) => {
    let d = -1;
    for (const { name, into, far } of parts)
      for (const p of points) {
        _p.copy(p).add(at).applyMatrix4(into);
        if (_p.lengthSq() < far * far) d = Math.max(d, gap - depth(name, _p) * BODY_SCALE);
      }
    return d;
  };
  /** Where the fist goes with the bag `front` of the way round to the front, and how far out it had to be moved. */
  const place = (front: number, least: number, out: THREE.Vector3): number => {
    const turn = Math.min(1, Math.max(own, front)) * (Math.PI / 2);
    _dir.copy(_right).multiplyScalar(Math.cos(turn)).addScaledVector(forward, Math.sin(turn));
    const round = Math.max(0, front - own);
    out.copy(hips).setY(height).addScaledVector(_right, side * (1 - round * 0.7)).addScaledVector(forward, ahead); // prettier-ignore
    const points = nearSide(shell, quat, size, _dir);
    // On from where it was a moment ago: that will nearly always do.
    let gone = Math.max(0, least - daylight);
    out.addScaledVector(_dir, gone);
    for (let i = 0; i < 40 && gone < MOST; i++) {
      const d = inBody(out, points);
      if (d <= 0.001) break;
      // Along the way out it is at least this much further.
      const step = Math.min(Math.max(d, 0.004), MOST - gone);
      gone += step;
      out.addScaledVector(_dir, step);
    }
    // The body's own measure goes flat just off the skin, so the daylight comes on top of touching.
    out.addScaledVector(_dir, daylight);
    return gone + daylight;
  };
  const inWall = (at: THREE.Vector3) => {
    let d = 0;
    if (!wall) return d;
    // The side away from the body gets to the wall first.
    const outer = nearSide(shell, quat, size, _dir.negate());
    _dir.negate();
    for (const p of outer) d = Math.max(d, wall(_p.copy(p).add(at)));
    return d;
  };

  // No room beside them: round to the front, and back again once there is.
  let want = 0;
  if (wall) {
    place(0, 0, _to);
    const beside = inWall(_to);
    if (beside > (was.front > 0.5 ? 0.0 : 0.02)) {
      place(1, 0, _to);
      if (inWall(_to) < beside - 0.02) want = 1;
    }
  }
  was.front = cut ? want : was.front + (want - was.front) * (1 - Math.exp(-ROUND * dt));
  const held = cut ? 0 : was.out * Math.exp(-IN * dt);
  const need = place(was.front, held, _to);
  was.out = cut || need < held ? Math.max(need, held) : held + (need - held) * (1 - Math.exp(-OUT * dt));
  if (was.out < need) _to.addScaledVector(_dir, was.out - need);
  away.copy(_dir);
  if (!hugged) _to.y = Math.max(_to.y, floor(_to.x, _to.z) + FLOOR - lowest);

  // The arm follows: the elbow opens or bends, the shoulder turns. The fist is not quite in line with the
  // forearm, so it is put right again from where it ended up.
  for (let i = 0; i < 3; i++) {
    _s.setFromMatrixPosition(shoulder.matrixWorld);
    const joint = _a.setFromMatrixPosition(elbow.matrixWorld);
    const upper = joint.distanceTo(_s);
    const fore = joint.distanceTo(fist());
    if (_at.distanceTo(_to) < 0.003) break;
    _b.copy(_to).sub(_s);
    // Too far for a straight arm: the hand comes up, so the bag still goes all the way out.
    const most = upper + fore - 0.004;
    const flat = Math.min(most - 0.01, Math.hypot(_b.x, _b.z));
    if (_b.length() > most) _b.y = -Math.sqrt(most * most - flat * flat);
    const long = Math.max(Math.abs(upper - fore) + 0.02, Math.min(most, _b.length()));
    const now = _at.distanceTo(_s);
    const bendOf = (d: number) =>
      Math.acos(Math.max(-1, Math.min(1, (d * d - upper * upper - fore * fore) / (2 * upper * fore))));
    elbow.rotation.x = Math.min(0, elbow.rotation.x - (bendOf(long) - bendOf(now)));
    shoulder.updateWorldMatrix(false, true);
    const from = fist().sub(_s).normalize();
    // In the chest's space, where the shoulder turns.
    _turn.setFromUnitVectors(from, _b.normalize());
    shoulder.parent!.getWorldQuaternion(_q);
    shoulder.quaternion.premultiply(_turn.premultiply(_q.clone().invert()).multiply(_q));
    shoulder.updateWorldMatrix(false, true);
  }
}
