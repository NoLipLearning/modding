import { offStreet } from './streetStop';
import { HANDLER, bodyOf } from './bodies';
import { crewPose } from './fireCrewPose';
import {
  dot,
  dropAt,
  heightAt,
  normalize,
  sub,
  type AnimalPart,
  type Level,
  type Vec3,
  type Zone,
} from '@ci/shared';
import { geometryNow } from './stopCar';
import { anyBoxNearRay, boxesNearRay } from './colliderGrid';
import { throughCars, type PaneHit } from './carGlass';
import { CRITTER_TAG, type Critter } from './critters';
import { DRONE_TAG, meetDrone } from './swarmShape';
import { DOG, RACCOON, hitAnimal, type Stance } from './animalShape';
import { DOG_SIZE, K9_TAG, dogStance } from './k9Hurt';
import { doorNearRay, doorSegment } from './doors';
import { partLost } from './limbs';
import { tripping } from './trip';
import { applyT, forwardKinematics, hitVolumes, POSES, type HitVolume, type Skeleton } from './skeleton';
import type { Driver, Frame, World } from './types';
import { postBody } from './residents';
import { ragdollSkeleton } from './ragdoll/skeleton';

export type RayHit =
  | { kind: 'driver'; zone: Zone; part: number; local: Vec3; p: Vec3; n: Vec3; dist: number; si?: number }
  | { kind: 'civilian'; id: string; zone: Zone; part: number; local: Vec3; p: Vec3; n: Vec3; dist: number }
  | { kind: 'world'; p: Vec3; n: Vec3; dist: number; tag: string; part?: AnimalPart; pane?: PaneHit };

const at = (o: Vec3, d: Vec3, t: number): Vec3 => ({ x: o.x + d.x * t, y: o.y + d.y * t, z: o.z + d.z * t });

/** Ray vs capsule (segment a-b, radius r). Returns distance or -1. (Inigo Quilez's formulation.) */
function rayCapsule(ro: Vec3, rd: Vec3, a: Vec3, b: Vec3, r: number): number {
  const ba = sub(b, a);
  const oa = sub(ro, a);
  const baba = dot(ba, ba);
  const bard = dot(ba, rd);
  const baoa = dot(ba, oa);
  const rdoa = dot(rd, oa);
  const oaoa = dot(oa, oa);
  const A = baba - bard * bard;
  const B = baba * rdoa - baoa * bard;
  const C = baba * oaoa - baoa * baoa - r * r * baba;
  const h = B * B - A * C;
  if (h >= 0 && A > 1e-9) {
    const t = (-B - Math.sqrt(h)) / A;
    const y = baoa + t * bard;
    if (y > 0 && y < baba && t >= 0) return t;
  }
  for (const cap of [a, b]) {
    const oc = sub(ro, cap);
    const bb = dot(rd, oc);
    const cc = dot(oc, oc) - r * r;
    const hh = bb * bb - cc;
    if (hh >= 0) {
      const t = -bb - Math.sqrt(hh);
      if (t >= 0) return t;
    }
  }
  return -1;
}

/** Whether somebody's own head or trunk is between a camera and a point on them (the hand behind their back). */
export function ownBodyHides(s: Skeleton, from: Vec3, to: Vec3): boolean {
  const d = sub(to, from);
  const dist = Math.hypot(d.x, d.y, d.z);
  if (dist < 1e-6) return false;
  const rd = normalize(d);
  return hitVolumes(s).some((v) => {
    if (v.rim || (v.zone !== 'head' && v.zone !== 'torso')) return false;
    const t = rayCapsule(from, rd, v.a, v.b, v.r);
    return t >= 0 && t < dist - 0.05;
  });
}

function closestOnSegment(p: Vec3, a: Vec3, b: Vec3): Vec3 {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)));
  return at(a, ab, t);
}

/** Ray vs axis-aligned box (slab method). Returns distance and outward normal. */
export function rayBox(ro: Vec3, rd: Vec3, c: Vec3, h: Vec3): { t: number; n: Vec3 } | null {
  let tmin = -Infinity;
  let tmax = Infinity;
  let n: Vec3 = { x: 0, y: 0, z: 0 };
  for (const ax of ['x', 'y', 'z'] as const) {
    const lo = c[ax] - h[ax];
    const hi = c[ax] + h[ax];
    if (Math.abs(rd[ax]) < 1e-12) {
      if (ro[ax] < lo || ro[ax] > hi) return null;
      continue;
    }
    let t1 = (lo - ro[ax]) / rd[ax];
    let t2 = (hi - ro[ax]) / rd[ax];
    let sign = -1;
    if (t1 > t2) {
      [t1, t2] = [t2, t1];
      sign = 1;
    }
    if (t1 > tmin) {
      tmin = t1;
      n = { x: 0, y: 0, z: 0 };
      n[ax] = sign;
    }
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }
  return tmin >= 0 ? { t: tmin, n } : null;
}

