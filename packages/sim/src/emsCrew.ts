import { damp, wrapAngle, type Vec3 } from '@ci/shared';
import { findPath, walkable } from './nav';
import { POSES } from './skeleton';
import { CAR_HALF, carPoint, collideCars } from './vehicle';
import { walkStep } from './walk';
import { DT, type Vehicle, type World } from './types';
import type { EmsOutcome } from './ems';
import { medicPose, type MedicAct } from './emsPose';
import type { Step } from './emsCare';

/** The ambulance crew on foot (see `ems.ts`): walking round walls and parked cars, and their poses and lines. */

/** How far ahead of the medic pushing it the gurney's middle is. */
export const GURNEY_REACH = 1.4;
/** Half the gurney's width and length. */
export const GURNEY_HALF = { x: 0.33, z: 0.95 };
/** Brisk: playtest said the crew felt slow, and an emergency should feel urgent. */
const WALK = 3.1;
const PUSH = 2.6;
const RADIUS = 0.3;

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
  out?: { pos: Vec3; yaw: number };
  /** On the way into or out of that seat: where from, and since when. */
  hop?: { pos: Vec3; yaw: number; up: number; at: number };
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
    m.goal = { to: { ...to }, at: world.t, moved: { x: m.pos.x, z: m.pos.z, t: world.t } };
    m.path = wayTo(world, m.pos, to);
  }
  if (!m.path.length) return true;
  const was = m.goal.moved;
  if (Math.hypot(m.pos.x - was.x, m.pos.z - was.z) > 0.4)
    m.goal.moved = { x: m.pos.x, z: m.pos.z, t: world.t };
  else if (world.t - was.t > 1.2) {
    // Getting nowhere: another look at the way from here, and that is near enough if it is only a step off.
    // Three looks and still no way through: they make do from here.
    was.stuck = (was.stuck ?? 0) + 1;
    if (Math.hypot(m.pos.x - to.x, m.pos.z - to.z) < 0.7 || was.stuck > 3) m.path = [];
    else m.path = wayTo(world, m.pos, to);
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
function toLocal(car: Vehicle, p: Vec3): { x: number; z: number } {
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
function crosses(car: Vehicle, a: Vec3, b: Vec3): boolean {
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

/** In the space of the stretcher itself, or about to be. */
export function inGurney(p: Vec3, g: { pos: Vec3; yaw: number }): boolean {
  const [s, c] = [Math.sin(g.yaw), Math.cos(g.yaw)];
  const [dx, dz] = [p.x - g.pos.x, p.z - g.pos.z];
  return Math.abs(dx * c - dz * s) < GURNEY_HALF.x + 0.1 && Math.abs(dx * s + dz * c) < GURNEY_HALF.z + 0.05;
}

/** How fast he gets out of its way: a quick step, not a jump. */
const ASIDE = 3.4;
/** Whoever isn't pushing walks beside the gurney, never in it (Eric, Dec 23: "why is the medic in the bed"). */
export function besideGurney(world: World, m: Medic, g: { pos: Vec3; yaw: number }): void {
  const [s, c] = [Math.sin(g.yaw), Math.cos(g.yaw)];
  const [dx, dz] = [m.pos.x - g.pos.x, m.pos.z - g.pos.z];
  const side = dx * c - dz * s;
  const along = dx * s + dz * c;
  const wide = GURNEY_HALF.x + RADIUS - Math.abs(side);
  const long = GURNEY_HALF.z + RADIUS - Math.abs(along);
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

/** `pushing`: with the gurney in front of them. */
export function animate(world: World, m: Medic, pushing: boolean): void {
  let yawT = m.yaw;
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
