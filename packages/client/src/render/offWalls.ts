/**
 * Keeps people's arms and guns out of walls, counters and cars (Eric, Dec 24: nothing goes "through bodies or
 * ground"). A pose doesn't know what is in front of the person. So `clearArms` asks here, for every point of an
 * arm, whether it is in something solid and which way out is, and a gun that points into a wall tips up.
 * The boxes are the ones the rules use, so a hand stops where a bullet does, and the panes of the windows, which a
 * bullet goes through (Dec 26: hands and forearms were on the far side of the shop windows).
 */
import * as THREE from 'three';
import { levelGeometry, type Level } from '@ci/shared';
import { STOP_CAR, carSolid, type CarSolid } from '@ci/sim';

export type Solid = {
  /** The middle, and half its size. */
  x: number;
  y: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
  /** A car is turned: the sine and cosine of its yaw. */
  sin: number;
  cos: number;
  /** An ambulance or an engine: people work in through its back and front. */
  open?: boolean;
  /** Any car: somebody sitting in it has their shoulders just over the top of its box. */
  car?: boolean;
  /** Something people sit on: whoever's shoulders are over it is on it, and their arms are left alone. */
  seat?: boolean;
  /** A window's pane: bullets go through it, so it is not one of the rules' boxes, but arms don't. */
  glass?: boolean;
};
const SEATS = /^(streetprop|bench|furniture:(chair|bed|sofa|bench|toilet))$/;
/** How far over a car's box the shoulders of the people in it are, at most (m). On its bonnet is higher. */
const SEATED = 0.36;
/** And over a chair or a bench, which can be lower than its back (m). */
const ON_SEAT = 0.75;

/** Half how thick a pane counts as (m): as deep as the wall round it, because a palm may sink in a little and glass hides nothing. */
const PANE = 0.06;

/** Further than an arm and a long gun reach (m). */
const NEAR = 1.5;
/** The level's boxes by the square (m) somebody near them stands in: a town has thousands. */
const SQUARE = 6;
const key = (x: number, z: number) => Math.floor(x / SQUARE) * 4096 + Math.floor(z / SQUARE);
let walls = new Map<number, Solid[]>();
/** The boxes of the call's own car where it was parked, and whether they count in this picture. */
let parked = new Set<Solid>();
let driven = false;
let cars: Solid[] = [];
/** The same cars in the shape they are drawn in, for whatever lands on one. */
let metal: CarSolid[] = [];
export const carsNow = (): readonly CarSolid[] => metal;

/** All the boxes by their squares, for the code in Unity that needs its own copy (`animalHost.ts`). */
export const wallsNow = (): ReadonlyMap<number, readonly Solid[]> => walls;

/** Called when a level's view is built, like `setTerrain`. */
export function setWalls(level: Level): void {
  walls = new Map();
  parked = new Set();
  driven = false;
  cars = [];
  metal = [];
  const own = level.props.find((p) => p.id === STOP_CAR)?.pos;
  const { colliders, glass } = levelGeometry(level);
  const add = (s: Solid) => {
    const at = (v: number) => Math.floor(v / SQUARE);
    for (let i = at(s.x - s.hx - NEAR); i <= at(s.x + s.hx + NEAR); i++)
      for (let j = at(s.z - s.hz - NEAR); j <= at(s.z + s.hz + NEAR); j++) {
        const k = i * 4096 + j;
        const here = walls.get(k);
        if (here) here.push(s);
        else walls.set(k, [s]);
      }
  };
  for (const c of colliders) {
    const s: Solid = { ...c.center, hx: c.half.x, hy: c.half.y, hz: c.half.z, sin: 0, cos: 1, car: c.tag === 'car', seat: SEATS.test(c.tag) }; // prettier-ignore
    if (own && c.tag === 'car' && Math.hypot(s.x - own.x, s.z - own.z) < 0.6) parked.add(s);
    add(s);
  }
  // Only windows have a pane: a doorway has none, so arms go out through an open door.
  for (const { center, half } of glass)
    add({ ...center, hx: Math.max(PANE, half.x), hy: half.y, hz: Math.max(PANE, half.z), sin: 0, cos: 1, glass: true }); // prettier-ignore
}

