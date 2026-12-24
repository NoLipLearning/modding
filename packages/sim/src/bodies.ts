import { heightAt, type Vec3, type Zone } from '@ci/shared';
import { civUp } from './civilians/ai';
import { crewPose } from './fireCrewPose';
import { P, TICK, createRagdoll, particlesFromSkeleton } from './ragdoll/body';
import { hitBody, horizontalAwayFromOfficer, limpLimbs, shotPush, styleOf } from './ragdoll/control';
import type { RagdollKind, WeaponKind } from './ragdoll/control';
import { applyImpulse, pushBody, twitch } from './ragdoll/forces';
import { ragdollSkeleton } from './ragdoll/skeleton';
import { stepRagdoll } from './ragdoll/solver';
import { POSES, forwardKinematics, type Skeleton } from './skeleton';
import { OFF_CAR_S, limpAmong, onCar } from './limpCars';
import { tasedPose } from './tased';
import type { LimpBody, World } from './types';
import type { Ragdoll } from './ragdoll/body';

/**
 * One way of being hit and falling for everyone who is not a suspect: bystanders, rioters, passers-by,
 * medics and firefighters (Eric, Dec 23: "why don't some systems translate across characters"). It is the
 * suspect's own limp body and the same knock-back (`hitBody`), kept by the id a round finds a person by.
 * A new kind of person needs one more case in `personAt`, and nothing else here.
 *
 * Whoever fells somebody marks them down as before and calls `dropPerson`. The taser is separate: it locks
 * people (see `tased.ts`) and never comes through here.
 */
export type Fallen = {
  rd: Ragdoll;
  /** World time they start getting up again (missing: they stay down). */
  upAt?: number;
};
/** Where somebody was at the end of the last tick, and how fast they were going (m/s). */
export type Going = { x: number; z: number; vx: number; vz: number };
/** What hit them and which way it was going. */
export type Blow = {
  part: number;
  dir: Vec3;
  weapon?: WeaponKind;
  /** A car: not knocked back but thrown (see `Drop`), and whether it killed them. */
  thrown?: { vel: Vec3; at?: number };
  dead?: boolean;
};

export type Drop = {
  zone?: Zone;
  /** A round, a beanbag: knocked back the way a suspect is. */
  blow?: Blow;
  /** Thrown: the whole body goes at `vel` (m/s, up as well), and the part hit first (`P`) goes ahead of it. */
  thrown?: { vel: Vec3; at?: number };
  dead?: boolean;
  /** They get to their feet again: after this many seconds, or `WINDED_S`. */
  up?: boolean | number;
};

/** Seconds on the ground before somebody who is only winded starts to get up. */
export const WINDED_S = 5;
/** Pushing up onto hands and knees takes this long, and never longer than `RISE_MOST`. */
const RISE_S = 1.3;
const RISE_MOST = 3;
/** Faster than this (m/s) was somebody being put somewhere, not running. */
const FASTEST = 7;

/** The K9 handler's id, for a round and for the body. */
export const HANDLER = 'k9:handler';

type Person = {
  pos: Vec3;
  yaw: number;
  tased?: { at: number; back: boolean; from?: number[] };
};
type Found = {
  who: Person;
  /** Lying there, as far as the rest of the game is concerned. */
  down: boolean;
  pose: () => readonly number[];
};

const numbered = (id: string, kind: string): number =>
  id.startsWith(kind) ? Number(id.slice(kind.length)) : -1;

function personAt(world: World, id: string): Found | undefined {
  const wi = numbered(id, 'walker:');
  if (wi >= 0) {
    const w = world.walkers[wi];
    const lying = () => (w?.tased ? tasedPose(POSES.idle, world.t - w.tased.at, w.tased.back) : POSES.idle);
    return w && { who: w, down: !!w.down, pose: lying };
  }
  const mi = numbered(id, 'medic:');
  if (mi >= 0) {
    const m = world.ems?.medics[mi];
    return m && !m.gone ? { who: m, down: !!m.down, pose: () => m.pose } : undefined;
  }
  const fi = numbered(id, 'fire:');
  if (fi >= 0) {
    const m = world.fireCrew?.men[fi];
    return m && !m.gone
      ? {
          who: m,
          down: m.act === 'down' || m.act === 'fallen',
          pose: () => crewPose(m.act, world.t - m.since, fi),
        }
      : undefined;
  }
  const oi = numbered(id, 'officer:');
  if (oi >= 0) {
    const o = world.officers[oi];
    // An officer's yaw points the other way from everybody else's.
    return (
      o && { who: { pos: o.pos, yaw: o.yaw + Math.PI }, down: !!o.down || !o.alive, pose: () => POSES.idle }
    );
  }
  if (id === HANDLER) {
    const k = world.k9;
    return k && k.phase !== 'waiting' && k.phase !== 'gone'
      ? { who: k.handler, down: !!k.handler.down, pose: () => POSES.idle }
      : undefined;
  }
  const c = world.civilians.find((x) => x.id === id);
  return c && c.state !== 'gone' ? { who: c, down: c.state === 'down', pose: () => c.pose } : undefined;
}

