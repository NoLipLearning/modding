import type { Vec3 } from '@ci/shared';
import { dropPerson } from './bodies';
import { hitCivilian } from './combat';
import { driverSay, dropGun, setState } from './driver/actions';
import { SHOT_YELPS, painOf, yelp } from './driver/yelps';
import { officerFistsOf } from './fists';
import { officerFalls } from './officerDown';
import { collide } from './player';
import { P, SUBSTEPS, TICK, type Ragdoll } from './ragdoll/body';
import { startRagdoll } from './ragdoll/control';
import { applyImpulse, cartwheel, pushBody } from './ragdoll/forces';
import { walkerId } from './raycast';
import { geometryNow } from './stopCar';
import { asSuspect } from './suspects';
import { DT, type Driver, type Vehicle, type World } from './types';
import { CAR_HALF } from './vehicle';

/**
 * Cars and people (Eric, Dec 23: "ragdoll from a car hit, stumble from a car tap"). The same for everybody:
 * suspects, bystanders, passers-by, medics, firefighters, officers and the K9 handler.
 *
 *  - barely moving (under `tap`): people are solid, the car stops against them;
 *  - a tap: they stumble out of the way, arms going, and stay on their feet;
 *  - a hit: they go limp and fly, over the hood if it was fast enough, and get up again if they lived;
 *  - whoever is limp is rolled, carried or shoved by any car that meets them (`rollBodies`).
 */
export const CAR_HIT = {
  /** Metres a second: below `tap` nothing happens, from `hit` they fly (about 9 mph). */
  tap: 0.3,
  hit: 4,
  /** Clipped by the side of a car going past instead of its nose. */
  sideHit: 10,
  /** This fast kills. */
  kill: 16,
  /** Half a person's width. */
  person: 0.3,
  /** How long a stumble lasts. */
  reel: 0.9,
  /** Seconds on the ground before getting up. */
  out: 3.2,
  /** A car never takes an officer below this. */
  officerFloor: 12,
} as const;

/** Somebody knocked off balance: carried along at (vx, vz) and dying down until `until`. */
export type Reel = { at: number; until: number; vx: number; vz: number };

type Kind = 'suspect' | 'civ' | 'walker' | 'medic' | 'fire' | 'officer' | 'handler';
type OnFoot = { id: string; kind: Kind; i: number; pos: Vec3 };

const onFeet = (d: Driver): boolean =>
  !d.ragdoll && !['in_car', 'exiting', 'prone', 'down'].includes(d.state);

/** Everybody standing out in the open, by the id a round finds them by (`suspect:0` and `officer:0` too). */
export function onFoot(world: World): OnFoot[] {
  const out: OnFoot[] = [];
  const add = (kind: Kind, i: number, id: string, pos: Vec3) => pos.y < 0.9 && out.push({ kind, i, id, pos });
  if (!world.opts.patrol)
    [world.driver, ...world.extras].forEach((d, i) => onFeet(d) && add('suspect', i, `suspect:${i}`, d.pos));
  world.civilians.forEach((c, i) => c.state !== 'gone' && c.state !== 'down' && add('civ', i, c.id, c.pos));
  world.walkers.forEach((w, i) => !w.down && add('walker', i, walkerId(i), w.pos));
  world.ems?.medics.forEach((m, i) => !m.gone && !m.down && add('medic', i, `medic:${i}`, m.pos));
  world.fireCrew?.men.forEach(
    (m, i) =>
      !m.gone && !['down', 'fallen', 'tased'].includes(m.act) && add('fire', i, `fire:${i}`, m.pos),
  );
  world.officers.forEach(
    (o, i) => o.alive && !o.seated && !o.away && add('officer', i, `officer:${i}`, o.pos),
  );
  if (world.k9 && world.k9.phase !== 'gone' && world.k9.phase !== 'waiting')
    add('handler', 0, 'handler', world.k9.handler.pos);
  return out;
}

/** Whose own crew walks round it: they are never in its way. */
const crewOf = (car: Vehicle, kind: Kind): boolean =>
  (!!car.ambulance && kind === 'medic') || (!!car.engine && kind === 'fire');