type CarAt = {
  pos: { x: number; y: number; z: number };
  yaw: number;
  suv?: true;
  ambulance?: boolean;
  engine?: true;
  hirail?: true;
  stopped?: true;
  speed?: number;
};
/** Half a car's width and length, and how high it is solid: up to the windows, which can be open. */
const sizeOf = (c: CarAt): [number, number, number] =>
  c.engine
    ? [1.2, 3.4, 2.4]
    : c.ambulance
      ? [0.98, 2.35, 2.3]
      : c.hirail
        ? [0.9, 2.85, 0.95]
        : [0.88, 2.28, 0.86];
/** The cars where they are in this picture. */
export function setCarsAt(list: readonly CarAt[] | undefined): void {
  // The call's stopped car is in the level too, where it was parked: one that can drive is where it is now.
  driven = !!list?.some((c) => c.stopped);
  metal = (list ?? []).map((c) =>
    carSolid({ ...c, speed: c.speed ?? 0, ...(c.hirail ? { half: { x: 0.92, z: 2.95 } } : {}) }),
  );
  cars = (list ?? []).map((c) => {
    const [hx, hz, top] = sizeOf(c);
    const open = !!(c.engine || c.ambulance);
    return { x: c.pos.x, y: c.pos.y + top / 2 + 0.1, z: c.pos.z, hx, hy: top / 2 - 0.1, hz, sin: Math.sin(c.yaw), cos: Math.cos(c.yaw), open, car: true }; // prettier-ignore
  });
}

/** The level's boxes round a spot, without the cars and the window panes. */
export const wallsBy = (x: number, z: number): readonly Solid[] =>
  (walls.get(key(x, z)) ?? []).filter((s) => !s.car && !s.glass);

export function solidsBy(p: THREE.Vector3): Solid[] {
  const by = (s: Solid) => {
    const r = s.sin || s.open ? Math.max(s.hx, s.hz) : 0;
    return (
      Math.abs(p.x - s.x) < (r || s.hx) + NEAR &&
      Math.abs(p.z - s.z) < (r || s.hz) + NEAR &&
      Math.abs(p.y - s.y) < s.hy + NEAR
    );
  };
  const here = walls.get(key(p.x, p.z)) ?? [];
  return [...here.filter((s) => by(s) && !(driven && parked.has(s))), ...cars.filter(by)];
}

const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const into = (s: Solid, w: THREE.Vector3, out: THREE.Vector3) => {
  const dx = w.x - s.x;
  const dz = w.z - s.z;
  return out.set(dx * s.cos - dz * s.sin, w.y - s.y, dx * s.sin + dz * s.cos);
};

/**
 * How deep a point `w` is in any of them (m), and in `n` the way out. `from` is the shoulder: an arm goes back
 * out of the side it came in by, and somebody whose shoulder is inside (in a car seat) is left alone.
 */
export function deepIn(
  near: readonly Solid[],
  w: THREE.Vector3,
  from: THREE.Vector3,
  r: number,
  n: THREE.Vector3,
): number {
  let deep = 0;
  for (const s of near) {
    into(s, w, _p);
    into(s, from, _s);
    const half = [s.hx, s.hy, s.hz] as const;
    if ((s.car || s.seat) && Math.abs(_s.x) < s.hx && Math.abs(_s.z) < s.hz) {
      if (_s.y < s.hy + (s.seat ? ON_SEAT : SEATED)) continue;
    }
    let best = 0;
    let axis = -1;
    // The side the line from the shoulder goes in by. A gun can be right through a thin wall and out of the back.
    for (let k = 0; k < 3; k++) {
      const at = _s.getComponent(k);
      const side = Math.sign(at) || 1;
      const start = side * at - half[k]!;
      const past = half[k]! + r - side * _p.getComponent(k);
      if (start < 0 || past <= 0 || (k === 1 && at < 0)) continue;
      const u = Math.min(1, start / Math.max(1e-6, start + past - r));
      const hits = [0, 1, 2].every(
        (o) =>
          o === k ||
          Math.abs(_s.getComponent(o) + (_p.getComponent(o) - _s.getComponent(o)) * u) <= half[o]! + r,
      );
      if (!hits) continue;
      if (s.open && k === 2) break;
      [best, axis] = [past, k];
      break;
    }
    if (axis < 0 || best <= deep) continue;
    deep = best;
    const sign = Math.sign(_s.getComponent(axis));
    if (axis === 1) n.set(0, sign, 0);
    else if (axis === 0) n.set(sign * s.cos, 0, -sign * s.sin);
    else n.set(sign * s.sin, 0, sign * s.cos);
  }
  return deep;
}

