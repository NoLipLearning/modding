import * as THREE from 'three';
import { BODY_SCALE, HAND_SIZE } from '@ci/sim';
import { SEGMENT_BY_NAME, type Variant } from './sculpt/anatomy';
import { chunkOf } from './sculpt/body';

/**
 * Keeps people's hands out of their own heads, and out of walls and cars (`offWalls.ts`). The arm poses were made for a smaller head, and gestures,
 * leaning and head turns pile on top of each other, so a phone at the ear sat in the middle of the skull
 * and crossed arms ran through the chin. After the pose is set, each arm that is too deep in the head or
 * the chest is moved out along the shortest way until it rests on the surface: a face can still be
 * touched, held or hidden in the hands, but not entered.
 */
type Part = 'neck' | 'spine';
type Pivots = Record<
  Part | 'shoulderL' | 'elbowL' | 'handL' | 'shoulderR' | 'elbowR' | 'handR',
  THREE.Object3D
>;

/** Points along the hand and forearm (their own joint's space), how fat the arm is there, how far it may sink in. */
const HAND: readonly (readonly [y: number, r: number])[] = [
  [-0.05 * HAND_SIZE, 0.075 * HAND_SIZE],
  [-0.13 * HAND_SIZE, 0.095 * HAND_SIZE],
  [-0.21 * HAND_SIZE, 0.075 * HAND_SIZE],
];
const FORE: readonly (readonly [y: number, r: number])[] = [
  [-0.07, 0.065],
  [-0.14, 0.065],
];
const SINK: Record<Part, number> = { neck: 0.025, spine: 0.045 };
/** A palm may lie flat on a wall or a counter: only this much of its thickness is kept out. */
const WALL_R = 0.5;
/** How fast an arm goes over to its way round the head (per second): eased, or a small turn of the head flicks a hand. */
const RATE = 13;
/** How fast it comes back once there is nothing in the way (per second), and the most it may turn (radians a second). */
const BACK = 5;
const FASTEST = 7;
/** Enough to settle an arm caught between the chin and the chest. */
const ROUNDS = 10;
const EPS = 0.004;

const _m = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _n = new THREE.Vector3();
const _push = new THREE.Vector3();
const _hand = new THREE.Vector3();
const _want = new THREE.Vector3();
const _a = new THREE.Vector3();
const _q = new THREE.Quaternion();

/** A body is at least this share as far away as the box it was made in (0.4 for a crop top of hair, `armClear.test.ts`). */
export const AWAY = 0.3;
/**
 * How much deeper than it may sink a ball at `p` (in the part's own space) is in it, and the way out in `_n`. Rig units.
 * At most `enough`: 0, and nothing in `_n`. Every arm asks about 15 times in a picture, and mostly nothing is near.
 */
function depthIn(part: Part, p: THREE.Vector3, r: number, v: Variant, enough: number): number {
  const seg = SEGMENT_BY_NAME.get(part)!;
  const [w, h] = chunkOf(part, v.big);
  const least = Math.min(w, h);
  if (!v.big) {
    const [x0, x1, y0, y1, z0, z1] = seg.box;
    const [x, y, z] = [p.x / w, p.y / h, p.z / w];
    if (Math.max(x0 - x, x - x1, y0 - y, y - y1, z0 - z, z - z1) * AWAY * least > r) return 0;
  }
  const at = (x: number, y: number, z: number) => seg.sample(x / w, y / h, z / w, v) * least;
  const d = at(p.x, p.y, p.z);
  const deep = r - d - SINK[part] / BODY_SCALE;
  if (deep <= enough) return 0;
  _n.set(at(p.x + EPS, p.y, p.z) - d, at(p.x, p.y + EPS, p.z) - d, at(p.x, p.y, p.z + EPS) - d);
  if (_n.lengthSq() < 1e-12) _n.set(0, 0, 1);
  _n.normalize();
  return deep;
}

/** What each arm was turned by last time: the shoulder's extra turn and the elbow's. */
export type ArmClear = { t: number; arms: { turn: THREE.Quaternion; bend: number }[] };
export const armClear = (): ArmClear => ({
  t: -1,
  arms: [0, 1].map(() => ({ turn: new THREE.Quaternion(), bend: 0 })),
});
const _raw = new THREE.Quaternion();
const _best = new THREE.Quaternion();

/**
 * Moves the arms (their shoulder and elbow joints) out of the head and chest. `props` are points on what
 * the right hand holds, in the hand's space. Everything is worked out in the chest's space.
 */