/**
 * What a car that has just moved does to whoever is in its way. Returns true when it must not go there:
 * it was only creeping, or they have a wall behind them.
 */
export function strikePeople(world: World, car: Vehicle): boolean {
  const v = Math.abs(car.speed);
  if (v < 1e-3) return false;
  const way = Math.sign(car.speed);
  const s = Math.sin(car.yaw);
  const c = Math.cos(car.yaw);
  const half = car.half ?? CAR_HALF;
  const player = (car.seats[0] ?? -1) >= 0 && !car.by;
  const r = CAR_HIT.person;
  let stop = false;
  for (const p of onFoot(world)) {
    if (crewOf(car, p.kind)) continue;
    const dx = p.pos.x - car.pos.x;
    const dz = p.pos.z - car.pos.z;
    const lx = dx * c - dz * s;
    const lz = (dx * s + dz * c) * way;
    // How far in past the nose, and past the nearer side.
    const nose = half.z + r - lz;
    const flank = half.x + r - Math.abs(lx);
    if (nose <= 0 || flank <= 0 || lz < -half.z) continue;
    const front = nose <= v * DT + 0.45;
    const side = lx < 0 ? -1 : 1;
    // Beside it already and it is hardly moving: they walked up to it.
    if (!front && v < 2) continue;
    if (v < CAR_HIT.tap || car.by) {
      if (front) stop = true;
      continue;
    }
    const dir = front ? { x: s * way, z: c * way } : { x: c * side, z: -s * side };
    // Out of the metal first, so nobody is ever inside a car.
    const out = (front ? nose : flank) + 0.02;
    const was = { x: p.pos.x, z: p.pos.z };
    p.pos.x += dir.x * out;
    p.pos.z += dir.z * out;
    collide(p.pos, r, geometryNow(world).solids, world.level.bounds);
    const got = (p.pos.x - was.x) * dir.x + (p.pos.z - was.z) * dir.z;
    if (v >= (front ? CAR_HIT.hit : CAR_HIT.sideHit)) {
      throwPerson(world, car, p, front, side, v, dir);
      if (player) car.speed *= 0.88;
      else if (car.rail === undefined) car.speed *= 0.3;
      continue;
    }
    // A wall behind them: the car can't push them through it.
    if (front && got < out - 0.05) stop = true;
    const fresh = !((world.reels?.[p.id]?.until ?? -1) > world.t);
    reel(world, p.id, dir, front ? v + 0.8 : 2);
    if (!fresh) continue;
    if (front && car.rail === undefined) car.speed *= player ? 0.6 : 0;
    startle(world, p);
    note(world, car, p, 'tap', v, dir, false);
  }
  return stop;
}

function note(
  world: World,
  car: Vehicle,
  p: OnFoot,
  kind: 'tap' | 'hit',
  speed: number,
  dir: { x: number; z: number },
  dead: boolean,
): void {
  const round = (n: number) => Math.round(n * 100) / 100;
  world.events.push({
    t: world.t,
    type: 'carHit',
    who: p.id,
    car: car.id,
    kind,
    speed: round(speed),
    at: { x: round(p.pos.x), y: round(p.pos.y), z: round(p.pos.z) },
    dir: { x: round(dir.x), z: round(dir.z) },
    ...(dead ? { dead } : {}),
    ...(p.kind === 'officer' && p.i > 0 ? { oi: p.i } : {}),
    ...(p.kind === 'suspect' && p.i > 0 ? { si: p.i } : {}),
  });
}

/** Knocks somebody off balance. For a car's tap, and for anything else that shoves people. */
export function reel(world: World, id: string, dir: { x: number; z: number }, speed: number): void {
  const old = world.reels?.[id];
  const at = old && old.until > world.t ? old.at : world.t;
  (world.reels ??= {})[id] = {
    at,
    until: world.t + CAR_HIT.reel,
    vx: dir.x * speed,
    vz: dir.z * speed,
  };
}

/** Reeling now: whatever they were up to waits. */
export const reeling = (world: World, id: string): boolean => (world.reels?.[id]?.until ?? -1) > world.t;