/** Somebody's limp body, if they are one now. */
export const bodyOf = (world: World, id: string): Skeleton | undefined => {
  const b = world.bodies?.[id];
  return b && ragdollSkeleton(b.rd);
};

/**
 * Somebody goes limp from how they are standing (or running), or the body on the ground is hit again.
 * Call it before the pose they are in is taken away. `up` lets them get to their feet again later.
 */
export function dropPerson(
  world: World,
  id: string,
  kind: Exclude<RagdollKind, 'tase'>,
  opts: Drop = {},
): void {
  const p = personAt(world, id);
  if (!p) return;
  const { who } = p;
  let b = world.bodies?.[id];
  if (!b) {
    const pose = p.pose();
    const at = (dt: number) => {
      const g = world.going?.[id];
      const x = who.pos.x - (g && !p.down ? g.vx * dt : 0);
      const z = who.pos.z - (g && !p.down ? g.vz * dt : 0);
      return forwardKinematics(pose, { x, y: heightAt(world.level, x, z), z }, who.yaw);
    };
    b = { rd: createRagdoll(at(0), at(TICK), styleOf(world)) };
    (world.bodies ??= {})[id] = b;
    // The current has nothing to hold up any more.
    delete who.tased;
  }
  const { rd } = b;
  rd.drive = null;
  const { zone = 'torso', blow } = opts;
  if (blow && !blow.thrown && blow.part >= 3)
    limpLimbs(rd, (k) => blow.part === 3 + k * 2 || blow.part === 4 + k * 2);
  const thrown = opts.thrown ?? blow?.thrown;
  const push = blow && !thrown && shotPush(world, zone, blow.part, blow.dir, !opts.dead, blow.weapon);
  hitBody(world, rd, kind, horizontalAwayFromOfficer(world, who.pos), push || undefined);
  if (thrown) {
    const { vel, at } = thrown;
    const speed = Math.hypot(vel.x, vel.y, vel.z);
    pushBody(rd, vel, speed);
    if (at !== undefined) applyImpulse(rd, at, vel, speed * 0.6);
  }
  if (opts.up) b.upAt = world.t + (opts.up === true ? WINDED_S : opts.up);
  else delete b.upAt;
}

/** How each thing that is not a taser puts somebody down. */
export const FALLS = { pistol: 'shot', beanbag: 'beanbag', spray: 'beanbag', car: 'fall' } as const;

/**
 * Somebody already on the ground is hit again: the body jolts. A round, or one hit too many (`dead`), means
 * they stay there; for somebody who was only winded that is news, so it is logged as a hit of its own.
 */
export function hitAgain(
  world: World,
  id: string,
  zone: Zone,
  weapon: keyof typeof FALLS | 'taser',
  { blow, by, dead }: { blow?: Blow; by: 'officer' | 'driver'; dead: boolean },
): void {
  // Strapped to the gurney: there is nowhere to fall.
  if (weapon === 'taser' || weapon === 'spray' || (world.ems?.held && world.ems.patient === id)) return;
  const winded = world.bodies?.[id]?.upAt !== undefined;
  const up = winded && weapon !== 'pistol' && !dead;
  dropPerson(world, id, FALLS[weapon], { zone, blow, dead, up });
  if (winded && !up) world.events.push({ t: world.t, type: 'civilianHit', id, zone, dead, by, weapon });
}

/** The body is no longer theirs to lie in: lifted onto the gurney, or cleared away. */
export function clearPerson(world: World, id: string): void {
  if (world.bodies) delete world.bodies[id];
}

/** Dragged along the ground by somebody. */
export function moveBody(world: World, id: string, dx: number, dz: number): void {
  const rd = world.bodies?.[id]?.rd;
  if (!rd) return;
  for (const a of [rd.pos, rd.prev, rd.lastTick])
    for (let o = 0; o < a.length; o += 3) {
      a[o] = a[o]! + dx;
      a[o + 2] = a[o + 2]! + dz;
    }
  resting.delete(rd);
}

/** Which way the head lies from the hips. */
const headWay = (rd: Ragdoll): number =>
  Math.atan2(
    rd.pos[P.head * 3]! - rd.pos[P.pelvis * 3]!,
    rd.pos[P.head * 3 + 2]! - rd.pos[P.pelvis * 3 + 2]!,
  );