/** `rayBox` when only the distance matters (sight lines): the same sums, nothing made. -1 is a miss. */
function rayBoxDist(ro: Vec3, rd: Vec3, c: Vec3, h: Vec3): number {
  let tmin = -Infinity;
  let tmax = Infinity;
  for (let k = 0; k < 3; k++) {
    const o = k === 0 ? ro.x : k === 1 ? ro.y : ro.z;
    const d = k === 0 ? rd.x : k === 1 ? rd.y : rd.z;
    const m = k === 0 ? c.x : k === 1 ? c.y : c.z;
    const e = k === 0 ? h.x : k === 1 ? h.y : h.z;
    const lo = m - e;
    const hi = m + e;
    if (Math.abs(d) < 1e-12) {
      if (o < lo || o > hi) return -1;
      continue;
    }
    const a = (lo - o) / d;
    const b = (hi - o) / d;
    tmin = Math.max(tmin, Math.min(a, b));
    tmax = Math.min(tmax, Math.max(a, b));
    if (tmin > tmax) return -1;
  }
  return tmin >= 0 ? tmin : -1;
}

/** The driver's body: ragdoll frames while ragdolled, else the animated pose. */
export function driverSkeleton(world: World): Skeleton {
  return suspectSkeleton(world.driver);
}

/** Any suspect's body (the main one or an extra). */
export function suspectSkeleton(d: Driver): Skeleton {
  return d.ragdoll ? ragdollSkeleton(d.ragdoll) : forwardKinematics(d.pose, d.pos, d.yaw);
}

/** The driver's body as recorded in a frame (replay). */
export function driverSkeletonFromFrame(fd: Frame['driver']): Skeleton {
  return fd.ragdoll ? ragdollSkeleton(fd.ragdoll) : forwardKinematics(fd.pose, fd.pos, fd.yaw);
}

/** Door panels are this tall (matches the rendered door). */
export const DOOR_HEIGHT = 2.05;

/** Ray vs a vertical panel standing on segment a-b (XZ), from y = 0 to `h`. Either face counts. */
function rayPanel(ro: Vec3, rd: Vec3, a: Vec3, b: Vec3, h: number): { t: number; n: Vec3 } | null {
  const ex = b.x - a.x;
  const ez = b.z - a.z;
  let n = { x: -ez, y: 0, z: ex };
  const nl = Math.hypot(n.x, n.z);
  if (nl < 1e-9) return null;
  n = { x: n.x / nl, y: 0, z: n.z / nl };
  const den = rd.x * n.x + rd.z * n.z;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((a.x - ro.x) * n.x + (a.z - ro.z) * n.z) / den;
  if (t < 0) return null;
  const p = at(ro, rd, t);
  if (p.y < 0 || p.y > h) return null;
  const k = ((p.x - a.x) * ex + (p.z - a.z) * ez) / (ex * ex + ez * ez);
  if (k < 0 || k > 1) return null;
  return { t, n: den > 0 ? { x: -n.x, y: 0, z: -n.z } : n };
}

/** What can stand in the way of a look: the world as it is, or a moment of a recording (`sight.ts`). */
export type Place = Pick<World, 'level' | 'doors' | 'cars' | 'glass' | 'site'>;

/** A wall (or anything else solid that tall) between two points; doors are not looked at. */
export function wallBetween(world: Place, from: Vec3, to: Vec3): boolean {
  const d = sub(to, from);
  const dist = Math.hypot(d.x, d.y, d.z);
  if (dist < 1e-6) return false;
  const rd = normalize(d);
  const solid = geometryNow(world).colliders;
  return anyBoxNearRay(solid, from, rd, dist, (i) => {
    const t = rayBoxDist(from, rd, solid[i]!.center, solid[i]!.half);
    return t >= 0 && t < dist - 0.05;
  });
}

/**
 * True when nothing solid (walls, closed doors, furniture, cars) is between two points. People don't block.
 * `glass`: cars are their own shape with windows to look through, not boxes.
 */