/** What a tap does to whatever they were in the middle of. */
function startle(world: World, p: OnFoot): void {
  if (p.kind === 'civ') world.civilians[p.i]!.stagger = CAR_HIT.reel;
  else if (p.kind === 'suspect')
    asSuspect(world, p.i, () => {
      const d = world.driver;
      d.flinch = Math.max(d.flinch, 0.5);
      d.fireCd = Math.max(d.fireCd, CAR_HIT.reel);
    });
  else if (p.kind === 'officer') {
    officerFistsOf(world.officers[p.i]!).reel = CAR_HIT.reel;
    world.events.push({ t: world.t, type: 'officerStagger', ...(p.i > 0 ? { oi: p.i } : {}) });
  }
}

/** Everyone who is stumbling is carried along, slower and slower. Walls and cars still stop them. */
function stepReels(world: World): void {
  if (!world.reels) return;
  const up = new Map(onFoot(world).map((p) => [p.id, p]));
  for (const [id, r] of Object.entries(world.reels)) {
    const p = up.get(id);
    if (!p || world.t >= r.until) {
      delete world.reels[id];
      continue;
    }
    p.pos.x += r.vx * DT;
    p.pos.z += r.vz * DT;
    collide(p.pos, CAR_HIT.person, geometryNow(world).solids, world.level.bounds);
    const k = Math.exp(-3.2 * DT);
    r.vx *= k;
    r.vz *= k;
  }
  if (!Object.keys(world.reels).length) delete world.reels;
}

/** A real hit: the legs go out from under them and the rest follows, higher the faster it was. */
function throwPerson(
  world: World,
  car: Vehicle,
  p: OnFoot,
  front: boolean,
  side: number,
  v: number,
  dir: { x: number; z: number },
): void {
  const hard = front ? v : v * 0.5;
  const go = Math.min(11, hard * 0.85);
  const vel = { x: dir.x * go, y: Math.min(4.6, 0.7 + hard * 0.27), z: dir.z * go };
  // The leg nearer the middle of the car is the one it takes.
  const at = side > 0 ? P.kneeR : P.kneeL;
  const dmg = Math.min(200, (hard / CAR_HIT.kill) ** 2 * 100);
  if (world.reels) delete world.reels[p.id];
  const by = (car.seats[0] ?? -1) >= 0 ? 'officer' : 'driver';
  let dead = false;
  switch (p.kind) {
    case 'suspect':
      dead = throwSuspect(world, p.i, vel, at, dmg);
      break;
    case 'officer':
      throwOfficer(world, p.i, vel, at, dmg, car);
      break;
    case 'handler':
      dropPerson(world, 'handler', 'fall', { thrown: { vel, at }, up: CAR_HIT.out });
      // Nobody to go limp yet: he is knocked off balance as hard as it goes.
      if (!world.bodies?.handler) reel(world, 'handler', dir, 6);
      break;
    default:
      dead = p.kind === 'civ' ? world.civilians[p.i]!.hp - dmg <= 0 : dmg >= 100;
      hitCivilian(world, p.id, 'leg', dmg, by, 'car', { part: 7, dir: vel, thrown: { vel, at }, dead });
      if (p.kind === 'civ' && !dead) world.civilians[p.i]!.sore = side > 0 ? 'R' : 'L';
  }
  // Head over heels, arms anywhere: no two of them go the same way.
  const rd = p.kind === 'suspect' ? (p.i ? world.extras[p.i - 1]! : world.driver).ragdoll : world.bodies?.[p.id]?.rd;
  if (rd) {
    const rng = world.rngFx;
    cartwheel(rd, dir.x, dir.z, Math.min(9, 2.5 + hard * 0.5) * rng.range(0.8, 1.15), side * rng.range(-1, 4));
    for (const hand of [P.handL, P.handR, P.footL, P.footR])
      applyImpulse(rd, hand, { x: rng.range(-1, 1), y: rng.range(0, 1), z: rng.range(-1, 1) }, rng.range(1, 3.5));
  }
  note(world, car, p, 'hit', v, dir, dead);
}

