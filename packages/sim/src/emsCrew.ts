import { damp, wrapAngle, type Vec3 } from '@ci/shared';
import { findPath, walkable } from './nav';
import { POSES } from './skeleton';
import { CAR_HALF, carPoint, collideCars } from './vehicle';
import { openDoors, walkStep } from './walk';
import { solidsNearPoint } from './colliderGrid';
import { geometryNow } from './stopCar';
import { collide } from './player';
import { DT, type Vehicle, type World } from './types';
import type { EmsOutcome } from './ems';
import { roundPeople } from './emsBeside';
import { cotWay, pushAlong, type CotSpot } from './cotPath';
import { medicPose, type MedicAct } from './emsPose';
import type { Step } from './emsCare';

/** The ambulance crew on foot (see `ems.ts`): walking round walls and parked cars, and their poses and lines. */

/** How far ahead of the medic pushing it the gurney's middle is. */
export const GURNEY_REACH = 1.4;
/** Half the gurney's width and length. */
export const GURNEY_HALF = { x: 0.33, z: 0.95 };
/**
 * Where all of it does not fit flat, it is stood on its foot end, patient and all, and walked round the corner
 * (Eric, Dec 25: "nobody walks through things"). How far over (radians), and how much floor it then takes:
 * half its length, and how far its middle is from whoever pushes it.
 */
export const UPRIGHT = 1.2;
export const cotHalf = (tilt = 0): number => GURNEY_HALF.z * Math.cos(tilt) + 0.22 * Math.sin(tilt);
/** How far it is raised then (m), so that it stands on its foot wheels and its push bar clears the floor. */
export const cotLift = (deck: number, tilt = 0): number =>
  tilt ? Math.max(0.72 * Math.sin(tilt), Math.sin(tilt) - (deck + 0.1) * Math.cos(tilt) + 0.02) : 0;
export const cotReach = (tilt = 0): number => 0.45 + 0.05 * Math.sin(tilt) + cotHalf(tilt);
/** Brisk: playtest said the crew felt slow, and an emergency should feel urgent. */
const WALK = 3.1;
const PUSH = 2.6;
export const RADIUS = 0.3;

export type Medic = {
  pos: Vec3;
  yaw: number;
  pose: number[];
  blend: number[];
  path: Vec3[];
  /** Where that path was planned to, and when. */
  goal?: { to: Vec3; at: number; moved: { x: number; z: number; t: number; stuck?: number } };
  /** Heading to turn to once there (null: keep facing the way they walked). */
  face: number | null;
  act: MedicAct;
  /** When they started doing it. */
  since: number;
  /** What they still have to do for this patient, in order (see `emsCare.ts`). */
  todo: Step[];
  /** Part way through the first of them. */
  busy?: boolean;
  runPhase: number;
  /** Has the jump bag. */
  bag?: boolean;
  /** Metres off the ground: climbing into the ambulance, or sat in it. */
  up?: number;
  /** Where they were as they began to climb in. */
  climbFrom?: Vec3 & { yaw: number };
  /** Sat in the ambulance: where, in its own frame. Out of reach, and nothing hits them. */
  seat?: { x: number; z: number; turn: number };
  /** Where they step down to, getting out. */
  out?: { pos: Vec3; yaw: number; land: Vec3 };
  /** On the way into or out of that seat: where from, and since when. */
  hop?: { pos: Vec3; yaw: number; up: number; at: number };
  /** Busy with a door of it: which side's (0: the back), on the way in or out, since when, and sat down since when. */
  door?: { side: 1 | -1 | 0; way: 'in' | 'out'; at: number; sat?: number };
  /** The way with the stretcher in front of them (cotPath.ts), for which `goal` and which look at it; null: none found. */
  cot?: { goal: Medic['goal']; look: number; until: number; way: CotSpot[] | null; part: boolean };
  /** Pushing the stretcher up against something: for how long by now (s), and until when they lift it through. */
  jam?: { s: number; free: number; n: number };
  /** Where the one pushing was last getting anywhere, since when, and until when they just go. */
  slow?: { x: number; z: number; t: number; go: number };
  /** Lifting it over a rail: to here. */
  over?: Vec3;
  /** Gone for good (off with the ambulance, or out the way they came). */
  gone: boolean;
  /** Shot (friendly fire): lies where he fell, and the crew stops work. */
  down?: boolean;
};

