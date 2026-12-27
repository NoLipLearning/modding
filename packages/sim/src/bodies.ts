import { heightAt, hilly, type Vec3, type Zone } from '@ci/shared';
import { civUp } from './civilians/ai';
import { HANDLER } from './others';
import { crewPose } from './fireCrewPose';
import { P, TICK, createRagdoll, particlesFromSkeleton } from './ragdoll/body';
import { hitBody, horizontalAwayFromOfficer, limpLimbs, shotPush, styleOf } from './ragdoll/control';
import type { RagdollKind, WeaponKind } from './ragdoll/control';
import { applyImpulse, pushBody, twitch } from './ragdoll/forces';
import { braceStep, startBrace } from './ragdoll/brace';
import { startRising, stepRising } from './rising';
import { woozy } from './woozy';
import { shock, shockStep } from './ragdoll/tase';
import { postBody } from './residents';
import { ragdollSkeleton } from './ragdoll/skeleton';
import { stepRagdoll } from './ragdoll/solver';
import { POSES, forwardKinematics, type Skeleton } from './skeleton';
import { OFF_CAR_S, dropOff, limpAmong, limpBeside, onCar } from './limpCars';
import { collide } from './player';
import { ANYWHERE } from './personalSpace';
import { geometryNow } from './stopCar';
import { TASED } from './tased';
import type { LimpBody, World } from './types';
import type { Ragdoll } from './ragdoll/body';

/**
 * One way of being hit and falling for everyone who is not a suspect: bystanders, rioters, passers-by,
 * medics and firefighters (Eric, Dec 23: "why don't some systems translate across characters"). It is the
 * suspect's own limp body and the same knock-back (`hitBody`), kept by the id a round finds a person by.
 * The taser is one of the ways (`tase`, see `ragdoll/tase.ts`), and the only one that partners go down by.
 * A new kind of person needs one more case in `personAt`, and nothing else here.
 *
 * Whoever fells somebody calls `dropPerson` and marks them down as before.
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
/** Slack on the ground after a taser before they start to. */
const SLACK_S = 0.8;
/** Pushing up onto hands and knees takes this long, and never longer than `RISE_MOST`. */
const RISE_S = 1.3;
const RISE_MOST = 3;
/** Faster than this (m/s) was somebody being put somewhere, not running. */
const FASTEST = 7;

/** The K9 handler's id, for a round and for the body. */
export { HANDLER };

type Person = {
  pos: Vec3;
  yaw: number;
  /** Standing on something: this far off the ground (m). */
  up?: number;
  pose?: number[] | string;
};
type Found = {
  who: Person;
  /** Lying there, as far as the rest of the game is concerned. */
  down: boolean;
  pose: () => readonly number[];
  /** An officer: `yaw` is where the player looks, the other way round from everybody else's. */
  officer?: true;
};

const numbered = (id: string, kind: string): number =>
  id.startsWith(kind) ? Number(id.slice(kind.length)) : -1;