/** The whole body goes at `vel`, and the leg that was hit goes ahead of it. */
function fling(rd: Ragdoll, vel: Vec3, at: number): void {
  const speed = Math.hypot(vel.x, vel.y, vel.z);
  pushBody(rd, vel, speed);
  applyImpulse(rd, at, vel, speed * 0.6);
}

/** Returns true when it killed him. */
function throwSuspect(world: World, i: number, vel: Vec3, at: number, dmg: number): boolean {
  return asSuspect(world, i, () => {
    const d = world.driver;
    d.hp -= dmg;
    d.flinch = 0.3;
    d.phoneOut = false;
    if (dmg > 12) d.sore ??= at === P.kneeR ? 'R' : 'L';
    if (d.hp < 50) d.wounded = true;
    dropGun(world);
    const ragdoll = startRagdoll(world, 'fall');
    if (d.ragdoll) fling(d.ragdoll, vel, at);
    const pos = { x: d.pos.x, y: d.pos.y + 0.9, z: d.pos.z };
    if (d.hp <= 0) {
      d.deadLogged = true;
      setState(world, 'down');
      world.events.push({ t: world.t, type: 'down', pos, dead: true, ragdoll, bleed: d.bleed });
      return true;
    }
    driverSay(world, yelp(world, painOf(world, 'shot', SHOT_YELPS.leg), d.legHits), true);
    if (d.state !== 'cuffed') {
      setState(world, 'prone');
      d.floored = world.t + CAR_HIT.out;
    }
    world.events.push({ t: world.t, type: 'fall', pos, ragdoll });
    return false;
  });
}

function throwOfficer(world: World, i: number, vel: Vec3, at: number, dmg: number, car: Vehicle): void {
  const o = world.officers[i]!;
  o.hp = Math.max(Math.min(o.hp, CAR_HIT.officerFloor), o.hp - dmg * 0.6);
  const tag = i > 0 ? { oi: i } : {};
  const ff = car.seats[0] ?? -1;
  world.events.push({
    t: world.t,
    type: 'officerHit',
    hp: o.hp,
    by: 'car',
    at: { x: Math.round(car.pos.x * 100) / 100, z: Math.round(car.pos.z * 100) / 100 },
    ...(ff >= 0 && ff !== i ? { ff } : {}),
    ...tag,
  });
  dropPerson(world, `officer:${i}`, 'fall', { thrown: { vel, at } });
  officerFalls(world, o, CAR_HIT.out);
}

/** A suspect who still has somewhere to be fights his way back up, limping. */
function getUps(world: World): void {
  [world.driver, ...world.extras].forEach((d, i) => {
    if (d.floored === undefined || world.t < d.floored) return;
    delete d.floored;
    if (d.state !== 'prone' || d.intent === 'comply' || d.hp <= 25) return;
    asSuspect(world, i, () => {
      setState(world, 'struggling');
      world.driver.rise = 0;
    });
  });
}

/** How high a car is at `lz` metres ahead of its middle: hood, cabin, trunk. */
function topOf(car: Vehicle, lz: number): number {
  // The metal, and half a body's thickness on top of it.
  if (car.engine) return 2.8;
  if (car.ambulance) return lz > 1.3 ? 1.1 : 2.3;
  return lz > 0.95 ? 1 : lz < -1.65 ? 1.06 : 1.62;
}
/** Below this a part goes under the car instead of being pushed by it. */
const CLEARANCE = 0.24;
const H = TICK / SUBSTEPS;