export function lineOfSight(world: Place, from: Vec3, to: Vec3, glass = false): boolean {
  const d = sub(to, from);
  const dist = Math.hypot(d.x, d.y, d.z);
  if (dist < 1e-6) return true;
  // What `raycast` finds without people in it, but it stops at the first thing in the way: this runs
  // hundreds of times a tick (what the bodycam has seen of every room), and most looks end at a wall.
  const rd = normalize(d);
  const limit = dist - 0.05;
  let best = Infinity;
  const solid = geometryNow(world).colliders;
  const cars = glass ? throughCars(world, solid, from, rd, dist) : null;
  if (cars?.metal && cars.metal.dist < limit) return false;
  const wall = anyBoxNearRay(solid, from, rd, dist, (i) => {
    if (cars?.mine.has(i)) return false;
    const c = solid[i]!;
    const t = rayBoxDist(from, rd, c.center, c.half);
    if (t >= 0 && t <= dist && t < best) best = t;
    return best < limit;
  });
  if (wall) return false;
  const doors = world.level.doors ?? [];
  for (let i = 0; i < doors.length; i++) {
    const def = doors[i]!;
    if (def.kind === 'gate' || world.doors[i]?.off !== undefined) continue;
    if (!doorNearRay(def, from, rd, dist)) continue;
    const [a, b] = doorSegment(def, world.doors[i]?.angle ?? 0);
    const r = rayPanel(from, rd, a, b, DOOR_HEIGHT);
    if (r && r.t <= dist && r.t < best) best = r.t;
    if (best < limit) return false;
  }
  if (world.level.terrain) {
    const t = rayHill(world.level, from, rd, Math.min(dist, best));
    if (t >= 0) best = t;
  } else if (rd.y < -1e-9) {
    const t = toGround(world.level, from, rd);
    if (t >= 0 && t <= dist && t < best) best = t;
  }
  if (best < limit) return false;
  if (world.level.hills?.length) {
    const t = rayHumps(world.level, from, rd, Math.min(dist, best));
    if (t >= 0) best = t;
  }
  return best >= limit;
}

/** How far down a ray the flat ground is, or the sea where that is what it comes down on. */
function toGround(level: Level, from: Vec3, rd: Vec3): number {
  const t = -from.y / rd.y;
  const drop = dropAt(level, from.x + rd.x * t, from.z + rd.z * t);
  return drop ? (drop - from.y) / rd.y : t;
}

/** Which way the ground faces at a point of a level with hills. */
function slopeAt(level: Level, x: number, z: number): Vec3 {
  const e = 0.1;
  return normalize({
    x: heightAt(level, x - e, z) - heightAt(level, x + e, z),
    y: 2 * e,
    z: heightAt(level, x, z - e) - heightAt(level, x, z + e),
  });
}

/** How far along a ray it goes into a hilly ground, or -1: walked in short steps, then halved in on. */
function rayHill(level: Level, origin: Vec3, rd: Vec3, max: number, from = 0): number {
  const over = (t: number) => {
    const p = at(origin, rd, t);
    return p.y - heightAt(level, p.x, p.z);
  };
  if (over(from) < 0) return -1;
  for (let lo = from; lo < max; lo += 0.25) {
    const hi = Math.min(max, lo + 0.25);
    if (over(hi) >= 0) continue;
    let a = lo;
    let b = hi;
    for (let i = 0; i < 12; i++) {
      const m = (a + b) / 2;
      if (over(m) >= 0) a = m;
      else b = m;
    }
    return a;
  }
  return -1;
}

/**
 * The same for a flat level with little hills on it. The long march is only done where the ray passes low over one,
 * because every look anybody takes across town comes through here.
 */
function rayHumps(level: Level, origin: Vec3, rd: Vec3, max: number): number {
  let best = -1;
  let top = 0;
  for (const k of level.hills!) top += k.h;
  // Over the top of all of them from end to end, like most looks from one head to another.
  if (Math.min(origin.y, origin.y + rd.y * max) > top + 1e-6) return -1;
  for (const k of level.hills!) {
    let a = 0;
    let b = best < 0 ? max : best;
    for (let axis = 0; axis < 3 && a < b; axis++) {
      const o = axis === 0 ? origin.x : axis === 1 ? origin.z : origin.y;
      const d = axis === 0 ? rd.x : axis === 1 ? rd.z : rd.y;
      const lo = axis === 0 ? k.x - k.rx : axis === 1 ? k.z - k.rz : -0.01;
      const hi = axis === 0 ? k.x + k.rx : axis === 1 ? k.z + k.rz : top;
      if (Math.abs(d) < 1e-9) {
        if (o < lo || o > hi) b = -1;
        continue;
      }
      const p = (lo - o) / d;
      const q = (hi - o) / d;
      a = Math.max(a, Math.min(p, q));
      b = Math.min(b, Math.max(p, q));
    }
    if (a >= b) continue;
    const t = rayHill(level, origin, rd, b, a);
    if (t >= 0 && (best < 0 || t < best)) best = t;
  }
  return best;
}

