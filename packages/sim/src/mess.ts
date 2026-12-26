import { wrapAngle, type Level } from '@ci/shared';
import { bowlOver, onFoot } from './carHit';
import { radio } from './mission';
import { createRng } from './rng';
import { DT, type Frame, type Vehicle, type World } from './types';
import { CAR_HALF, carBlocked } from './vehicle';

/**
 * One mess sets off the next (Eric, Dec 25). A hydrant that is hit spouts and wets the road; a fruit stand
 * that is hit rolls its fruit out on it. Either way the road is slippery, and the next car along slides
 * into the other one, if there is one by the kerb further on. It can start at either end: you drive into
 * it, a runaway does, or (some shifts, when you are there to see it) somebody in traffic isn't looking.
 *
 * Nothing here ever waits for it and nobody is hurt by it. The slide of a car in traffic is worked out
 * before it starts, so it never ends inside a wall, on an officer, or anywhere it can't drive on from.
 */
type XZ = { x: number; z: number };
export type Kerbside = XZ & { kind: 'hydrant' | 'stand'; /** The way it faces: the road. */ yaw: number };
/** One that was hit: when, and the way the car was going (m/s). */
export type Knocked = Kerbside & { at: number; vx: number; vz: number };
export type Mess = {
  knocked: Knocked[];
  /** The cars that have slid already: each does it once, and there is an end to it. */
  slid: string[];
  /** Somebody of ours started it. */
  ours?: true;
  /** When dispatch gets round to it. */
  callAt?: number;
  told?: true;
};
/** A car sliding: where from, how far on and over, how far round, how long it takes. */
export type Slide = {
  at: number;
  x: number;
  z: number;
  yaw: number;
  on: number;
  over: number;
  turn: number;
  secs: number;
  /** How long its driver sits there after it (s). */
  sits: number;
};

export const MESS = {
  /** How long a hydrant spouts, and the road stays wet after that (s). */
  spouts: 75,
  dries: 12,
  /** How long fruit is worth slipping on, before it is only a stain (s). */
  fruit: 60,
  /** Middle of the slippery part, out from the kerb, how wide it gets (m), and how long that takes (s). */
  out: 4.5,
  wide: 7.5,
  spreads: 7,
  /** Cars that can slide on one mess. */
  slides: 4,
  /** Slower than this it just drives through (m/s). */
  grip: 3.5,
  /** Hit slower than this, they stay up (m/s). */
  knock: 1.6,
};
/** Half a stand's length along the kerb and half its depth (m). */
export const STAND_HALF = { x: 0.95, z: 0.42 };
const HYDRANT_R = 0.2;
/** How often a shift has a driver who isn't looking, and when he comes at the earliest (s). */
const UNPROMPTED = 0.6;
const SOONEST = [50, 170] as const;
/** He does it where you can see it: this far from an officer (m). */
const SEEN = [9, 55] as const;

export const MESS_LINES = {
  ours: 'Twelve, the hydrant and the fruit. Was that you?',
  theirs: "Twelve, I've got a hydrant down and fruit on the road. Were you there for that?",
};

const found = new WeakMap<Level, Kerbside[]>();
/** Every hydrant and fruit stand in the level, always in the same order. */
export function kerbsides(level: Level): readonly Kerbside[] {
  let list = found.get(level);
  if (!list) {
    list = [];
    for (const p of level.props) {
      const model = p.params?.['model'];
      const at = { x: p.pos.x, z: p.pos.z, yaw: p.rotY ?? 0 };
      if (
        (p.kind === 'decor' && p.params?.['type'] === 'hydrant') ||
        (p.kind === 'prop' && model === 'hydrant')
      )
        list.push({ kind: 'hydrant', ...at });
      else if (p.kind === 'prop' && model === 'fruit_stand') list.push({ kind: 'stand', ...at });
    }
    found.set(level, list);
  }
  return list;
}

/** (By where it is: a call's level has its own list.) */
const down = (world: World, it: Kerbside) => world.mess?.knocked.some((k) => k.x === it.x && k.z === it.z);

/** Where the road is slippery because of this one, and how far out; nothing when it is over. */
function patch(world: World, k: Knocked): (XZ & { r: number }) | null {
  const age = world.t - k.at;
  const lasts = k.kind === 'hydrant' ? MESS.spouts + MESS.dries : MESS.fruit;
  if (age < 0.6 || age > lasts) return null;
  return {
    x: k.x + Math.sin(k.yaw) * MESS.out,
    z: k.z + Math.cos(k.yaw) * MESS.out,
    r: MESS.wide * Math.min(1, Math.sqrt(age / MESS.spreads)),
  };
}