export function newMedic(pos: Vec3, yaw: number): Medic {
  return {
    pos: { ...pos, y: 0 },
    yaw,
    pose: POSES.idle.slice(),
    blend: POSES.idle.slice(),
    path: [],
    face: null,
    act: 'stand',
    since: 0,
    todo: [],
    runPhase: 0,
    gone: false,
  };
}

/** Starts doing it (unless they already are). */
export function doing(world: World, m: Medic, act: MedicAct): void {
  if (m.act === act) return;
  m.act = act;
  m.since = world.t;
}

export const towards = (from: Vec3, to: Vec3) => Math.atan2(to.x - from.x, to.z - from.z);
export const ahead = (p: Vec3, yaw: number, d: number): Vec3 => ({
  x: p.x + Math.sin(yaw) * d,
  y: 0,
  z: p.z + Math.cos(yaw) * d,
});
/** `d` metres to the right of someone at `p` facing `yaw`. */
export const sideStep = (p: Vec3, yaw: number, d: number): Vec3 => ahead(p, yaw - Math.PI / 2, d);
export const standable = (world: World, p: Vec3) => walkable(world.level, p, p);

/**
 * Walks a medic to `to` (round walls and parked cars), to face `face` once there. True once they are, or
 * once it has taken longer than `limit`: something is in the way, and they work from where they are.
 */
export function goTo(world: World, m: Medic, to: Vec3, face: number | null, limit = 25): boolean {
  m.face = face;
  if (!m.goal || Math.hypot(m.goal.to.x - to.x, m.goal.to.z - to.z) > 0.35) {
    // Keeping up with something that moves is still the same walk: with a fresh start every step they never noticed
    // that they were caught on a door, and stood there while the stretcher drove off.
    const same = m.goal && m.path.length && Math.hypot(m.goal.to.x - to.x, m.goal.to.z - to.z) < 0.8;
    const moved = same ? m.goal!.moved : { x: m.pos.x, z: m.pos.z, t: world.t };
    m.goal = { to: { ...to }, at: world.t, moved };
    m.path = roundPeople(world, m.pos, wayTo(world, m.pos, to));
  }
  if (!m.path.length) return true;
  const was = m.goal.moved;
  if (Math.hypot(m.pos.x - was.x, m.pos.z - was.z) > 0.4)
    m.goal.moved = { x: m.pos.x, z: m.pos.z, t: world.t };
  // (Turning the stretcher right round takes a while.)
  else if (world.t - was.t > (m.cot?.way && m.cot.goal === m.goal ? 2.6 : 1.2)) {
    // Getting nowhere: another look at the way from here, and that is near enough if it is only a step off.
    // Three looks and still no way through: they make do from here.
    was.stuck = (was.stuck ?? 0) + 1;
    if (Math.hypot(m.pos.x - to.x, m.pos.z - to.z) < 0.7 || was.stuck > 3) m.path = [];
    else m.path = roundPeople(world, m.pos, wayTo(world, m.pos, to));
    was.t = world.t;
  }
  if (world.t - m.goal.at < limit) return false;
  m.path = [];
  return true;
}

/** The way on foot from one spot to another, round walls and parked cars. */
export const wayTo = (world: World, from: Vec3, to: Vec3): Vec3[] =>
  aroundCars(world, from, findPath(world.level, from, to) ?? [{ ...to }]);

/** A car's frame: x to its left, z forward. */
export function toLocal(car: Vehicle, p: Vec3): { x: number; z: number } {
  const s = Math.sin(car.yaw);
  const c = Math.cos(car.yaw);
  const dx = p.x - car.pos.x;
  const dz = p.z - car.pos.z;
  return { x: dx * c - dz * s, z: dx * s + dz * c };
}