/** A point `h` metres above the ground at `p`, for looking from or at somebody standing there. */
export const above = (world: World, p: { x: number; z: number }, h: number): Vec3 => ({
  x: p.x,
  y: heightAt(world.level, p.x, p.z) + h,
  z: p.z,
});

/** Where a ray meets one body no further off than `far`, or null. `skip` leaves out what is no longer there. */
export function meetBody(
  skel: Skeleton,
  big: boolean,
  origin: Vec3,
  rd: Vec3,
  far: number,
  skip: (v: HitVolume) => boolean = () => false,
) {
  type Met = { v: HitVolume; t: number };
  let near: Met | null = null;
  let rim: Met | null = null;
  let head = false;
  for (const v of hitVolumes(skel, big)) {
    if (skip(v)) continue;
    const t = rayCapsule(origin, rd, v.a, v.b, v.r);
    if (t < 0) continue;
    if (v.rim) rim = { v, t };
    else {
      if (v.zone === 'head') head = true;
      if (!near || t < near.t) near = { v, t };
    }
  }
  // The rim counts only for a round that would miss the head itself.
  if (rim && !head && (!near || rim.t < near.t)) near = rim;
  if (!near || near.t >= far) return null;
  const { v, t } = near;
  const p = at(origin, rd, t);
  const j = skel[v.pivot];
  return {
    zone: v.zone,
    part: v.part,
    local: applyT(j.R, sub(p, j.p)),
    p,
    n: normalize(sub(p, closestOnSegment(p, v.a, v.b))),
    dist: t,
  };
}

/** The civilian id a hit on passer-by `i` (world.walkers[i]) carries. */
export const walkerId = (i: number): string => `walker:${i}`;
/** The walker index a civilian id names, or -1 for a real civilian. */
export const walkerIndex = (id: string): number => (id.startsWith('walker:') ? Number(id.slice(7)) : -1);