/** Whether a car here has nothing under its tyres to hold on to. */
export function slippery(world: World, p: XZ): boolean {
  return !!world.mess?.knocked.some((k) => {
    const wet = patch(world, k);
    return !!wet && Math.hypot(p.x - wet.x, p.z - wet.z) < wet.r;
  });
}

/** How near a point is to a car's bodywork (m, 0 inside it). */
function gap(car: Pick<Vehicle, 'pos' | 'yaw' | 'half'>, p: XZ): number {
  const half = car.half ?? CAR_HALF;
  const [s, c] = [Math.sin(car.yaw), Math.cos(car.yaw)];
  const [dx, dz] = [p.x - car.pos.x, p.z - car.pos.z];
  return Math.hypot(
    Math.max(0, Math.abs(dx * c - dz * s) - half.x),
    Math.max(0, Math.abs(dx * s + dz * c) - half.z),
  );
}

/** Whether this car, standing like this, has it. */
function touches(car: Pick<Vehicle, 'pos' | 'yaw' | 'half'>, it: Kerbside): boolean {
  if (Math.abs(it.x - car.pos.x) + Math.abs(it.z - car.pos.z) > 8) return false;
  if (it.kind === 'hydrant') return gap(car, it) < HYDRANT_R;
  const [s, c] = [Math.sin(it.yaw), Math.cos(it.yaw)];
  return [-0.6, 0, 0.6].some((k) => gap(car, { x: it.x + c * k, z: it.z - s * k }) < STAND_HALF.z);
}

/** Down it goes. */
function knock(world: World, it: Kerbside, v: XZ, ours: boolean): void {
  const m = (world.mess ??= { knocked: [], slid: [] });
  m.knocked.push({ ...it, at: world.t, vx: v.x, vz: v.z });
  if (ours) m.ours = true;
  world.events.push({ t: world.t, type: 'mess', what: it.kind, at: { x: it.x, y: 0, z: it.z } });
  // Both ends of it have gone: somebody rings it in.
  if (!m.told && m.knocked.some((a) => a.kind !== it.kind && Math.hypot(a.x - it.x, a.z - it.z) < 25)) {
    m.told = true;
    m.callAt = world.t + 5;
  }
  if (it.kind !== 'stand') return;
  // Whoever is right by the stand goes over with it.
  const speed = Math.hypot(v.x, v.z) || 1;
  for (const p of onFoot(world))
    if (p.kind !== 'officer' && p.kind !== 'suspect' && Math.hypot(p.pos.x - it.x, p.pos.z - it.z) < 1.3)
      bowlOver(world, p, { x: v.x / speed, z: v.z / speed }, 3, 'skid');
}

const ease = (k: number) => k * k * (3 - 2 * k);
/** Where a sliding car is `t` seconds into it. */
function along(s: Slide, t: number): { x: number; z: number; yaw: number } {
  const k = Math.min(1, t / s.secs);
  // It loses speed evenly all the way.
  const u = 1 - (1 - k) * (1 - k);
  const [sin, cos] = [Math.sin(s.yaw), Math.cos(s.yaw)];
  const over = s.over * ease(u);
  return {
    x: s.x + sin * s.on * u - cos * over,
    z: s.z + cos * s.on * u + sin * over,
    yaw: s.yaw + s.turn * ease(u),
  };
}

/** A slide that ends well: clear of walls, of other cars and of officers all the way. */
function clear(world: World, car: Vehicle, s: Slide): boolean {
  const ghost: Vehicle = { ...car, pos: { ...car.pos } };
  const officers = world.officers.filter((o) => o.alive && !o.seated);
  for (let t = 0; t <= s.secs; t += 0.1) {
    const p = along(s, t);
    ghost.pos = { x: p.x, y: car.pos.y, z: p.z };
    ghost.yaw = p.yaw;
    if (carBlocked(world, ghost)) return false;
    if (officers.some((o) => gap(ghost, o.pos) < 1.2)) return false;
    for (const c of world.cars) if (c !== car && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < 4.4) return false;
  }
  return true;
}

/** Ends up `past` metres beyond it, back end first, having been round `turn`; it has to be hit on the way. */
function slideInto(world: World, car: Vehicle, it: Kerbside, turns: readonly number[]): Slide | null {
  const [s, c] = [Math.sin(car.yaw), Math.cos(car.yaw)];
  const [dx, dz] = [it.x - car.pos.x, it.z - car.pos.z];
  const ahead = dx * s + dz * c;
  const side = -dx * c + dz * s;
  // On the driver's own side of the road, and far enough on to be sideways by the time it is there.
  if (ahead < 5 || ahead > 19 || side < 2 || side > 6) return null;
  for (const turn of turns)
    for (const past of [1.6, 0.8, 0]) {
      const on = ahead + past;
      // Square across the road its tail reaches out 2.4 m; straight on, its flank 0.95.
      const reach = turn ? CAR_HALF.z : CAR_HALF.x;
      const over = side - reach + (it.kind === 'hydrant' ? 0.1 : -0.05);
      const slide: Slide = {
        at: world.t,
        x: car.pos.x,
        z: car.pos.z,
        yaw: car.yaw,
        on,
        over,
        turn,
        secs: (2 * on) / Math.max(5, Math.abs(car.speed)),
        sits: 2.6,
      };
      let hit = false;
      for (let t = 0; t <= slide.secs && !hit; t += 0.05) {
        const p = along(slide, t);
        hit = touches({ ...car, pos: { x: p.x, y: 0, z: p.z }, yaw: p.yaw }, it);
      }
      if (hit && clear(world, car, slide)) return slide;
    }
  return null;
}