/** How far outside the car a spot is (m): negative inside it. */
export function clearance(car: Vehicle, p: Vec3): number {
  const l = toLocal(car, p);
  const half = car.half ?? CAR_HALF;
  return Math.max(Math.abs(l.x) - half.x, Math.abs(l.z) - half.z);
}
/** The ground segment a-b passes through the car, with a little room to spare unless it starts or ends that close. */
export function crosses(car: Vehicle, a: Vec3, b: Vec3): boolean {
  const la = toLocal(car, a);
  const lb = toLocal(car, b);
  const half = car.half ?? CAR_HALF;
  const pad = Math.max(0, Math.min(0.4, clearance(car, a) - 0.02, clearance(car, b) - 0.02));
  const hx = half.x + pad;
  const hz = half.z + pad;
  let t0 = 0;
  let t1 = 1;
  for (const [p, q, h] of [
    [la.x, lb.x, hx],
    [la.z, lb.z, hz],
  ] as const) {
    const d = q - p;
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(p) > h) return false;
      continue;
    }
    let u0 = (-h - p) / d;
    let u1 = (h - p) / d;
    if (u0 > u1) [u0, u1] = [u1, u0];
    t0 = Math.max(t0, u0);
    t1 = Math.min(t1, u1);
    if (t0 > t1) return false;
  }
  return true;
}

/** The shortest way round one car from `a` to `b`: the corners to turn at. */
function roundIt(world: World, car: Vehicle, a: Vec3, b: Vec3): Vec3[] {
  const half = car.half ?? CAR_HALF;
  const [hx, hz] = [half.x + 0.75, half.z + 0.75];
  const corners = [
    [hx, hz],
    [hx, -hz],
    [-hx, -hz],
    [-hx, hz],
  ].map(([x, z]) => carPoint(car, { x: x!, z: z! }));
  let best: Vec3[] = [];
  let bestD = Infinity;
  for (let i = 0; i < 4; i++)
    for (const dir of [1, 3]) {
      const way: Vec3[] = [];
      let d = 0;
      let from = a;
      if (crosses(car, a, corners[i]!)) break;
      for (let n = 0; n < 4; n++) {
        const k = (i + n * dir) % 4;
        way.push(corners[k]!);
        // One that is up against a wall will do if there is no other way.
        d += Math.hypot(corners[k]!.x - from.x, corners[k]!.z - from.z);
        if (!walkable(world.level, from, corners[k]!)) d += 50;
        from = corners[k]!;
        if (crosses(car, from, b)) continue;
        d += Math.hypot(b.x - from.x, b.z - from.z) + (walkable(world.level, from, b) ? 0 : 20);
        if (d < bestD) {
          bestD = d;
          best = way;
        }
        break;
      }
    }
  return best;
}

/** Adds corners to a walking path so it goes round parked cars instead of through them. */
function aroundCars(world: World, from: Vec3, path: Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  const todo = path.map((p) => ({ ...p }));
  let a = from;
  // Right up against one already (just out of its door): a step clear of it first.
  const by = world.cars.find((c) => clearance(c, a) < 0.05);
  if (by) {
    const l = toLocal(by, a);
    const half = by.half ?? CAR_HALF;
    a =
      half.x - Math.abs(l.x) < half.z - Math.abs(l.z)
        ? carPoint(by, { x: Math.sign(l.x || 1) * (half.x + 0.5), z: l.z })
        : carPoint(by, { x: l.x, z: Math.sign(l.z || 1) * (half.z + 0.5) });
    out.push(a);
  }
  for (let guard = 0; todo.length && guard < 24; guard++) {
    const b = todo[0]!;
    const car = world.cars.find((c) => crosses(c, a, b));
    if (!car) {
      out.push(b);
      a = b;
      todo.shift();
      continue;
    }
    const way = roundIt(world, car, a, b);
    if (!way.length) {
      // Nowhere to go but through: whatever they are after is inside it.
      out.push(b);
      a = b;
      todo.shift();
      continue;
    }
    out.push(way[0]!);
    a = way[0]!;
    todo.unshift(...way.slice(1));
    // From the last corner on, round whatever else is in the way.
    const last = way.at(-1)!;
    if (!walkable(world.level, last, b)) {
      const on = findPath(world.level, last, b);
      if (on && on.length > 1) todo.splice(way.length - 1, 0, ...on.slice(0, -1));
    }
  }
  return out.concat(todo);
}

