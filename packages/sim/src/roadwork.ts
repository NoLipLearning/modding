import { type Level, type Vec3 } from '@ci/shared';
import { dentAt } from './carDents';
import { solidsNearPoint } from './colliderGrid';
import { wearCar } from './fleet';
import { hashSeed } from './modifiers';
import { geometryNow } from './stopCar';
import { DT, type Vehicle, type Walker, type World } from './types';
import { CAR_HALF, carBlocked } from './vehicle';

/**
 * A closed street (Eric, Dec 25). In some shifts one stretch of road is shut for roadworks: a row of
 * barriers and cones at each end, a hole in the middle, and three men who are not doing anything about it.
 *
 *  - traffic goes round: the loops that use that stretch are not driven this shift, and a pursuit is
 *    never offered on a road that is dug up. No call is on it (the stretches below are picked for that);
 *  - for you nothing is really shut. The barriers and cones go flying, and there is room past the hole;
 *  - a car that finds the hole goes in nose first and stays there until you back it out.
 *
 * It is all rolled from the shift's own seed, without its dice, and gone with the shift.
 */
export type WorksBit = {
  kind: 'barrier' | 'cone' | 'sign';
  x: number;
  z: number;
  yaw: number;
  /** 0 standing, 1 flat on the ground, and how fast it is going. */
  tip: number;
  vx: number;
  vz: number;
  spin: number;
  /** Gone over the edge: how far down it is (m). */
  down?: number;
};
export type Roadwork = {
  id: string;
  x: number;
  z: number;
  /** The way the road runs (radians, like a car's yaw), and half its width (m). */
  yaw: number;
  half: number;
  /** Replaced, never changed in place, so recorded frames can share it. */
  bits: readonly WorksBit[];
  /** What the men there have seen happen and not yet spoken of (see `streetTalk.ts`). */
  seen?: { what: 'cones' | 'pit' | 'stuck'; at: number };
  /** Told already this shift, and when a barrier last clattered. */
  told: string[];
  noise?: number;
};

/** The hole: how far across the middle a car's nose or tail drops in, and how close anybody walks to it. */
export const HOLE = { r: 1.7, edge: 2.3 } as const;
/** From the hole to each row of barriers (m), and how much further traffic and lanes keep off. */
const ROW = 9;
const CLEAR = 2;
/** One shift in this many has a street closed. */
const ONE_IN = 3;

/** Stretches that no call happens on, each with a way round. */
export const STRETCHES = [
  { id: 'cedar', x: 26, z: 60.5, yaw: Math.PI / 2, half: 4.5 },
  { id: 'alder', x: 42, z: 0, yaw: Math.PI / 2, half: 4.5 },
  { id: 'mill', x: 32, z: -53, yaw: Math.PI / 2, half: 3 },
  { id: 'market', x: -41.5, z: -128, yaw: Math.PI / 2, half: 4.5 },
] as const;

type XZ = { x: number; z: number };
type Place = Pick<Roadwork, 'x' | 'z' | 'yaw' | 'half'>;

/** `across` the road and `along` it from the hole, as a spot on the map. */
const spot = (r: Place, across: number, along: number): XZ => {
  const s = Math.sin(r.yaw);
  const c = Math.cos(r.yaw);
  return { x: r.x + across * c + along * s, z: r.z - across * s + along * c };
};
const local = (r: Place, p: XZ) => {
  const s = Math.sin(r.yaw);
  const c = Math.cos(r.yaw);
  const [dx, dz] = [p.x - r.x, p.z - r.z];
  return { across: dx * c - dz * s, along: dx * s + dz * c };
};

/** On the closed stretch, or within `pad` of it? */
export function inWorks(r: Place | undefined, p: XZ, pad = 0): boolean {
  if (!r) return false;
  const l = local(r, p);
  return Math.abs(l.along) < ROW + pad && Math.abs(l.across) < r.half + pad;
}

/** Whether a way (a traffic loop, a chase) goes through it. */
export function needsWorks(r: Place | undefined, path: readonly XZ[], loop = false): boolean {
  if (!r) return false;
  return path.some((a, i) => {
    const b = path[i + 1] ?? (loop ? path[0]! : a);
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)));
    for (let k = 0; k <= n; k++)
      if (inWorks(r, { x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n }, CLEAR)) return true;
    return false;
  });
}

