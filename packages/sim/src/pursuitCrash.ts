import type { Level } from '@ci/shared';
import type { Pursuit, Vehicle, World } from './types';
import { CAR_HALF } from './vehicle';

/**
 * The crash (trunk and spikes plan, step K4). The runner always ends up in a building. Once its
 * tyres are gone, or it has got past the strip and run on a couple of blocks, it leaves the road
 * along a spin-out path: one smooth curve from where it is to a crash target written into the
 * level, fishtailing as it goes. It is not free physics, so both co-op players see the same crash.
 *
 * A target is only used when the whole curve to it is clear of other buildings and of every
 * officer, so the car never goes through a wall on the way and never lands on anybody.
 */

export type CrashTarget = NonNullable<Level['crashTargets']>[number];
export type CrashPlan = NonNullable<Pursuit['crash']>;
type Box = { minX: number; maxX: number; minZ: number; maxZ: number };

/** The level's crash targets (none on a level without them). */
export const crashTargets = (level: Level): readonly CrashTarget[] => level.crashTargets ?? [];

/** How far into the front the nose ends up, unless the target says otherwise (m). */
const DEPTH = 1;
/** Speed at the wall (m/s; about 32 km/h, after scrubbing most of it off on its rims). */
export const IMPACT_SPEED = 9;
/** How far ahead a target has to be to be reachable, and how far is too far (m). */
const MIN_AHEAD = 14;
const MAX_AHEAD = 78;
/** Nobody on foot is ever nearer the car's path than this (m, from the car's centre line). */
export const CRASH_CLEAR = 2.4;
const STEPS = 32;

const walls = new WeakMap<object, Box[]>();
/** Everything solid enough to stop a car: buildings, houses, parked cars, skips. */
function obstacles(level: Level): Box[] {
  let list = walls.get(level);
  if (!list) {
    list = [
      // (Benches, poles, carts and wire fences do not stop a car: it goes through those.)
      ...level.solids.filter(
        (s) => Math.min(s.maxX - s.minX, s.maxZ - s.minZ) >= 1 && (s.maxX - s.minX) * (s.maxZ - s.minZ) >= 3,
      ),
      ...(level.buildings ?? []).map((b) => b.area),
    ];
    walls.set(level, list);
  }
  return list;
}

/** Whether a car-sized box at this pose overlaps an axis-aligned box. */
function carHits(x: number, z: number, yaw: number, b: Box, pad: number): boolean {
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  const hx = CAR_HALF.x + pad;
  const hz = CAR_HALF.z + pad;
  // The world axes.
  const ex = Math.abs(c) * hx + Math.abs(s) * hz;
  const ez = Math.abs(s) * hx + Math.abs(c) * hz;
  if (x + ex <= b.minX || x - ex >= b.maxX || z + ez <= b.minZ || z - ez >= b.maxZ) return false;
  // The car's own axes.
  const bx = (b.minX + b.maxX) / 2 - x;
  const bz = (b.minZ + b.maxZ) / 2 - z;
  const bw = (b.maxX - b.minX) / 2;
  const bd = (b.maxZ - b.minZ) / 2;
  if (Math.abs(bx * c - bz * s) >= hx + bw * Math.abs(c) + bd * Math.abs(s)) return false;
  if (Math.abs(bx * s + bz * c) >= hz + bw * Math.abs(s) + bd * Math.abs(c)) return false;
  return true;
}

/** The point and direction `u` (0 to 1) of the way along a plan's curve. */
function curve(p: CrashPlan, u: number): { x: number; z: number; tx: number; tz: number } {
  const L = Math.hypot(p.x3 - p.x0, p.z3 - p.z0);
  const x1 = p.x0 + Math.sin(p.yaw0) * L * 0.45;
  const z1 = p.z0 + Math.cos(p.yaw0) * L * 0.45;
  const x2 = p.x3 - Math.sin(p.yaw3) * L * 0.35;
  const z2 = p.z3 - Math.cos(p.yaw3) * L * 0.35;
  const v = 1 - u;
  const a = v * v * v;
  const b = 3 * v * v * u;
  const c = 3 * v * u * u;
  const d = u * u * u;
  return {
    x: a * p.x0 + b * x1 + c * x2 + d * p.x3,
    z: a * p.z0 + b * z1 + c * z2 + d * p.z3,
    tx: 3 * v * v * (x1 - p.x0) + 6 * v * u * (x2 - x1) + 3 * u * u * (p.x3 - x2),
    tz: 3 * v * v * (z1 - p.z0) + 6 * v * u * (z2 - z1) + 3 * u * u * (p.z3 - z2),
  };
}

/** Distance along the curve at each of `STEPS` equal steps of `u`. */
function lengths(p: CrashPlan): number[] {
  const out = [0];
  let last = curve(p, 0);
  for (let i = 1; i <= STEPS; i++) {
    const q = curve(p, i / STEPS);
    out.push(out[i - 1]! + Math.hypot(q.x - last.x, q.z - last.z));
    last = q;
  }
  return out;
}

/** A whole number from a seed and a salt (the pursuit's own dice, not the world's). */
function dice(seed: number, salt: number, n: number): number {
  let h = (seed ^ Math.imul(salt + 1, 0x9e3779b1)) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) % n;
}

