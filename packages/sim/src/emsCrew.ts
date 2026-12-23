import { damp, wrapAngle, type Vec3 } from '@ci/shared';
import { findPath, walkable } from './nav';
import { POSES } from './skeleton';
import { CAR_HALF, carPoint, collideCars } from './vehicle';
import { walkStep } from './walk';
import { DT, type Vehicle, type World } from './types';
import type { EmsOutcome } from './ems';

/** The ambulance crew on foot (see `ems.ts`): walking round walls and parked cars, and their poses and lines. */

/** How far ahead of the medic pushing it the gurney's middle is. */
export const GURNEY_REACH = 1.4;
/** Half the gurney's width and length. */
export const GURNEY_HALF = { x: 0.33, z: 1.04 };
/** Brisk: playtest said the crew felt slow, and an emergency should feel urgent. */
const WALK = 3.1;
const PUSH = 2.6;
const RADIUS = 0.3;

export type Act = 'stand' | 'walk' | 'push' | 'kneel' | 'lift' | 'treat';

export type Medic = {
  pos: Vec3;
  yaw: number;
  pose: number[];
  blend: number[];
  path: Vec3[];
  /** Heading to turn to once there (null: keep facing the way he walked). */
  face: number | null;
  act: Act;
  runPhase: number;
  /** In the ambulance (or out the way he came). */
  gone: boolean;
  /** Shot (friendly fire): lies where he fell, and the crew stops work. */
  down?: boolean;
  /** It was a taser (see `tased.ts`). */
  tased?: import('./tased').Tased;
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
    runPhase: 0,
    gone: false,
  };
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