/** Which street is shut this shift, if any. Only one this map has a road on. */
export function rollRoadwork(level: Level, seed: number): Roadwork | undefined {
  if (hashSeed(`roadwork:${seed}`) % ONE_IN) return undefined;
  const here = STRETCHES.filter((s) => onRoad(level, s));
  return here.length ? closeStreet(here[hashSeed(`roadwork-where:${seed}`) % here.length]!) : undefined;
}
const onRoad = (level: Level, s: Place): boolean =>
  !!level.routes?.length &&
  (level.surfaces ?? []).some(({ kind, area: a }) => {
    if (kind !== 'road') return false;
    return [-ROW, ROW].every((d) => {
      const p = spot(s, 0, d);
      return p.x > a.minX && p.x < a.maxX && p.z > a.minZ && p.z < a.maxZ;
    });
  });

/** The stretch with everything put out: the rows at both ends, the board in front of each. */
export function closeStreet(s: Place & { id: string }): Roadwork {
  const bits: WorksBit[] = [];
  const put = (kind: WorksBit['kind'], across: number, along: number, turn: number) =>
    bits.push({ kind, ...spot(s, across, along), yaw: s.yaw + turn, tip: 0, vx: 0, vz: 0, spin: 0 });
  for (const end of [1, -1]) {
    const face = end > 0 ? 0 : Math.PI;
    const n = s.half > 4 ? 3 : 2;
    for (let i = 0; i < n; i++)
      put('barrier', (i - (n - 1) / 2) * 2.5, end * (ROW - 0.4 + (i % 2) * 0.3), face + (i - 1) * 0.09);
    // They ran out of barriers.
    put('cone', end * (s.half - 0.35), end * (ROW + 0.3), 0);
    put('cone', -end * (s.half - 0.45), end * (ROW - 1.4), 0);
    put('sign', end * (s.half > 4 ? 1.3 : 0.6), end * (ROW + 1), face);
  }
  put('cone', -2.6, 1.4, 0);
  put('cone', 2.5, -1.7, 0);
  return { id: s.id, x: s.x, z: s.z, yaw: s.yaw, half: s.half, bits, told: [] };
}

// ---------------------------------------------------------------- the men

/** Whose voice each of them has (walk-ons with recordings of their own), and where he stands. */
export const WORKERS = [
  { voice: 'gymGuy', across: -2.55, along: -0.6, pose: 'browse' },
  { voice: 'stoner', across: 1.1, along: 2.75, pose: undefined },
  { voice: 'conspiracyUncle', across: 2.3, along: 1.9, pose: 'converse' },
] as const;

export function hireWorkers(world: World): void {
  const r = world.roadwork;
  if (!r) return;
  WORKERS.forEach((m, job) => {
    const at = spot(r, m.across, m.along);
    world.walkers.push({
      pos: { x: at.x, y: 0, z: at.z },
      yaw: Math.atan2(r.x - at.x, r.z - at.z),
      walk: 'roadwork',
      next: 0,
      speed: 1.2,
      phase: job * 2,
      job,
    });
  });
}

/** He stands by the hole and looks at it, or at whatever is in it. Moved off, he strolls back. */
export function standAbout(world: World, w: Walker, stroll: (dir: XZ) => void): void {
  const r = world.roadwork;
  const m = WORKERS[w.job ?? 0];
  if (!r || !m) return;
  const post = spot(r, m.across, m.along);
  const d = { x: post.x - w.pos.x, z: post.z - w.pos.z };
  const far = Math.hypot(d.x, d.z);
  // There is a car where he stood: he will not get any nearer, and does not walk on the spot.
  const taken = world.cars.some((c) => c.pit && Math.hypot(c.pos.x - post.x, c.pos.z - post.z) < 3.2);
  const go = far > (w.waitT ? 0.25 : 0.9) && !(taken && far < 4);
  let look = Math.atan2(r.x - w.pos.x, r.z - w.pos.z);
  if (go) {
    // Round the hole, not over it.
    let dir = { x: d.x / far, z: d.z / far };
    const out = { x: w.pos.x - r.x, z: w.pos.z - r.z };
    const off = Math.hypot(out.x, out.z) || 1;
    if (off < HOLE.edge + 0.7 && dir.x * out.x + dir.z * out.z < 0) {
      const side = out.x * dir.z - out.z * dir.x > 0 ? 1 : -1;
      dir = { x: (-out.z / off) * side, z: (out.x / off) * side };
    }
    stroll(dir);
    look = Math.atan2(dir.x, dir.z);
    w.phase += DT * 7;
  }
  // `waitT` here only says that he is on his way back, so he goes all the way.
  if (go) w.waitT = 1;
  else delete w.waitT;
  const turn = Math.atan2(Math.sin(look - w.yaw), Math.cos(look - w.yaw));
  w.yaw += turn * Math.min(1, 5 * DT);
}