/** Quarter of the way round with its tail to the kerb, or three quarters, the long way. */
const ROUND = [-Math.PI * 1.5, Math.PI / 2] as const;

/** A car in traffic is on it: into the next thing along, or if there is nothing left, right round once. */
function slides(world: World, car: Vehicle, i: number): void {
  const m = world.mess!;
  if (m.slid.length >= MESS.slides || m.slid.includes(car.id) || Math.abs(car.speed) < MESS.grip) return;
  if (!slippery(world, car.pos)) return;
  const turns = (world.seed + i) % 2 ? ROUND : [ROUND[1], ROUND[0]];
  let slide: Slide | null = null;
  kerbsides(world.level).forEach((it) => {
    if (!slide && !down(world, it) && Math.hypot(it.x - car.pos.x, it.z - car.pos.z) < 21)
      slide = slideInto(world, car, it, turns);
  });
  if (!slide) {
    // Nothing for it to hit. (Not in a bend: it would be off the road.)
    const spin: Slide = {
      at: world.t,
      x: car.pos.x,
      z: car.pos.z,
      yaw: car.yaw,
      on: 9,
      over: 0,
      turn: Math.PI * 2,
      secs: 18 / Math.max(6, car.speed),
      sits: 1.4,
    };
    if (Math.abs(car.steer) > 0.08 || !clear(world, car, spin)) return;
    slide = spin;
  }
  m.slid.push(car.id);
  car.slide = slide;
  world.events.push({ t: world.t, type: 'carSkid', id: car.id, at: { ...car.pos } });
}

/** One tick of a slide. True while there is one: nobody is driving. */
export function sliding(world: World, car: Vehicle): boolean {
  const s = car.slide;
  if (!s) return false;
  const t = world.t - s.at;
  if (!car.ai || car.ai.mode !== 'drive' || t > s.secs + s.sits || car.rail !== undefined) {
    delete car.slide;
    car.speed = 0;
    return false;
  }
  const p = along(s, t);
  const was = { x: car.pos.x, z: car.pos.z };
  // Somebody walked in front of it, or parked there: it stops where it is.
  const ghost = { ...car, pos: { ...car.pos, x: p.x, z: p.z }, yaw: p.yaw };
  const blocked =
    t < s.secs &&
    (carBlocked(world, ghost) ||
      world.officers.some((o) => o.alive && !o.seated && gap(ghost, o.pos) < 0.45));
  if (blocked) {
    Object.assign(s, { x: was.x, z: was.z, yaw: car.yaw, on: 0, over: 0, turn: 0, at: world.t - s.secs });
    car.speed = 0;
    return true;
  }
  car.pos.x = p.x;
  car.pos.z = p.z;
  car.yaw = wrapAngle(p.yaw);
  car.steer = t < s.secs && s.turn ? -Math.sign(s.turn) * 0.45 : 0;
  const v = { x: (p.x - was.x) / DT, z: (p.z - was.z) / DT };
  const speed = Math.hypot(v.x, v.z);
  // What the wheels and the people about go by.
  car.speed = speed * Math.cos(Math.atan2(v.x, v.z) - car.yaw);
  if (speed > 1)
    for (const q of onFoot(world))
      if (q.kind !== 'officer' && q.kind !== 'suspect' && gap(car, q.pos) < 0.3)
        bowlOver(world, q, { x: v.x / speed, z: v.z / speed }, Math.min(5, speed), 'skid');
  return true;
}

/**
 * The way a car with a player at the wheel really goes: where it points, unless there is water or fruit
 * under it. Then it keeps going the way it went, and comes round far too quickly.
 */
export function heading(world: World, car: Vehicle): number {
  if (car.drift === undefined && !world.mess) return car.yaw;
  const slick = Math.abs(car.speed) > MESS.grip * 1.5 && slippery(world, car.pos);
  if (!slick && car.drift === undefined) return car.yaw;
  if (slick) car.yaw = wrapAngle(car.yaw + car.steer * Math.sign(car.speed) * 1.6 * DT);
  const off = wrapAngle((car.drift ?? car.yaw) - car.yaw);
  const left = off * (1 - (slick ? 0.9 : 5) * DT);
  if (!slick && Math.abs(left) < 0.03) {
    delete car.drift;
    return car.yaw;
  }
  car.drift = wrapAngle(car.yaw + Math.max(-1.1, Math.min(1.1, left)));
  return car.drift;
}