function personAt(world: World, id: string): Found | undefined {
  const wi = numbered(id, 'walker:');
  if (wi >= 0) {
    const w = world.walkers[wi];
    return w && { who: w, down: !!w.down, pose: () => (w.post ? postBody(world.level, w) : POSES.idle) };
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
          down: m.act === 'down' || m.act === 'fallen' || m.act === 'tased',
          pose: () => crewPose(m.act, world.t - m.since, fi),
        }
      : undefined;
  }
  if (id === HANDLER) {
    const k = world.k9;
    return k && k.phase !== 'waiting' && k.phase !== 'gone'
      ? { who: k.handler, down: !!k.handler.down, pose: () => POSES.idle }
      : undefined;
  }
  const oi = numbered(id, 'officer:');
  if (oi >= 0) {
    const o = world.officers[oi];
    return o && { who: o, down: !!o.down || !o.alive, pose: () => POSES.idle, officer: true };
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
export function dropPerson(world: World, id: string, kind: RagdollKind, opts: Drop = {}): void {
  const p = personAt(world, id);
  if (!p) return;
  const { who } = p;
  const yaw = p.officer ? who.yaw + Math.PI : who.yaw;
  const g = p.down ? undefined : world.going?.[id];
  const lying = !!world.bodies?.[id] || Math.abs(p.pose()[1] ?? 0) > 0.6;
  let b = world.bodies?.[id];
  if (!b) {
    const pose = p.pose();
    const at = (dt: number) => {
      const x = who.pos.x - (g?.vx ?? 0) * dt;
      const z = who.pos.z - (g?.vz ?? 0) * dt;
      return forwardKinematics(
        pose,
        { x, y: heightAt(world.level, x, z) + (p.officer ? 0 : (who.up ?? 0)), z },
        yaw,
      );
    };
    b = { rd: createRagdoll(at(0), at(TICK), styleOf(world)) };
    (world.bodies ??= {})[id] = b;
  }
  const { rd } = b;
  rd.drive = null;
  const winded = kind === 'tase' ? TASED.cycle + SLACK_S : WINDED_S;
  if (opts.up) b.upAt = world.t + (opts.up === true ? winded : opts.up);
  else delete b.upAt;
  if (kind === 'tase')
    return shock(world, rd, { id, yaw, pose: p.pose(), vx: g?.vx ?? 0, vz: g?.vz ?? 0, lying });
  if ((kind === 'fall' || kind === 'takedown') && !opts.dead && !opts.blow?.dead && !lying)
    startBrace(rd, world.t);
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
}

/** How each thing puts somebody down. */
export const FALLS = {
  pistol: 'shot',
  beanbag: 'beanbag',
  spray: 'beanbag',
  taser: 'tase',
  car: 'fall',
  fist: 'takedown',
} as const;
export type Weapon = keyof typeof FALLS;

/**
 * Somebody already on the ground is hit again: the body jolts. A round, or one hit too many (`dead`), means
 * they stay there; for somebody who was only winded that is news, so it is logged as a hit of its own.
 */
export function hitAgain(
  world: World,
  id: string,
  zone: Zone,
  weapon: Weapon,
  { blow, by, dead }: { blow?: Blow; by: 'officer' | 'driver'; dead: boolean },
): void {
  // Strapped to the gurney: there is nowhere to fall.
  if (weapon === 'spray' || (world.ems?.held && world.ems.patient === id)) return;
  const winded = world.bodies?.[id]?.upAt !== undefined;
  const up = winded && weapon !== 'pistol' && !dead;
  dropPerson(world, id, FALLS[weapon], { zone, blow, dead, up });
  // Finished off where they lay counts too: the review used to say a dead bystander had recovered.
  const killed =
    dead && !world.horde && !world.events.some((e) => e.type === 'civilianHit' && e.id === id && e.dead);
  if ((winded && !up) || killed)
    world.events.push({
      t: world.t,
      type: 'civilianHit',
      id,
      zone,
      dead,
      by,
      weapon,
      // The first hit on them is already counted, but only against whoever gave it.
      ...(!winded && world.events.some((e) => e.type === 'civilianHit' && e.id === id && e.by === by)
        ? { again: true as const }
        : {}),
    });
}

/** The body is no longer theirs to lie in: lifted onto the gurney, or cleared away. */
export function clearPerson(world: World, id: string): void {
  if (world.bodies) delete world.bodies[id];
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

/** Room (m) round somebody who is getting up: not inside the table they fell over, or halfway into a wall. */
const UP_ROOM = 0.3;

/** Back up, starting on hands and knees. */
function standUp(world: World, id: string, rd: Ragdoll): void {
  const who = personAt(world, id)?.who;
  if (who) collide(who.pos, UP_ROOM, geometryNow(world).solids, ANYWHERE);
  clearPerson(world, id);
  // Only somebody unhurt has the time for another go, and the medics have somebody to see to.
  const sways = woozy(world, id, rd.brace !== undefined && !world.bleeds?.[id] && !id.startsWith('medic:'));
  const yaw = headWay(rd);
  if (who) startRising(world, id, { pos: who.pos, yaw });
  const w = world.walkers[numbered(id, 'walker:')];
  if (w) {
    w.yaw = yaw;
    delete w.down;
    const { x, z } = world.officer.pos;
    // Swaying they are on their feet, not down behind their hands: they run once they can.
    w.react = {
      mode: sways ? 'flee' : 'duck',
      delay: 0,
      t: sways ? 6 : 1.2,
      then: 6,
      speed: 3,
      from: { x, z },
    };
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
  ...world.officers.map((o, i): [string, Vec3] => [`officer:${i}`, o.pos]),
  ...world.walkers.map((w, i): [string, Vec3] => [`walker:${i}`, w.pos]),
  ...(world.k9 ? [[HANDLER, world.k9.handler.pos] as [string, Vec3]] : []),
  ...(world.ems?.medics ?? []).map((m, i): [string, Vec3] => [`medic:${i}`, m.pos]),
  ...(world.fireCrew?.men ?? []).map((m, i): [string, Vec3] => [`fire:${i}`, m.pos]),
];

/** A partner is pulled along by whoever drags them: the body goes where they were put. */
function dragAlong(rd: Ragdoll, to: Vec3): void {
  const dx = to.x - rd.pos[P.pelvis * 3]!;
  const dz = to.z - rd.pos[P.pelvis * 3 + 2]!;
  if (Math.hypot(dx, dz) < 1e-6) return;
  for (const at of [rd.pos, rd.prev, rd.lastTick])
    for (let o = 0; o < at.length; o += 3) {
      at[o]! += dx;
      at[o + 2]! += dz;
    }
  rd.sleeping = false;
}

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
  stepRising(world, (id) => personAt(world, id));
  if (!world.bodies) return;
  const hill = hilly(world.level) ? (x: number, z: number) => heightAt(world.level, x, z) : undefined;
  for (const [id, b] of Object.entries(world.bodies)) {
    const p = personAt(world, id);
    // Gone, driven away, or the slot is somebody new.
    if (!p?.down) {
      // A firefighter gets up in his own time (`fireCrew.ts`).
      if (p && b.upAt !== undefined && id.startsWith('fire:')) woozy(world, id, false);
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
    if (p.officer) dragAlong(rd, p.who.pos);
    if (rd.tased) shockStep(world, rd);
    braceStep(rd, world.t, heightAt(world.level, rd.pos[P.pelvis * 3]!, rd.pos[P.pelvis * 3 + 2]!));
    dropOff(world, rd);
    if (rd.sleeping) continue;
    const { colliders, cars } = limpAmong(world, rd);
    stepRagdoll(
      rd,
      TICK,
      world.t,
      colliders,
      world.level.bounds,
      world.rngFx,
      hill,
      cars,
      false,
      limpBeside(world, rd),
    );
    const x = rd.pos[P.pelvis * 3]!;
    const z = rd.pos[P.pelvis * 3 + 2]!;
    p.who.pos.x = x;
    p.who.pos.z = z;
    // Lying down, a person's head is behind them: what the ambulance crew goes by.
    if (!p.officer && !(rd.tased && !rd.tased.over)) p.who.yaw = headWay(rd) + Math.PI;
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