/** How far in the space of the stretcher somebody is (m, with a little room round it): 0 or less is clear of it. */
export function cotDepth(p: Vec3, g: { pos: Vec3; yaw: number; tilt?: number }): number {
  const [s, c] = [Math.sin(g.yaw), Math.cos(g.yaw)];
  const [dx, dz] = [p.x - g.pos.x, p.z - g.pos.z];
  return Math.min(
    GURNEY_HALF.x + 0.1 - Math.abs(dx * c - dz * s),
    cotHalf(g.tilt) + 0.05 - Math.abs(dx * s + dz * c),
  );
}
/** How far a spot has to move to be next to the stretcher instead of in it. */
export function besideCot(p: Vec3, g: { pos: Vec3; yaw: number; tilt?: number }): { x: number; z: number } {
  if (cotDepth(p, g) <= 0) return { x: 0, z: 0 };
  const [s, c] = [Math.sin(g.yaw), Math.cos(g.yaw)];
  const across = (p.x - g.pos.x) * c - (p.z - g.pos.z) * s;
  const by = Math.sign(across || 1) * (GURNEY_HALF.x + 0.12) - across;
  return { x: by * c, z: -by * s };
}
/** In the space of the stretcher itself, or about to be. */
export const inGurney = (p: Vec3, g: { pos: Vec3; yaw: number; tilt?: number }): boolean =>
  cotDepth(p, g) > 0;

/** On his way past somebody: `p` moves out of `o`, a little sideways, slower than anybody walks. */
export function stepRound(world: World, p: Vec3, o: Vec3, room: number): void {
  const [dx, dz] = [p.x - o.x, p.z - o.z];
  const d = Math.hypot(dx, dz);
  if (d >= room) return;
  const k = Math.min(room - d, 1.8 * DT);
  const [ux, uz] = d > 0.01 ? [dx / d, dz / d] : [1, 0];
  for (const [x, z] of [
    [ux - uz * 0.6, uz + ux * 0.6],
    [ux + uz * 0.6, uz - ux * 0.6],
  ] as const) {
    const to = { x: p.x + x * k, y: p.y, z: p.z + z * k };
    if (world.cars.some((c) => clearance(c, to) < RADIUS - 0.05)) continue;
    if (!standable(world, to)) {
      // Close by a wall already: as long as they stay out of it.
      if (standable(world, p)) continue;
      const out = { ...to };
      collide(
        out,
        RADIUS,
        solidsNearPoint(geometryNow(world).solids, to.x, to.z, RADIUS),
        world.level.bounds,
      );
      if (Math.hypot(out.x - to.x, out.z - to.z) > 0.01) continue;
    }
    p.x = to.x;
    p.z = to.z;
    return;
  }
}

/** The outline of the stretcher, and the middle of it: [across, along]. */
const COT: readonly (readonly [number, number])[] = [-1, -0.5, 0, 0.5, 1].flatMap((z) =>
  [-1, 0, 1].map((x) => [x * GURNEY_HALF.x, z * GURNEY_HALF.z] as const),
);
/**
 * How far the stretcher would be into a wall, the furniture or a car (m), and the way out of it, by the spot
 * on it that is in deepest. 0: it is clear.
 */
function cotHit(world: World, g: Vec3, yaw: number, tilt = 0): { deep: number; x: number; z: number } {
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  const near = solidsNearPoint(geometryNow(world).solids, g.x, g.z, 1.1);
  const cars = world.cars.filter((v) => clearance(v, g) < 1.1);
  const hit = { deep: 0, x: 0, z: 0 };
  if (!near.length && !cars.length) return hit;
  const take = (deep: number, x: number, z: number) => {
    if (deep > hit.deep) Object.assign(hit, { deep, x, z });
  };
  const k = cotHalf(tilt) / GURNEY_HALF.z;
  for (const [u, w] of COT) {
    const v = w * k;
    const p = { x: g.x + u * c + v * s, y: 0, z: g.z - u * s + v * c };
    for (const b of near) {
      const [l, r, k, f] = [p.x - b.minX, b.maxX - p.x, p.z - b.minZ, b.maxZ - p.z];
      const least = Math.min(l, r, k, f);
      if (least <= 0) continue;
      // Out of it towards the middle of the stretcher, or a thin wall would push it on through.
      const wide = b.maxX - b.minX > b.maxZ - b.minZ;
      if (wide && (g.z < b.minZ || g.z > b.maxZ)) take(g.z < b.minZ ? k : f, 0, g.z < b.minZ ? -1 : 1);
      else if (!wide && (g.x < b.minX || g.x > b.maxX)) take(g.x < b.minX ? l : r, g.x < b.minX ? -1 : 1, 0);
      else if (least === l || least === r) take(least, least === l ? -1 : 1, 0);
      else take(least, 0, least === k ? -1 : 1);
    }
    for (const car of cars) {
      const half = car.half ?? CAR_HALF;
      const q = toLocal(car, p);
      const [ox, oz] = [half.x - Math.abs(q.x), half.z - Math.abs(q.z)];
      if (ox <= 0 || oz <= 0) continue;
      const [cs, cc] = [Math.sin(car.yaw), Math.cos(car.yaw)];
      if (ox < oz) take(ox, Math.sign(q.x || 1) * cc, -Math.sign(q.x || 1) * cs);
      else take(oz, Math.sign(q.z || 1) * cs, Math.sign(q.z || 1) * cc);
    }
  }
  return hit;
}
export const cotIn = (world: World, g: Vec3, yaw: number, tilt = 0): number =>
  cotHit(world, g, yaw, tilt).deep;