/** How he stands: into the hole, or with a point to make now and then. */
export function workPose(w: Walker): 'browse' | 'converse' | undefined {
  if (w.job === undefined || w.down || w.react || w.waitT) return undefined;
  return WORKERS[w.job]?.pose;
}

// ---------------------------------------------------------------- what cars do to it

/** A car's nose (1) or tail (-1). */
const end = (car: Vehicle, way: 1 | -1): XZ => {
  const z = ((car.half ?? CAR_HALF).z - 0.45) * way;
  return { x: car.pos.x + Math.sin(car.yaw) * z, z: car.pos.z + Math.cos(car.yaw) * z };
};
/** Holding the other way this long gets it out (s); how fast it comes, and for how long. */
const PULL_S = 0.7;
const OUT = { v: 3.4, s: 0.95 } as const;
const DROP_S = 0.22;
/** How much further it goes in as it drops (m). */
const OVER = 1.2;

/** How far the car tips into it (radians), and how far down that puts the people in it (m). */
export const PIT_TILT = 0.34;
export const pitDrop = (pit: Vehicle['pit']): number => (pit ? pit.deep * 0.47 : 0);

/** Along the way it points, unless something is there. */
function roll(world: World, car: Vehicle, step: number): void {
  const was = { ...car.pos };
  car.pos.x += Math.sin(car.yaw) * step;
  car.pos.z += Math.cos(car.yaw) * step;
  if (carBlocked(world, car)) car.pos = was;
}

/** In the hole: stuck there until its driver backs out. Called instead of its physics (`updateCars`). */
export function stepPit(world: World, car: Vehicle): void {
  const p = car.pit!;
  car.speed = 0;
  delete car.drift;
  car.steer *= 0.9;
  if (p.out === undefined) {
    const drv = car.seats[0]!;
    const throttle = drv >= 0 && world.officers[drv]?.alive ? (car.input?.throttle ?? 0) : 0;
    p.pull = throttle * p.end < -0.3 ? p.pull + DT : Math.max(0, p.pull - DT);
    if (p.deep < 1) {
      // On over the edge as it goes down.
      p.deep = Math.min(1, p.deep + DT / DROP_S);
      roll(world, car, ((p.end * OVER) / DROP_S) * DT);
    }
    if (p.pull >= PULL_S) p.out = 0;
    return;
  }
  roll(world, car, -p.end * OUT.v * DT);
  p.out += DT;
  p.deep = Math.max(0, 1 - p.out / (OUT.s * 0.6));
  if (p.out < OUT.s) return;
  delete car.pit;
  car.speed = -p.end * OUT.v;
}

function fallIn(world: World, r: Roadwork, car: Vehicle): void {
  if (car.pit || car.rail !== undefined || Math.abs(car.speed) < 0.8) return;
  const way = car.speed > 0 ? 1 : -1;
  const at = end(car, way);
  if (Math.hypot(at.x - r.x, at.z - r.z) > HOLE.r) return;
  const hard = Math.max(7, Math.abs(car.speed));
  car.pit = { end: way, deep: 0, pull: 0 };
  car.speed = 0;
  wearCar(car, hard);
  dentAt(car, { x: at.x, y: 0, z: at.z }, hard);
  world.events.push({ t: world.t, type: 'carCrash', speed: hard, car: car.id, at: { ...car.pos } });
  r.seen = { what: 'pit', at: world.t };
}