/** Cars are solid to limp bodies: they roll over the hood, slide off it, or are shoved along. */
function rollBody(world: World, rd: Ragdoll): void {
  const { pos, prev } = rd;
  for (const car of world.cars) {
    const half = car.half ?? CAR_HALF;
    const px = pos[P.pelvis * 3]! - car.pos.x;
    const pz = pos[P.pelvis * 3 + 2]! - car.pos.z;
    const moving = Math.abs(car.speed) > 0.2;
    if (Math.hypot(px, pz) > half.z + 2 || (rd.sleeping && !moving)) continue;
    const s = Math.sin(car.yaw);
    const c = Math.cos(car.yaw);
    const cvx = s * car.speed;
    const cvz = c * car.speed;
    const way = Math.sign(car.speed) || 1;
    let under = false;
    for (let o = 0; o < pos.length; o += 3) {
      const dx = pos[o]! - car.pos.x;
      const dz = pos[o + 2]! - car.pos.z;
      const lx = dx * c - dz * s;
      const lz = dx * s + dz * c;
      if (Math.abs(lx) > half.x || Math.abs(lz) > half.z) continue;
      const y = pos[o + 1]! - car.pos.y;
      const top = topOf(car, lz);
      if (y > top) continue;
      if (y < CLEARANCE) {
        under = true;
        continue;
      }
      rd.sleeping = false;
      rd.calmTime = 0;
      const vx = (pos[o]! - prev[o]!) / H;
      const vy = (pos[o + 1]! - prev[o + 1]!) / H;
      const vz = (pos[o + 2]! - prev[o + 2]!) / H;
      const up = top - y;
      const nose = half.z - lz * way;
      const flank = half.x - Math.abs(lx);
      let [nx, ny, nz] = [vx, vy, vz];
      // Whatever is over the bumper rides up onto it.
      if (up <= flank && (up <= nose + 0.35 || !moving)) {
        pos[o + 1] = pos[o + 1]! + Math.min(up, 0.3);
        ny = Math.max(vy, moving ? Math.min(2.2, Math.abs(car.speed) * 0.2) : 0);
        // The paint drags them along a little.
        nx = vx + (cvx - vx) * 0.12;
        nz = vz + (cvz - vz) * 0.12;
      } else if (nose <= flank) {
        const out = Math.min(nose, 0.5) * way;
        pos[o] = pos[o]! + s * out;
        pos[o + 2] = pos[o + 2]! + c * out;
        nx = cvx * 1.05;
        nz = cvz * 1.05;
      } else {
        const out = Math.min(flank, 0.3) * (lx < 0 ? -1 : 1);
        pos[o] = pos[o]! + c * out;
        pos[o + 2] = pos[o + 2]! - s * out;
        const into = (vx * c - vz * s) * Math.sign(out);
        if (into < 0) {
          nx -= c * into * Math.sign(out);
          nz += s * into * Math.sign(out);
        }
      }
      prev[o] = pos[o]! - nx * H;
      prev[o + 1] = pos[o + 1]! - ny * H;
      prev[o + 2] = pos[o + 2]! - nz * H;
    }
    // Run over where they lie: every wheel gives them a thump.
    if (under && Math.abs(car.speed) > 1.5 && world.rngFx.next() < 0.3) {
      const i = world.rngFx.pick([P.head, P.pelvis, P.kneeL, P.kneeR, P.handL, P.handR]);
      applyImpulse(rd, i, { x: cvx * 0.1, y: 1, z: cvz * 0.1 }, Math.min(3, 1 + Math.abs(car.speed) * 0.2));
    }
  }
}

/** One tick, once every car has moved. `updateCars` has already dealt with the cars that are driven. */
export function updateCarHits(world: World): void {
  for (const car of world.cars) if (car.rail !== undefined) strikePeople(world, car);
  stepReels(world);
  getUps(world);
  for (const b of Object.values(world.bodies ?? {})) rollBody(world, b.rd);
  for (const d of [world.driver, ...world.extras]) if (d.ragdoll) rollBody(world, d.ragdoll);
}

/** For the picture: how long each has been reeling, and how much of it is left (1 to 0). */
export function reelFrame(world: World): { reels?: Record<string, [since: number, left: number]> } {
  if (!world.reels) return {};
  const cm = (n: number) => Math.round(n * 1000) / 1000;
  return {
    reels: Object.fromEntries(
      Object.entries(world.reels).map(([id, r]) => [
        id,
        [cm(world.t - r.at), cm(Math.max(0, (r.until - world.t) / CAR_HIT.reel))],
      ]),
    ),
  };
}