/** Not a metre further in this long (s), and for how long they then go straight on whatever is in the way. */
const SLOW_S = 5;
const GO_S = 10;
/** The highest thing (m) a stretcher is lifted over, and how fast (m/s). */
const LOW = 1.3;
const HOIST = 0.8;
/** The first free spot straight ahead on the other side of a rail or a low wall, if that is what stops them. */
function overIt(world: World, m: Medic): Vec3 | undefined {
  const to = m.path[0] ?? m.goal?.to;
  if (!to) return undefined;
  const yaw = towards(m.pos, to);
  const tall = (p: Vec3) =>
    geometryNow(world).colliders.some(
      ({ center: c, half: h }) =>
        c.y + h.y > LOW &&
        c.y - h.y < 1.5 &&
        Math.abs(p.x - c.x) < h.x + 0.1 &&
        Math.abs(p.z - c.z) < h.z + 0.1,
    );
  for (let d = 0.2; d < 1.5; d += 0.1) {
    const p = ahead(m.pos, yaw, d);
    if (tall(p)) return undefined;
    if (d > 0.6 && standable(world, p) && world.cars.every((c) => clearance(c, p) > RADIUS)) return p;
  }
  return undefined;
}
/**
 * Whether the one pushing has been getting nowhere: then they stop minding each other and the van, lift it
 * over the rail if there is one, and go. On the pier they shuffled for two minutes with a man on the stretcher.
 */
export function pressOn(world: World, m: Medic): boolean {
  if (m.over) {
    const d = Math.hypot(m.over.x - m.pos.x, m.over.z - m.pos.z);
    const k = Math.min(1, (HOIST * DT) / Math.max(d, 0.001));
    m.pos.x += (m.over.x - m.pos.x) * k;
    m.pos.z += (m.over.z - m.pos.z) * k;
    if (k < 1) return true;
    delete m.over;
    delete m.goal;
  }
  const s = m.slow;
  if (s && world.t < s.go) return true;
  if (!s || s.go || Math.hypot(m.pos.x - s.x, m.pos.z - s.z) > 1)
    m.slow = { x: m.pos.x, z: m.pos.z, t: world.t, go: 0 };
  else if (world.t - s.t > SLOW_S) {
    s.go = world.t + GO_S;
    m.over = overIt(world, m);
    if (!m.over) delete m.over;
  }
  return false;
}

/** How long the stretcher may be wedged before they simply lift it over whatever it is, and how long that takes (s). */
const JAM_S = 1.5;
const LIFT_S = 4;
/** How fast it is shoved clear of things (m/s). */
const CLEAR = 3;
/**
 * Whoever pushes the stretcher takes the corners wide enough for all of it (Eric, Dec 24: it went through the
 * side of the ambulance and the sofa): what it runs into pushes it, and them, back; and it does not swing
 * round into anything. Wedged in a room too tight for it, they get through all the same. `was`: before this
 * tick's step.
 */