/** Pushing up onto hands and knees, in heaves, like the suspect does. True once they are there. */
function rise(world: World, rd: Ragdoll, s: number): boolean {
  const x = rd.pos[P.pelvis * 3]!;
  const z = rd.pos[P.pelvis * 3 + 2]!;
  const target = particlesFromSkeleton(
    forwardKinematics(POSES.crawl, { x, y: heightAt(world.level, x, z), z }, headWay(rd)),
  );
  rd.limp.fill(0);
  rd.drive = { target, strength: Math.min(1, 0.4 + s / RISE_S) };
  rd.sleeping = false;
  if (world.rngFx.next() < 0.1) twitch(rd, world.rngFx, rd.style.twitch * 0.3);
  let off = 0;
  for (let i = 0; i < target.length; i++) off = Math.max(off, Math.abs(rd.pos[i]! - target[i]!));
  return s > RISE_MOST || (s > RISE_S && off < 0.2);
}

/** Back up, starting on hands and knees. */
function standUp(world: World, id: string, rd: Ragdoll): void {
  clearPerson(world, id);
  const yaw = headWay(rd);
  const w = world.walkers[numbered(id, 'walker:')];
  if (w) {
    w.yaw = yaw;
    delete w.down;
    const { x, z } = world.officer.pos;
    w.react = { mode: 'duck', delay: 0, t: 1.2, then: 6, speed: 3, from: { x, z } };
    return;
  }
  const m = world.ems?.medics[numbered(id, 'medic:')];
  if (m) {
    // Back to work: they carry on with whatever they were doing.
    m.yaw = yaw;
    m.pose = POSES.crawl.slice();
    m.blend = POSES.crawl.slice();
    delete m.down;
    return;
  }
  if (id === HANDLER && world.k9) {
    world.k9.handler.yaw = yaw;
    delete world.k9.handler.down;
    return;
  }
  const c = world.civilians.find((q) => q.id === id);
  if (!c) return;
  c.yaw = yaw;
  c.pose = POSES.crawl.slice();
  c.blend = POSES.crawl.slice();
  civUp(world, c);
}

const everyone = (world: World): [string, Vec3][] => [
  ...world.civilians.map((c): [string, Vec3] => [c.id, c.pos]),
  ...world.walkers.map((w, i): [string, Vec3] => [`walker:${i}`, w.pos]),
  ...(world.k9 ? [[HANDLER, world.k9.handler.pos] as [string, Vec3]] : []),
  ...(world.ems?.medics ?? []).map((m, i): [string, Vec3] => [`medic:${i}`, m.pos]),
  ...(world.fireCrew?.men ?? []).map((m, i): [string, Vec3] => [`fire:${i}`, m.pos]),
  ...world.officers.map((o, i): [string, Vec3] => [`officer:${i}`, o.pos]),
];

/** One tick for every body on the ground, after everyone has moved. */
export function stepBodies(world: World): void {
  const going: Record<string, Going> = {};
  for (const [id, { x, z }] of everyone(world)) {
    const was = world.going?.[id];
    const vx = was ? (x - was.x) / TICK : 0;
    const vz = was ? (z - was.z) / TICK : 0;
    const real = Math.hypot(vx, vz) < FASTEST;
    going[id] = { x, z, vx: real ? vx : 0, vz: real ? vz : 0 };
  }
  world.going = going;
  if (!world.bodies) return;
  const hill = world.level.terrain ? (x: number, z: number) => heightAt(world.level, x, z) : undefined;
  for (const [id, b] of Object.entries(world.bodies)) {
    const p = personAt(world, id);
    // Gone, driven away, or the slot is somebody new.
    if (!p?.down) {
      clearPerson(world, id);
      continue;
    }
    const { rd } = b;
    // Nobody gets to their feet on a car: they have to come off it first.
    if (b.upAt !== undefined && onCar(rd)) b.upAt = Math.max(b.upAt, world.t + OFF_CAR_S);
    if (b.upAt !== undefined && world.t >= b.upAt && rise(world, rd, world.t - b.upAt)) {
      standUp(world, id, rd);
      continue;
    }
    if (rd.sleeping) continue;
    const { colliders, cars } = limpAmong(world, rd);
    stepRagdoll(rd, TICK, world.t, colliders, world.level.bounds, world.rngFx, hill, cars);
    const x = rd.pos[P.pelvis * 3]!;
    const z = rd.pos[P.pelvis * 3 + 2]!;
    p.who.pos.x = x;
    p.who.pos.z = z;
    // Lying down, a person's head is behind them: what the ambulance crew goes by.
    p.who.yaw = headWay(rd) + Math.PI;
  }
}

/** A body at rest is the same in every frame, so the recording keeps one copy of it. */
const resting = new WeakMap<Ragdoll, LimpBody>();

/** For the picture. */
export function bodyFrame(world: World, id: string): { body?: LimpBody } {
  const rd = world.bodies?.[id]?.rd;
  if (!rd) return {};
  let body = resting.get(rd);
  if (!body || !rd.sleeping) {
    body = Array.from(rd.pos, (v) => Math.round(v * 1e4) / 1e4);
    if (rd.sleeping) resting.set(rd, body);
    else resting.delete(rd);
  }
  return { body };
}