/** Sets a medic walking to `to` (around walls and parked cars), to face `face` once there. */
export function routeTo(world: World, m: Medic, to: Vec3, face: number | null): void {
  m.path = wayTo(world, m.pos, to);
  m.face = face;
  if (m.act !== 'push') m.act = 'walk';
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

/** The ground segment a-b passes through the car (with a little room to spare). */
function crosses(car: Vehicle, a: Vec3, b: Vec3): boolean {
  const la = toLocal(car, a);
  const lb = toLocal(car, b);
  const half = car.half ?? CAR_HALF;
  const hx = half.x + 0.4;
  const hz = half.z + 0.4;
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

/** Adds corners to a walking path so it goes round parked cars instead of through them. */
function aroundCars(world: World, from: Vec3, path: Vec3[]): Vec3[] {
  const out: Vec3[] = [];
  const todo = path.map((p) => ({ ...p }));
  let a = from;
  // Right up against one already (just out of its door): a step clear of it first, or every way on
  // counts as through it and they pace up and down its side.
  const by = world.cars.find((c) => {
    const l = toLocal(c, a);
    const half = c.half ?? CAR_HALF;
    return Math.abs(l.x) <= half.x + 0.41 && Math.abs(l.z) <= half.z + 0.41;
  });
  if (by) {
    const l = toLocal(by, a);
    const half = by.half ?? CAR_HALF;
    a =
      half.x - Math.abs(l.x) < half.z - Math.abs(l.z)
        ? carPoint(by, { x: Math.sign(l.x || 1) * (half.x + 0.75), z: l.z })
        : carPoint(by, { x: l.x, z: Math.sign(l.z || 1) * (half.z + 0.75) });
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
    const la = toLocal(car, a);
    const lb = toLocal(car, b);
    const half = car.half ?? CAR_HALF;
    const hx = half.x + 0.75;
    const hz = half.z + 0.75;
    // From one side of it to the other: round whichever end is nearer, not up and down its length.
    if (la.x * lb.x < 0 && Math.min(Math.abs(la.x), Math.abs(lb.x)) > half.x + 0.4) {
      const round = (end: number) =>
        [la.x, lb.x].map((x) => carPoint(car, { x: Math.sign(x) * hx, z: end * hz }));
      const near = la.z + lb.z >= 0 ? 1 : -1;
      todo.unshift(
        ...([near, -near].map(round).find((cs) => cs.every((p) => standable(world, p))) ?? round(near)),
      );
      // Already level with that end: the first corner is where he stands.
      if (Math.hypot(todo[0]!.x - a.x, todo[0]!.z - a.z) < 0.05) todo.shift();
      out.push(todo.shift()!);
      a = out.at(-1)!;
      continue;
    }
    const zs = la.z < lb.z ? [-hz, hz] : [hz, -hz];
    const pref = la.x + lb.x >= 0 ? 1 : -1;
    const corners = (side: number) => zs.map((z) => carPoint(car, { x: side * hx, z }));
    const pick =
      [pref, -pref].map(corners).find((cs) => cs.every((p) => standable(world, p))) ?? corners(pref);
    // Skip a corner that's behind us (we're already beside the car).
    const first = Math.abs(la.x) > half.x + 0.4 ? pick.slice(1) : pick;
    todo.unshift(...first);
  }
  return out.concat(todo);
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

export function animate(world: World, m: Medic): void {
  let target: readonly number[] = POSES.idle;
  let walking = false;
  let yawT = m.yaw;
  if (m.path.length) {
    const speed = m.act === 'push' ? PUSH : WALK;
    const { yaw } = walkStep(world, m.pos, m.path, speed, RADIUS);
    collideCars(world, m.pos, RADIUS);
    yawT = yaw;
    walking = true;
    m.runPhase += DT * 7;
    if (!m.path.length && m.act === 'walk') m.act = 'stand';
  } else if (m.face !== null) yawT = m.face;
  switch (m.act) {
    case 'push':
      target = MEDIC_POSES.push;
      break;
    case 'kneel':
      target = MEDIC_POSES.kneel;
      break;
    case 'treat':
      target = MEDIC_POSES.treat;
      break;
    case 'lift':
      target = MEDIC_POSES.lift;
      break;
  }
  m.yaw = wrapAngle(
    m.yaw + wrapAngle(yawT - m.yaw) * (1 - Math.exp(-(m.act === 'push' ? TURN_PUSHING : TURN) * DT)),
  );
  for (let i = 0; i < target.length; i++) m.blend[i] = damp(m.blend[i] ?? 0, target[i] ?? 0, 6, DT);
  const out = m.blend.slice();
  // The walk cycle (legs with knees, arm swing) is drawn on screen by the client's life layer.
  void walking;
  m.pose = out;
}

/** Poses for the crew and their patient (same keys as `POSES`). */
const p = (o: Partial<Record<number, number>>): number[] => POSES.idle.map((v, i) => o[i] ?? v);
export const MEDIC_POSES = {
  /** Hands on the gurney's rail. */
  push: p({ 6: -0.95, 7: 0.12, 8: -0.45, 9: -0.95, 10: -0.12, 11: -0.45, 2: 0.12 }),
  /** Down on one knee beside him, hands on his chest. */
  kneel: p({
    0: 0.5,
    2: 0.55,
    4: 0.3,
    6: -1.0,
    7: 0.15,
    8: -0.6,
    9: -1.0,
    10: -0.15,
    11: -0.6,
    12: -1.5,
    13: 1.5,
    14: 0.05,
    15: 1.6,
  }),
  /** Bent over him, working (standing, or in at the car door). */
  treat: p({
    2: 0.6,
    4: 0.3,
    6: -1.2,
    7: 0.1,
    8: -0.6,
    9: -1.0,
    10: -0.1,
    11: -0.8,
    12: -0.2,
    13: 0.35,
    14: -0.2,
    15: 0.35,
  }),
  /** Crouched to lift him. */
  lift: p({
    0: 0.8,
    2: 0.7,
    6: -1.3,
    7: 0.1,
    8: -0.3,
    9: -1.3,
    10: -0.1,
    11: -0.3,
    12: -1.0,
    13: 1.3,
    14: -1.0,
    15: 1.3,
  }),
  /** Flat on his back on the gurney, arms at his sides. */
  gurney: p({
    0: 0.14,
    1: -1.57,
    4: 0.1,
    6: 0,
    7: 0.12,
    8: -0.1,
    9: 0,
    10: -0.12,
    11: -0.1,
    12: 0,
    13: 0.05,
    14: 0,
    15: 0.05,
  }),
};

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