const _tip = new THREE.Vector3();
const _grip = new THREE.Vector3();
const _n = new THREE.Vector3();
const _far = new THREE.Vector3();
const _axis = new THREE.Vector3();
const _hand = new THREE.Quaternion();
/** How fast it tips (per second), and the most it may turn (radians a second): a gun swings up, it doesn't snap. */
const TIP_RATE = 13;
const TIP_FASTEST = 7;
/** How the thing in somebody's fist was tipped last time. */
export type Tip = { t: number; q: THREE.Quaternion; angle: number };
export const createTip = (): Tip => ({ t: -1, q: new THREE.Quaternion(), angle: 0 });
/** The furthest something in a fist is tipped, and in how many steps. */
const TIP_MOST = 1.6;
const STEPS = 16;

/**
 * Tips what is in the fist (`held`, whose space `corners` are in) until it is out of the wall and out of the
 * ground: a long gun held close to a wall goes muzzle up, and a big thing by the leg swings clear of the floor.
 */
export function tipUp(
  held: THREE.Object3D,
  corners: readonly THREE.Vector3[],
  near: readonly Solid[],
  from: THREE.Vector3,
  floor: (x: number, z: number) => number,
  was: Tip,
  t: number,
): void {
  was.angle = tipTo(held, corners, near, from, floor, was.angle);
  const dt = t - was.t;
  was.t = t;
  // The first picture, or a jump in the replay: straight there.
  if (dt < 0 || dt > 0.5) return void was.q.copy(held.quaternion);
  const far = was.q.angleTo(held.quaternion);
  if (far > 1e-6)
    was.q.slerp(held.quaternion, Math.min(1 - Math.exp(-TIP_RATE * dt), (TIP_FASTEST * dt) / far));
  held.quaternion.copy(was.q);
}

/** Tips it all the way, and says how far that was. `last` is how far it was tipped a moment ago. */
function tipTo(
  held: THREE.Object3D,
  corners: readonly THREE.Vector3[],
  near: readonly Solid[],
  from: THREE.Vector3,
  floor: (x: number, z: number) => number,
  last: number,
): number {
  held.quaternion.identity();
  if (!corners.length) return 0;
  held.updateWorldMatrix(true, false);
  _grip.setFromMatrixPosition(held.matrixWorld);
  let far = 0;
  const deep = () => {
    let d = 0;
    for (const c of corners) {
      _tip.copy(c).applyMatrix4(held.matrixWorld);
      d = Math.max(d, floor(_tip.x, _tip.z) - _tip.y, deepIn(near, _tip, from, 0, _n));
    }
    return d;
  };
  let least = deep();
  // Tipped already: it stays up until there is really room.
  if (least < (last ? 0.005 : 0.03)) return 0;
  for (const c of corners) {
    _tip.copy(c).applyMatrix4(held.matrixWorld).sub(_grip);
    if (_tip.lengthSq() > far) {
      far = _tip.lengthSq();
      _far.copy(_tip);
    }
  }
  // Round the level line across the way it points: its far end rises.
  _axis.set(-_far.z, 0, _far.x);
  if (_axis.lengthSq() < 1e-6) return 0;
  _axis.normalize();
  held.parent!.getWorldQuaternion(_hand);
  _axis.applyQuaternion(_hand.invert());
  const at = (angle: number) => {
    held.quaternion.setFromAxisAngle(_axis, angle);
    held.updateWorldMatrix(false, false);
    return deep();
  };
  let best = 0;
  // What did a moment ago still does, unless another way is clearly better: or it goes back and forth.
  if (last) {
    const d = at(last);
    if (d < least) [least, best] = [d - 0.01, last];
  }
  for (let i = 1; i <= STEPS && least > 0.02; i++) {
    const angle = (i / STEPS) * TIP_MOST;
    const d = at(angle);
    if (d < least - 0.004) [least, best] = [d, angle];
  }
  held.quaternion.setFromAxisAngle(_axis, best);
  return best;
}