export function clearArms(
  piv: Pivots,
  v: Variant,
  props: readonly THREE.Vector3[],
  was: ArmClear,
  t: number,
  /** How deep a spot (in the chest's space) is in a wall, a counter or a car, and in the last one the way out. */
  wall?: (p: THREE.Vector3, shoulder: THREE.Object3D, r: number, out: THREE.Vector3) => number,
): void {
  const dt = t - was.t;
  was.t = t;
  // The first picture, or a jump in the replay: straight there.
  const k = dt < 0 || dt > 0.5 ? 1 : 1 - Math.exp(-RATE * dt);
  piv.neck.updateMatrix();
  const intoHead = _m.copy(piv.neck.matrix).invert();
  for (const s of ['L', 'R'] as const) {
    const sh = piv[`shoulder${s}`];
    const el = piv[`elbow${s}`];
    const hand = piv[`hand${s}`];
    const upper = -el.position.y;
    const fore = -hand.position.y;
    _raw.copy(sh.quaternion);
    const rawBend = el.rotation.x;
    const own = was.arms[s === 'L' ? 0 : 1]!;
    // Start from last time's way round, so an arm stays on the side of the head it went to.
    const keep = k === 1 ? 0 : Math.exp(-BACK * dt);
    sh.quaternion.premultiply(_q.identity().slerp(own.turn, keep));
    el.rotation.x = Math.min(0, rawBend + own.bend * keep);
    let least = Infinity;
    let bestBend = 0;
    for (let round = 0; round <= ROUNDS; round++) {
      sh.updateMatrix();
      el.updateMatrix();
      hand.updateMatrix();
      let worst = 0.002;
      let lever = 1;
      const test = (o: 'el' | 'hand', local: THREE.Vector3, r: number) => {
        const far = (o === 'hand' ? fore : 0) + Math.max(0.03, -local.y);
        if (o === 'hand') local.applyMatrix4(hand.matrix);
        local.applyMatrix4(el.matrix).applyMatrix4(sh.matrix);
        for (const part of ['neck', 'spine'] as const) {
          _a.copy(local);
          if (part === 'neck') _a.applyMatrix4(intoHead);
          const d = depthIn(part, _a, r, v, worst);
          if (d <= worst) continue;
          worst = d;
          lever = far;
          _hand.copy(local).sub(sh.position);
          if (part === 'neck') _n.transformDirection(piv.neck.matrix);
          _push.copy(_n);
        }
        const d = wall ? wall(_a.copy(local), sh, r * WALL_R, _n) : 0;
        if (d <= worst) return;
        worst = d;
        lever = far;
        _hand.copy(local).sub(sh.position);
        _push.copy(_n);
      };
      for (const [y, r] of HAND) test('hand', _p.set(0, y, 0.01), r);
      if (wall) test('hand', _p.set(0, -0.36 * HAND_SIZE, 0.02), 0.03);
      for (const [y, r] of FORE) test('el', _p.set(0, y, 0), r);
      if (s === 'R') for (const p of props) test('hand', _p.copy(p), 0.01);
      // Rounds can chase each other and throw the arm: the shallowest one counts, less a little for how far it went.
      const cost = worst + 0.03 * sh.quaternion.angleTo(_raw);
      if (cost < least) {
        least = cost;
        _best.copy(sh.quaternion);
        bestBend = el.rotation.x;
      }
      if (worst <= 0.002 || round === ROUNDS) break;
      // The spot that is too deep goes out by as much: the elbow opens or closes, the shoulder turns.
      _want.copy(_hand).addScaledVector(_push, Math.min(0.12, worst));
      const reach = Math.max(Math.abs(upper - lever) + 0.02, Math.min(upper + lever - 0.002, _want.length()));
      const bend = Math.acos(
        Math.max(-1, Math.min(1, (reach * reach - upper * upper - lever * lever) / (2 * upper * lever))),
      );
      el.rotation.x = -bend;
      el.updateMatrix();
      _hand.set(0, -lever, 0).applyMatrix4(el.matrix).applyQuaternion(sh.quaternion).normalize();
      sh.quaternion.premultiply(_q.setFromUnitVectors(_hand, _want.normalize()));
    }
    sh.quaternion.copy(_best);
    el.rotation.x = bestBend;
    _q.copy(sh.quaternion).multiply(_raw.invert());
    const most = k === 1 ? Infinity : FASTEST * dt;
    const turn = own.turn.angleTo(_q);
    own.turn.slerp(_q, turn > 1e-6 ? Math.min(k, most / turn) : 1);
    own.bend += Math.max(-most, Math.min(most, (el.rotation.x - rawBend - own.bend) * k));
    sh.quaternion.copy(_raw.invert()).premultiply(own.turn);
    el.rotation.x = rawBend + own.bend;
  }
}