/** A driver who isn't looking: some shifts, once, and only where one of you can see it. */
function unprompted(world: World): void {
  if (world.mess || !world.opts.patrol || world.pursuit || world.mission.tut || world.opts.horde) return;
  const dice = createRng((world.seed ^ 0x6d355) >>> 0);
  if (dice.next() > UNPROMPTED || world.t < SOONEST[0] + dice.next() * (SOONEST[1] - SOONEST[0])) return;
  const first = dice.next() < 0.6 ? 'hydrant' : 'stand';
  const all = kerbsides(world.level);
  for (const car of world.cars) {
    if (car.ai?.mode !== 'drive' || car.ai.off || car.ai.rageT || car.slide || car.speed < 6) continue;
    if (Math.abs(car.steer) > 0.06) continue;
    for (const it of all) {
      if (it.kind !== first || Math.hypot(it.x - car.pos.x, it.z - car.pos.z) > 21) continue;
      // Only where it will set off something else.
      if (!all.some((o) => o.kind !== first && Math.hypot(o.x - it.x, o.z - it.z) < 20)) continue;
      const near = Math.min(
        ...world.officers.filter((o) => o.alive).map((o) => Math.hypot(o.pos.x - it.x, o.pos.z - it.z)),
      );
      if (near < SEEN[0] || near > SEEN[1]) continue;
      const slide = slideInto(world, car, it, [0]);
      if (!slide) continue;
      world.mess = { knocked: [], slid: [car.id] };
      car.slide = slide;
      return;
    }
  }
}

/** Once a tick, after the cars have moved. */
export function updateMess(world: World): void {
  const all = kerbsides(world.level);
  if (!all.length) return;
  unprompted(world);
  for (const car of world.cars) {
    const v = car.speed;
    if (Math.abs(v) < MESS.knock && !car.slide) continue;
    const ours = !car.ai && car.seats[0]! >= 0;
    const way = car.slide ? car.slide.yaw : (car.drift ?? car.yaw);
    all.forEach((it) => {
      if (down(world, it) || !touches(car, it)) return;
      const s = car.slide ? Math.max(3, Math.abs(v)) : v;
      knock(world, it, { x: Math.sin(way) * s, z: Math.cos(way) * s }, ours);
      if (ours) car.speed *= 0.85;
    });
  }
  const m = world.mess;
  if (!m) return;
  world.cars.forEach((car, i) => {
    if (car.ai?.mode === 'drive' && !car.slide && car.rail === undefined && !car.flats) slides(world, car, i);
  });
  if (m.callAt !== undefined && world.t >= m.callAt) {
    delete m.callAt;
    if (world.opts.patrol && !world.pursuit) radio(world, m.ours ? MESS_LINES.ours : MESS_LINES.theirs);
  }
}

/** Stands that are still up are solid to people on foot. */
export function roundStands(world: World, p: XZ, r: number): void {
  kerbsides(world.level).forEach((it) => {
    if (it.kind !== 'stand' || Math.abs(p.x - it.x) + Math.abs(p.z - it.z) > 3 || down(world, it)) return;
    const [s, c] = [Math.sin(it.yaw), Math.cos(it.yaw)];
    const [dx, dz] = [p.x - it.x, p.z - it.z];
    let [lx, lz] = [dx * c - dz * s, dx * s + dz * c];
    const [ox, oz] = [STAND_HALF.x + r - Math.abs(lx), STAND_HALF.z + r - Math.abs(lz)];
    if (ox <= 0 || oz <= 0) return;
    if (ox < oz) lx = (STAND_HALF.x + r) * (Math.sign(lx) || 1);
    else lz = (STAND_HALF.z + r) * (Math.sign(lz) || 1);
    p.x = it.x + lx * c + lz * s;
    p.z = it.z - lx * s + lz * c;
  });
}

/** The same mess in another world (patrol to call and back), on its clock. */
export function moveMess(from: World, to: World): void {
  if (!from.mess) return;
  const by = to.t - from.t;
  to.mess = {
    ...from.mess,
    slid: [...from.mess.slid],
    knocked: from.mess.knocked.map((k) => ({ ...k, at: k.at + by })),
  };
  delete to.mess.callAt;
}

export function messFrame(world: World): NonNullable<Frame['mess']> {
  return world.mess!.knocked.map(({ at, ...k }) => ({ ...k, age: world.t - at }));
}