export function steerCot(world: World, m: Medic, was: { pos: Vec3; yaw: number }, tilt = 0): void {
  const cot = (yaw = m.yaw) => ahead(m.pos, yaw, cotReach(tilt));
  let hit = cotHit(world, cot(), m.yaw, tilt);
  const jam = m.jam;
  if (jam && world.t < jam.free) return;
  if (hit.deep < 0.02) {
    // (Clear for a moment is not past it: they were pushed back and forth in front of it for good.)
    if (jam && jam.s > 0) jam.s = Math.max(0, jam.s - DT * 0.25);
    return;
  }
  const s = (jam?.s ?? 0) + DT;
  const n = jam?.n ?? 0;
  // Three times as long each time: between the van and the rail of a pier they shuffled for two minutes.
  m.jam = s > JAM_S ? { s: 0, free: world.t + LIFT_S * 3 ** n, n: n + 1 } : { s, free: 0, n };
  // Not round any further, if that is what did it.
  const straight = cotHit(world, cot(was.yaw), was.yaw, tilt);
  if (straight.deep < hit.deep - 0.005) {
    m.yaw = was.yaw;
    hit = straight;
  }
  let left = CLEAR * DT;
  for (let k = 0; k < 3 && hit.deep > 0.01 && left > 0; k++) {
    const d = Math.min(hit.deep, left);
    left -= d;
    const to = { x: m.pos.x + hit.x * d, y: m.pos.y, z: m.pos.z + hit.z * d };
    if (!standable(world, to) || world.cars.some((c) => clearance(c, to) < RADIUS - 0.05)) return;
    m.pos.x = to.x;
    m.pos.z = to.z;
    hit = cotHit(world, cot(), m.yaw, tilt);
  }
}

/** How fast he gets out of its way: a quick step, not a jump. */
const ASIDE = 3.4;
/** Whoever isn't pushing walks beside the gurney, never in it (Eric, Dec 23: "why is the medic in the bed"). */
export function besideGurney(world: World, m: Medic, g: { pos: Vec3; yaw: number; tilt?: number }): void {
  const [s, c] = [Math.sin(g.yaw), Math.cos(g.yaw)];
  const [dx, dz] = [m.pos.x - g.pos.x, m.pos.z - g.pos.z];
  const side = dx * c - dz * s;
  const along = dx * s + dz * c;
  const wide = GURNEY_HALF.x + RADIUS - Math.abs(side);
  const long = cotHalf(g.tilt) + RADIUS - Math.abs(along);
  // He starts to move over a little before the front of it reaches him.
  if (wide <= 0 || long <= (along > 0 ? -0.5 : 0)) return;
  // Out past its side; round the foot of it only when that is much nearer. The head end has the other medic.
  const out = side < 0 ? -1 : 1;
  const ways = [
    ...(along > 0 && long > 0 && long < wide * 0.5 ? [[0, 1, long] as const] : []),
    [out, 0, wide] as const,
    // Pinned against a counter: along it and off the end. Across it only when there is nothing else.
    ...(long > 0 ? [[0, along < 0 ? -1 : 1, long] as const] : []),
    [-out, 0, wide + 2 * Math.abs(side)] as const,
  ];
  for (const [x, z, room] of ways) {
    const step = Math.min(room, ASIDE * DT);
    const [ux, uz] = [x * c + z * s, z * c - x * s];
    const to = { x: m.pos.x + ux * step, y: m.pos.y, z: m.pos.z + uz * step };
    if (!standable(world, { x: to.x + ux * RADIUS, y: 0, z: to.z + uz * RADIUS })) continue;
    collideCars(world, to, RADIUS);
    m.pos.x = to.x;
    m.pos.z = to.z;
    return;
  }
}

/** How fast they turn: with a stretcher in front it swings round, it doesn't whip. */
const TURN = 6;
const TURN_PUSHING = 3;
const SWING = 1.4;