/** Casts against the driver's body parts, the level's colliders and the ground plane (y = 0). */
export function raycast(
  world: World,
  origin: Vec3,
  dir: Vec3,
  maxDist: number,
  opts: {
    driver?: boolean;
    civilians?: boolean;
    shooter?: number;
    critters?: boolean;
    /**
     * Something fired: cars are their own shape with windows in it (`carGlass.ts`), not boxes. A list: it goes
     * through glass, and the windows it went through are put on it. `stop`: whole glass stops it (tag `glass`).
     */
    glass?: PaneHit[] | 'stop';
  } = {},
): RayHit | null {
  const rd = normalize(dir);
  const big = tripping(world);
  let best: RayHit | null = null;
  // Every suspect on the call; `si` says which one was hit (0, the main one, is left off).
  const suspects = opts.driver === false ? [] : [world.driver, ...world.extras];
  suspects.forEach((d, si) => {
    if (si && d.escaped) return;
    const skel = suspectSkeleton(d);
    const h = meetBody(
      skel,
      big,
      origin,
      rd,
      best?.dist ?? maxDist,
      (v) => !!d.lost && partLost(d, v.part, v.hand),
    );
    if (h) best = { kind: 'driver', ...h, ...(si ? { si } : {}) };
  });
  for (const c of opts.civilians === false ? [] : world.civilians) {
    if (c.state === 'gone') continue;
    const skel = bodyOf(world, c.id) ?? forwardKinematics(c.pose, c.pos, c.yaw);
    const h = meetBody(skel, big, origin, rd, best?.dist ?? maxDist);
    if (h) best = { kind: 'civilian', id: c.id, ...h };
  }
  // Passers-by on the pavements: shootable too (playtest), reported as civilians with a walker id.
  if (opts.civilians !== false)
    world.walkers.forEach((w, i) => {
      const limp = bodyOf(world, walkerId(i));
      if ((w.down && !limp) || offStreet(w)) return;
      const skel =
        limp ??
        (w.post
          ? forwardKinematics(postBody(world.level, w), { ...w.pos, y: w.pos.y + (w.up ?? 0) }, w.yaw)
          : forwardKinematics(POSES.idle, w.pos, w.yaw));
      const h = meetBody(skel, big, origin, rd, best?.dist ?? maxDist);
      if (h) best = { kind: 'civilian', id: walkerId(i), ...h };
    });
  // The ambulance crew: friendly fire is fire (playtest, Dec 10). Reported as civilians, id `medic:<i>`.
  if (opts.civilians !== false)
    (world.ems?.medics ?? []).forEach((m, i) => {
      const limp = bodyOf(world, `medic:${i}`);
      // Sat in the ambulance, only a shot that can get in through its windows finds them.
      if (m.gone || (m.seat && !opts.glass) || (m.down && !limp)) return;
      const skel = limp ?? forwardKinematics(m.pose, m.up ? { ...m.pos, y: m.pos.y + m.up } : m.pos, m.yaw);
      const h = meetBody(skel, big, origin, rd, best?.dist ?? maxDist);
      if (h) best = { kind: 'civilian', id: `medic:${i}`, ...h };
    });
  // The fire department, the same way (id `fire:<i>`).
  if (opts.civilians !== false)
    (world.fireCrew?.men ?? []).forEach((m, i) => {
      const limp = bodyOf(world, `fire:${i}`);
      if (m.gone || (m.act === 'down' && !limp)) return;
      const skel =
        limp ??
        forwardKinematics(
          crewPose(m.act, world.t - m.since, i),
          { ...m.pos, y: m.pos.y + (m.up ?? 0) },
          m.yaw,
        );
      const h = meetBody(skel, big, origin, rd, best?.dist ?? maxDist);
      if (h) best = { kind: 'civilian', id: `fire:${i}`, ...h };
    });
  // The K9 handler, the same way.
  const k9 = world.k9;
  if (opts.civilians !== false && k9 && k9.phase !== 'waiting' && k9.phase !== 'gone') {
    const h = k9.handler;
    const skel = bodyOf(world, HANDLER) ?? forwardKinematics(POSES.idle, h.pos, h.yaw);
    const met = meetBody(skel, big, origin, rd, best?.dist ?? maxDist);
    if (met) best = { kind: 'civilian', id: HANDLER, ...met };
  }
  // Partners on a co-op call: a stray round can find one (plan O9). Only checked when the caller
  // says which officer fired; the hit is tagged `officer:<index>`.
  if (opts.shooter !== undefined)
    world.officers.forEach((o, oi) => {
      if (oi === opts.shooter || !o.alive || o.away || (o.seated && !opts.glass)) return;
      const rise = heightAt(world.level, o.pos.x, o.pos.z);
      const sat = o.seated ? o.pos.y + (o.perch ?? 0) : 0;
      const a = { x: o.pos.x, y: o.seated ? sat + 0.66 : rise + (o.down ? 0.2 : 0.3), z: o.pos.z };
      const b = {
        x: o.pos.x,
        y: o.seated ? sat + 1.42 : rise + (o.down ? 0.3 : o.crouch ? 1.1 : 1.6),
        z: o.pos.z,
      };
      const t = rayCapsule(origin, rd, a, b, o.down ? 0.45 : o.seated ? 0.2 : 0.27);
      if (t < 0 || t > maxDist || (best && t >= best.dist)) return;
      const p = at(origin, rd, t);
      best = {
        kind: 'world',
        p,
        n: normalize(sub(p, closestOnSegment(p, a, b))),
        dist: t,
        tag: `officer:${oi}`,
      };
    });
  // Raccoons and the K9 stop a round too: tagged `critter:<id>` and `k9`, and only for somebody pulling a trigger.
  const animals = opts.critters || opts.shooter !== undefined;
  const animal = (tag: string, h: ReturnType<typeof hitAnimal>) => {
    if (!h || h.t > maxDist || (best && h.t >= best.dist)) return;
    best = { kind: 'world', p: at(origin, rd, h.t), n: h.n, dist: h.t, tag, part: h.part };
  };
  const raccoon = (c: Critter, stance: Exclude<Stance, 'sit'>) =>
    animal(
      `${CRITTER_TAG}${c.id}`,
      hitAnimal(rayCapsule, origin, rd, RACCOON[stance], { ...c, y: heightAt(world.level, c.x, c.z) + c.y }),
    );
  const dog =
    animals && world.k9 && world.k9.phase !== 'waiting' && world.k9.phase !== 'gone' ? world.k9 : null;
  const biscuit = () => {
    const { pos, yaw, mode } = dog!.dog;
    const y = heightAt(world.level, pos.x, pos.z);
    const place = { x: pos.x, y: y + (dog!.down?.y ?? 0), z: pos.z, yaw, size: DOG_SIZE };
    animal(K9_TAG, hitAnimal(rayCapsule, origin, rd, DOG[dogStance(mode)], place));
  };
  if (animals)
    for (const c of world.critters?.list ?? [])
      // The one on his own chest is under his gun, not in front of it.
      if (c.st !== 'dead' && !(c.st === 'cling' && c.on === opts.shooter))
        raccoon(
          c,
          c.st === 'down' ? 'down' : c.st === 'beg' || c.st === 'cling' || c.st === 'eat' ? 'up' : 'stand',
        );
  if (dog && !dog.down) biscuit();
  if (animals)
    for (const c of world.swarm?.list ?? []) {
      const t = meetDrone(c, origin, rd);
      if (t < 0 || t > maxDist || (best && t >= best.dist)) continue;
      const n = { x: -rd.x, y: -rd.y, z: -rd.z };
      best = { kind: 'world', p: at(origin, rd, t), n, dist: t, tag: `${DRONE_TAG}${c.id}`, part: 'body' };
    }
  const solid = geometryNow(world).colliders;
  const cars = opts.glass ? throughCars(world, solid, origin, rd, maxDist) : null;
  if (cars) {
    const pane = opts.glass === 'stop' ? cars.panes[0] : undefined;
    const stop = pane ?? cars.metal;
    if (stop && (!best || stop.dist < (best as RayHit).dist))
      best = {
        kind: 'world',
        p: at(origin, rd, stop.dist),
        n: stop.n,
        dist: stop.dist,
        tag: pane ? 'glass' : 'car',
        ...(pane ? { pane } : {}),
      };
  }
  for (const i of boxesNearRay(solid, origin, rd, maxDist)) {
    if (cars?.mine.has(i)) continue;
    const c = solid[i]!;
    const r = rayBox(origin, rd, c.center, c.half);
    if (!r || r.t > maxDist || (best && r.t >= best.dist)) continue;
    best = { kind: 'world', p: at(origin, rd, r.t), n: r.n, dist: r.t, tag: c.tag };
  }
  (world.level.doors ?? []).forEach((def, i) => {
    if (def.kind === 'gate' || world.doors[i]?.off !== undefined) return; // bars: sight and bullets pass
    if (!doorNearRay(def, origin, rd, maxDist)) return;
    const [a, b] = doorSegment(def, world.doors[i]?.angle ?? 0);
    const r = rayPanel(origin, rd, a, b, DOOR_HEIGHT);
    if (!r || r.t > maxDist || (best && r.t >= best.dist)) return;
    best = { kind: 'world', p: at(origin, rd, r.t), n: r.n, dist: r.t, tag: `door:${def.id}` };
  });
  if (world.level.terrain) {
    const t = rayHill(world.level, origin, rd, best ? Math.min(maxDist, best.dist) : maxDist);
    if (t >= 0) {
      const p = at(origin, rd, t);
      best = { kind: 'world', p, n: slopeAt(world.level, p.x, p.z), dist: t, tag: 'ground' };
    }
  } else if (rd.y < -1e-9) {
    const t = toGround(world.level, origin, rd);
    if (t >= 0 && t <= maxDist && (!best || t < best.dist))
      best = { kind: 'world', p: at(origin, rd, t), n: { x: 0, y: 1, z: 0 }, dist: t, tag: 'ground' };
  }
  if (world.level.hills?.length) {
    const t = rayHumps(world.level, origin, rd, Math.min(maxDist, (best as RayHit | null)?.dist ?? maxDist));
    if (t >= 0) {
      const p = at(origin, rd, t);
      best = { kind: 'world', p, n: slopeAt(world.level, p.x, p.z), dist: t, tag: 'ground' };
    }
  }
  // A body on the ground takes a round that would have gone into the dirt. It never shields anybody.
  const end = best as RayHit | null;
  if (animals && (!end || (end.kind === 'world' && !end.part && !end.tag.startsWith('officer:')))) {
    for (const c of world.critters?.list ?? []) if (c.st === 'dead' && !c.burst) raccoon(c, 'down');
    if (dog?.down) biscuit();
  }
  if (cars && Array.isArray(opts.glass)) {
    const far = (best as RayHit | null)?.dist ?? maxDist;
    opts.glass.push(...cars.panes.filter((p) => p.dist < far));
  }
  return best;
}