/** Everything a car touches there goes flying. Nothing stops it. */
function knock(world: World, r: Roadwork): void {
  let moved = false;
  const bits = r.bits.map((b) => {
    let n = b;
    for (const car of world.cars) {
      const v = car.speed;
      if (Math.abs(v) < 0.6) continue;
      const half = car.half ?? CAR_HALF;
      const [s, c] = [Math.sin(car.yaw), Math.cos(car.yaw)];
      const [dx, dz] = [n.x - car.pos.x, n.z - car.pos.z];
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      const wide = n.kind === 'cone' ? 0.15 : 0.45;
      if (Math.abs(lx) > half.x + wide || Math.abs(lz) > half.z + 0.25) continue;
      const course = car.yaw + (car.drift ?? 0);
      const fast = Math.sign(v) * Math.min(11, Math.abs(v) * 1.15 + 0.6);
      const side = (lx || 0.1) * 1.6;
      if (n.tip === 0) {
        if (world.t - (r.noise ?? -9) > 0.12) {
          r.noise = world.t;
          world.events.push({ t: world.t, type: 'coneHit', pos: { x: n.x, y: 0.4, z: n.z } });
        }
        if (!car.ai) r.seen ??= { what: 'cones', at: world.t };
      }
      n = {
        ...n,
        tip: Math.max(n.tip, 0.01),
        vx: Math.sin(course) * fast + c * side,
        vz: Math.cos(course) * fast - s * side,
        spin: (lx > 0 ? -1 : 1) * Math.min(9, 2 + Math.abs(v) * 0.6),
      };
    }
    n = slideOn(world, r, n);
    if (n !== b) moved = true;
    return n;
  });
  if (moved) r.bits = bits.filter((b) => (b.down ?? 0) < 1.6);
}

function slideOn(world: World, r: Roadwork, b: WorksBit): WorksBit {
  if (!b.tip) return b;
  if (b.down !== undefined || Math.hypot(b.x - r.x, b.z - r.z) < HOLE.r - 0.4) {
    const [x, z] = [b.x + b.vx * 0.3 * DT, b.z + b.vz * 0.3 * DT];
    return { ...b, x, z, tip: Math.min(1, b.tip + DT * 4.5), down: (b.down ?? 0) + DT * 3.2 };
  }
  const v = Math.hypot(b.vx, b.vz);
  if (b.tip === 1 && v === 0) return b;
  const slow = v > 0 ? Math.max(0, v - 9 * DT) / v : 0;
  const next = { x: b.x + b.vx * DT, z: b.z + b.vz * DT };
  const hit = solidsNearPoint(geometryNow(world).solids, next.x, next.z, 0.4).some(
    (s) => next.x > s.minX - 0.3 && next.x < s.maxX + 0.3 && next.z > s.minZ - 0.3 && next.z < s.maxZ + 0.3,
  );
  return {
    ...b,
    ...(hit ? {} : next),
    vx: hit ? 0 : b.vx * slow,
    vz: hit ? 0 : b.vz * slow,
    yaw: b.yaw + b.spin * DT,
    spin: hit || !slow ? 0 : b.spin * Math.exp(-3 * DT),
    tip: Math.min(1, b.tip + DT * 4.5),
  };
}

export function updateRoadwork(world: World): void {
  const r = world.roadwork;
  if (!r) return;
  knock(world, r);
  for (const car of world.cars) fallIn(world, r, car);
}

/** Nobody walks into the hole, or through a barrier that is standing. */
export function keepOffWorks(world: World, p: Vec3, radius: number): void {
  const r = world.roadwork;
  if (!r || !inWorks(r, p, 4)) return;
  const [dx, dz] = [p.x - r.x, p.z - r.z];
  const d = Math.hypot(dx, dz);
  const need = HOLE.edge + radius;
  if (d < need) {
    p.x = r.x + (d > 1e-6 ? dx / d : 1) * need;
    p.z = r.z + (d > 1e-6 ? dz / d : 0) * need;
  }
  for (const b of r.bits) {
    if (b.tip) continue;
    const half = b.kind === 'cone' ? 0.14 : b.kind === 'sign' ? 0.8 : 0.95;
    const [s, c] = [Math.sin(b.yaw), Math.cos(b.yaw)];
    const lx = (p.x - b.x) * c - (p.z - b.z) * s;
    const lz = (p.x - b.x) * s + (p.z - b.z) * c;
    const ox = lx - Math.max(-half, Math.min(half, lx));
    const oz = lz - Math.max(-0.14, Math.min(0.14, lz));
    const gap = Math.hypot(ox, oz);
    if (gap >= radius) continue;
    // (Right inside: out the way the barrier faces.)
    const push = gap > 1e-6 ? { x: (ox / gap) * (radius - gap), z: (oz / gap) * (radius - gap) } : { x: 0, z: radius }; // prettier-ignore
    p.x += push.x * c + push.z * s;
    p.z += -push.x * s + push.z * c;
  }
}

/** For the view. */
export const worksFrame = (r: Roadwork) => ({ x: r.x, z: r.z, yaw: r.yaw, half: r.half, bits: r.bits });