/** Along the way that all of the stretcher fits through, if there is one. */
function withCot(world: World, m: Medic): boolean {
  const look = m.goal?.moved.stuck ?? 0;
  if (!m.goal) return false;
  // (None found: another look in a while, it is a lot of looking.)
  if (m.cot && !m.cot.way && world.t < m.cot.until) return false;
  if (m.cot?.goal !== m.goal || m.cot.look !== look || !m.cot.way) {
    const found = cotWay(world, { x: m.pos.x, z: m.pos.z, yaw: m.yaw }, m.path, m.goal.to, m.face);
    m.cot = { goal: m.goal, look, until: world.t + 4, way: found?.way ?? null, part: !!found?.part };
  }
  const { way } = m.cot;
  if (!way) return false;
  const at = { ...m.pos };
  // (The doors, and a car that has moved since.)
  const done = pushAlong(m, way);
  openDoors(world, m.pos);
  if (world.cars.some((c) => clearance(c, m.pos) < 0)) Object.assign(m.pos, at);
  m.pos.y = 0;
  if (done && m.cot.part) {
    delete m.cot;
    m.path = wayTo(world, m.pos, m.goal.to);
  } else if (done) m.path = [];
  return true;
}

/** `pushing`: with the gurney in front of them. */
export function animate(world: World, m: Medic, pushing: boolean): void {
  let yawT = m.yaw;
  if (pushing && m.path.length && withCot(world, m)) {
    m.runPhase += DT * 7;
    doing(world, m, 'push');
    settle(m, medicPose(m.act, world.t - m.since), 8);
    return;
  }
  if (m.path.length) {
    const to = m.path[0]!;
    // Swung round first, then pushed: nobody walks a stretcher along sideways.
    const off = pushing ? Math.cos(wrapAngle(Math.atan2(to.x - m.pos.x, to.z - m.pos.z) - m.yaw)) : 1;
    // Caught behind the leaf of an open door, he shoves it aside: the way round it is not always there.
    const barge = pushing || !!m.goal?.moved.stuck;
    const speed = pushing ? PUSH * Math.max(0.12, off) ** 2 : WALK;
    yawT = walkStep(world, m.pos, m.path, speed, RADIUS, barge).yaw;
    collideCars(world, m.pos, RADIUS);
    m.runPhase += DT * 7;
    if (m.act !== 'drip') doing(world, m, pushing ? 'push' : 'walk');
  } else if (m.face !== null) yawT = m.face;
  if (!m.path.length && (m.act === 'walk' || (m.act === 'push' && !pushing))) doing(world, m, 'stand');
  let turn = wrapAngle(yawT - m.yaw) * (1 - Math.exp(-(pushing ? TURN_PUSHING : TURN) * DT));
  if (pushing) turn = Math.max(-SWING * DT, Math.min(SWING * DT, turn));
  m.yaw = wrapAngle(m.yaw + turn);
  settle(m, medicPose(m.act, world.t - m.since), QUICK.has(m.act) ? 16 : 8);
}
/** Work with a beat to it: the body has to keep up with the hands. */
const QUICK = new Set<MedicAct>(['cpr', 'wrap', 'clear', 'dab', 'strap']);
export function settle(m: Medic, target: readonly number[], rate = 10): void {
  for (let i = 0; i < target.length; i++) m.blend[i] = damp(m.blend[i] ?? 0, target[i] ?? 0, rate, DT);
  m.pose = m.blend.slice();
}

export const ARRIVE = [
  'Medic 7. Where is our patient?',
  'Medic 7, coming through. Who are we here for?',
  'Fire rescue, ambulance. Where is he?',
];

export const TREAT: Record<EmsOutcome, readonly string[]> = {
  transport: [
    'Sir, can you hear me? Okay. Pressure here. Good work, officer.',
    "Okay, he's breathing. Pulse is weak. Let's get him on the cot.",
    "Talk to me, buddy. You're going for a ride. Nice and easy.",
  ],
  release: [
    "Nose is broken, but you'll live. Ice and a lawyer, my friend.",
    "Nothing a few stitches won't fix. You can make your own way to the E.R.",
  ],
  narcan: [
    "Pinpoint pupils. Narcan going in. There he is. He's all yours, officer.",
    "Breathing's shallow. Second dose of Narcan. Okay, he's coming round. Good luck with him.",
  ],
  dead: [
    "No pulse. He's gone. We'll leave him for the coroner.",
    "I'm sorry, officer. There's nothing we can do. Calling it.",
  ],
  fine: [
    "Officer, there's nothing wrong with this guy. Next time call him a cab.",
    "He's fine. Vitals are good. We're clearing.",
  ],
};