/**
 * Picks a crash target the car can reach from where it is now, and the curve to it. Null when
 * nothing ahead is reachable yet (the car carries on along the road and asks again).
 */
export function planCrash(world: World, p: Pursuit, car: Vehicle): CrashPlan | null {
  const all = crashTargets(world.level);
  const fx = Math.sin(car.yaw);
  const fz = Math.cos(car.yaw);
  const found: { plan: CrashPlan; ahead: number }[] = [];
  for (const t of all) {
    const dx = t.at.x - car.pos.x;
    const dz = t.at.z - car.pos.z;
    const ahead = dx * fx + dz * fz;
    const lat = Math.abs(dx * fz - dz * fx);
    if (ahead < MIN_AHEAD || ahead > MAX_AHEAD || lat > ahead * 0.9 + 3) continue;
    // It arrives turned partly into the wall and partly the way it was going.
    let ix = t.into.x * 0.85 + fx * 0.55;
    let iz = t.into.z * 0.85 + fz * 0.55;
    const il = Math.hypot(ix, iz) || 1;
    ix /= il;
    iz /= il;
    // Coming at the wall from behind it is no good.
    if (ix * t.into.x + iz * t.into.z < 0.5) continue;
    const back = CAR_HALF.z - (t.depth ?? DEPTH);
    const v0 = Math.max(car.speed, IMPACT_SPEED + 1);
    const plan: CrashPlan = {
      target: t.id,
      t0: world.t,
      dur: 0,
      x0: car.pos.x,
      z0: car.pos.z,
      yaw0: car.yaw,
      x3: t.at.x - ix * back,
      z3: t.at.z - iz * back,
      yaw3: Math.atan2(ix, iz),
      v0,
      wob: dice(p.seed, 22, 2) ? 1 : -1,
    };
    const len = lengths(plan)[STEPS]!;
    plan.dur = len / ((v0 + IMPACT_SPEED) / 2);
    if (clear(world, plan, t)) found.push({ plan, ahead });
  }
  if (!found.length) return null;
  // One of the nearer ones, so it happens in front of whoever laid the strip.
  const nearest = Math.min(...found.map((f) => f.ahead));
  const near = found.filter((f) => f.ahead <= nearest + 22);
  return near[dice(p.seed, 21, near.length)]!.plan;
}

/** Whether the whole curve misses every other building and every officer. */
function clear(world: World, plan: CrashPlan, t: CrashTarget): boolean {
  const own = (b: Box) => {
    // The front it is aimed at (and whatever stands right behind that front).
    const px = t.at.x + t.into.x * 0.6;
    const pz = t.at.z + t.into.z * 0.6;
    if (px > b.minX && px < b.maxX && pz > b.minZ && pz < b.maxZ) return true;
    const nx = Math.max(b.minX, Math.min(t.at.x, b.maxX));
    const nz = Math.max(b.minZ, Math.min(t.at.z, b.maxZ));
    return Math.hypot(nx - t.at.x, nz - t.at.z) < 0.3;
  };
  const boxes = obstacles(world.level).filter((b) => !own(b));
  for (let i = 0; i <= STEPS * 2; i++) {
    const q = curve(plan, i / (STEPS * 2));
    const yaw = Math.atan2(q.tx, q.tz);
    for (const b of boxes) if (carHits(q.x, q.z, yaw, b, 0.3)) return false;
    for (const o of world.officers) {
      if (o.seated) continue;
      const ox = o.pos.x - q.x;
      const oz = o.pos.z - q.z;
      const s = Math.sin(yaw);
      const c = Math.cos(yaw);
      // Measured from the car's footprint, not its middle.
      const side = Math.max(0, Math.abs(ox * c - oz * s) - CAR_HALF.x);
      const along = Math.max(0, Math.abs(ox * s + oz * c) - CAR_HALF.z);
      if (Math.hypot(side, along) < CRASH_CLEAR - CAR_HALF.x) return false;
    }
  }
  return true;
}

/** Where the car is `dt` seconds into its spin-out. `done` once it is in the wall. */
export function crashPose(
  plan: CrashPlan,
  dt: number,
): { x: number; z: number; yaw: number; speed: number; done: boolean } {
  const tt = Math.max(0, Math.min(plan.dur, dt));
  const table = lengths(plan);
  const len = table[STEPS]!;
  const dist = Math.min(len, plan.v0 * tt + ((IMPACT_SPEED - plan.v0) / (2 * plan.dur)) * tt * tt);
  let i = 1;
  while (i < STEPS && table[i]! < dist) i++;
  const span = table[i]! - table[i - 1]! || 1;
  const u = (i - 1 + (dist - table[i - 1]!) / span) / STEPS;
  const q = curve(plan, u);
  const k = tt / plan.dur;
  // Fishtailing: wide swings at first, settling as it runs out of road.
  const tail = plan.wob * Math.sin(tt * 7.5) * (0.42 * (1 - k) + 0.08) * Math.min(1, tt * 3);
  return {
    x: q.x,
    z: q.z,
    yaw: Math.atan2(q.tx, q.tz) + tail * (1 - k * k),
    speed: plan.v0 + (IMPACT_SPEED - plan.v0) * k,
    done: dt >= plan.dur,
  };
}
