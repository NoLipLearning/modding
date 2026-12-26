import { offStreet } from './streetStop';
import { heightAt, type Vec3 } from '@ci/shared';
import { HANDLER, dropPerson } from './bodies';
import { civUp } from './civilians/ai';
import { hitCivilian } from './combat';
import { driverSay, dropGun, setState } from './driver/actions';
import type { Legs } from './gait';
import { armHurt } from './driver/woundPose';
import { SHOT_YELPS, painOf, yelp } from './driver/yelps';
import { officerFistsOf } from './fists';
import { officerFalls } from './officerDown';
import { limping, shaky } from './officerWounds';
import { collide } from './player';
import { OFF_CAR_S, limpNearCars, onCar } from './limpCars';
import { noteTry } from './pursuitTries';
import { P, SUBSTEPS, TICK, type Ragdoll } from './ragdoll/body';
import { startRagdoll } from './ragdoll/control';
import { applyImpulse, cartwheel } from './ragdoll/forces';
import { walkerId } from './raycast';
import { geometryNow } from './stopCar';
import { asSuspect } from './suspects';
import { DT, type Driver, type Frame, type Vehicle, type World } from './types';
import { CAR_HALF, collideCars } from './vehicle';

/**
 * Cars and people (Eric, Dec 23: "ragdoll from a car hit, stumble from a car tap"). The same for everybody:
 * suspects, bystanders, passers-by, medics, firefighters, officers and the K9 handler.
 *
 *  - barely moving (under `tap`): people are solid, the car stops against them;
 *  - a tap: they stumble out of the way, arms going, and stay on their feet;
 *  - a hit: they go limp and fly, over the hood if it was fast enough, and get up again if they lived;
 *  - whoever is limp meets the car's own shape: over the hood, off the windshield, down the side (`limpCars.ts`).
 */
export const CAR_HIT = {
  /** Metres a second: below `tap` nothing happens, from `hit` they fly (about 9 mph). */
  tap: 0.3,
  hit: 4,
  /** Clipped by the side of a car going past instead of its nose. */
  sideHit: 10,
  /** From this fast, one in so many is thrown clear of the car instead of going over it. */
  launchFrom: 5.5,
  launch: 0.12,
  /** This fast kills. */
  kill: 16,
  /** Half a person's width. */
  person: 0.3,
  /** How long a stumble lasts. */
  reel: 0.9,
  /** How long they limp once they are up. */
  limp: 25,
  /** Seconds on the ground before getting up. */
  out: 3.2,
  /** A car never takes an officer below this. */
  officerFloor: 12,
} as const;

/** Somebody knocked off balance: carried along at (vx, vz) and dying down until `until`. */
export type Reel = {
  at: number;
  until: number;
  vx: number;
  vz: number;
  /** How long the whole stumble is (s). */
  secs: number;
  /** Swaying on their feet after a fall: nobody kneels or cowers till it is over (see `woozy.ts`). */
  sway?: true;
  /** Just up from the ground and about to go down once more (see `tumble.ts`). */
  again?: true;
  /** Pepper spray: blundering about with their hands over their eyes (see `handsOn.ts`). */
  blind?: { way: number; x: number; z: number; trips?: true };
};

const H = TICK / SUBSTEPS;

type Kind = 'suspect' | 'civ' | 'walker' | 'medic' | 'fire' | 'officer' | 'handler';
export type OnFoot = { id: string; kind: Kind; i: number; pos: Vec3 };

const onFeet = (d: Driver): boolean =>
  !d.ragdoll && !['in_car', 'exiting', 'prone', 'down'].includes(d.state);

/** Everybody standing out in the open, by the id a round finds them by (`suspect:0` and `officer:0` too). */
export function onFoot(world: World): OnFoot[] {
  const out: OnFoot[] = [];
  const add = (kind: Kind, i: number, id: string, pos: Vec3) =>
    pos.y - heightAt(world.level, pos.x, pos.z) < 0.9 && out.push({ kind, i, id, pos });
  if (!world.opts.patrol)
    [world.driver, ...world.extras].forEach((d, i) => onFeet(d) && add('suspect', i, `suspect:${i}`, d.pos));
  world.civilians.forEach((c, i) => c.state !== 'gone' && c.state !== 'down' && add('civ', i, c.id, c.pos));
  world.walkers.forEach((w, i) => !w.down && !offStreet(w) && add('walker', i, walkerId(i), w.pos));
  world.ems?.medics.forEach((m, i) => !m.gone && !m.down && !m.seat && add('medic', i, `medic:${i}`, m.pos));
  world.fireCrew?.men.forEach(
    (m, i) => !m.gone && !['down', 'fallen', 'tased'].includes(m.act) && add('fire', i, `fire:${i}`, m.pos),
  );
  world.officers.forEach(
    (o, i) => o.alive && !o.seated && !o.away && add('officer', i, `officer:${i}`, o.pos),
  );
  if (world.k9 && !world.k9.handler.down && world.k9.phase !== 'gone' && world.k9.phase !== 'waiting')
    add('handler', 0, HANDLER, world.k9.handler.pos);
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
      throwPerson(world, car, p, front, side, v, dir, front ? Math.min(1, Math.abs(lx) / half.x) : 1);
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
  car: { id: string },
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
export function reel(
  world: World,
  id: string,
  dir: { x: number; z: number },
  speed: number,
  secs: number = CAR_HIT.reel,
): void {
  const old = world.reels?.[id];
  // Blind already: a push makes no odds to somebody who is all over the place.
  if (old?.blind && old.until > world.t) return;
  const at = old && old.until > world.t ? old.at : world.t;
  (world.reels ??= {})[id] = {
    at,
    until: world.t + secs,
    secs,
    vx: dir.x * speed,
    vz: dir.z * speed,
  };
}

/** Reeling now: whatever they were up to waits. */
export const reeling = (world: World, id: string): boolean => (world.reels?.[id]?.until ?? -1) > world.t;

/** What a tap does to whatever they were in the middle of. */
export function startle(world: World, p: OnFoot): void {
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

/** Steady again, or their eyes clear, and the first thing they see is you. */
export function seesAgain(world: World, p: OnFoot): void {
  if (p.kind === 'civ') {
    // Somebody who came to fight is not put off by a nudge.
    const c = world.civilians[p.i]!;
    return c.fighter ? undefined : civUp(world, c);
  }
  if (p.kind !== 'walker') return;
  const { x, z } = world.officer.pos;
  world.walkers[p.i]!.react = { mode: 'flee', delay: 0, t: 5, then: 5, speed: 3.2, from: { x, z } };
}

/** Everyone who is stumbling is carried along, slower and slower. Walls and cars still stop them. */
function stepReels(world: World): void {
  if (!world.reels) return;
  const up = new Map(onFoot(world).map((p) => [p.id, p]));
  for (const [id, r] of Object.entries(world.reels)) {
    if (r.blind) continue;
    const p = up.get(id);
    if (!p || world.t >= r.until) {
      delete world.reels[id];
      if (p) seesAgain(world, p);
      continue;
    }
    // Still getting their feet under them.
    if (world.t < r.at) continue;
    p.pos.x += r.vx * DT;
    p.pos.z += r.vz * DT;
    collide(p.pos, CAR_HIT.person, geometryNow(world).solids, world.level.bounds);
    collideCars(world, p.pos, CAR_HIT.person);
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
  off: number,
): void {
  const hard = front ? v : v * 0.5;
  const vel = { x: dir.x, y: 0.5, z: dir.z };
  // The leg nearer the middle of the car is the one it takes.
  const at = side > 0 ? P.kneeR : P.kneeL;
  const dmg = Math.min(200, (hard / CAR_HIT.kill) ** 2 * 100);
  if (world.reels) delete world.reels[p.id];
  const by = (car.seats[0] ?? -1) >= 0 ? 'officer' : 'driver';
  let dead = false;
  switch (p.kind) {
    case 'suspect':
      dead = throwSuspect(world, p.i, at, dmg);
      break;
    case 'officer':
      throwOfficer(world, p.i, vel, at, dmg, car);
      break;
    default:
      dead = p.kind === 'civ' ? world.civilians[p.i]!.hp - dmg <= 0 : dmg >= 100;
      hitCivilian(world, p.id, 'leg', dmg, by, 'car', { part: 7, dir: vel, thrown: { vel, at }, dead });
      if (p.kind === 'civ' && !dead) world.civilians[p.i]!.sore = side > 0 ? 'R' : 'L';
  }
  const rd =
    p.kind === 'suspect' ? (p.i ? world.extras[p.i - 1]! : world.driver).ragdoll : world.bodies?.[p.id]?.rd;
  if (rd) sweep(world, rd, dir, side, hard, off);
  if (!dead && p.kind !== 'suspect' && p.kind !== 'civ')
    (world.limps ??= {})[p.id] = {
      leg: side > 0 ? 'R' : 'L',
      until: world.t + CAR_HIT.out + CAR_HIT.limp,
    };
  note(world, car, p, 'hit', v, dir, dead);
}

/**
 * What the bumper does to a body: it takes the legs, and the rest of them is still where it was. So they fold
 * down onto the hood, and the car itself does the rest (`limpCars.ts`): windshield, roof, and off. Now and
 * then the bumper catches them just right and throws them clear, and a corner spins them away to the side.
 */
function sweep(
  world: World,
  rd: Ragdoll,
  dir: { x: number; z: number },
  side: number,
  hard: number,
  off: number,
  /** Thrown clear, whatever the dice say: there is no car to go over. */
  thrown = false,
): void {
  const rng = world.rngFx;
  const corner = off > 0.7;
  const clear = thrown || (!corner && hard > CAR_HIT.launchFrom && rng.next() < CAR_HIT.launch);
  const go = hard * (clear ? rng.range(1.5, 1.75) : corner ? rng.range(0.4, 0.6) : rng.range(0.25, 0.5));
  const up = clear ? 2.4 + hard * rng.range(0.2, 0.32) : rng.range(1.9, 2.7) + hard * 0.06;
  // Off a corner they go out to the side they were standing on.
  const out = corner ? side * hard * rng.range(0.1, 0.28) : rng.range(-0.8, 0.8);
  // The usual speed limit on a limp body would take the turn out of them: a car is faster than that.
  rd.style = { ...rd.style, maxSpeed: 26 };
  const v = [dir.x * go + dir.z * out, Math.min(5.4, up), dir.z * go - dir.x * out];
  for (let o = 0; o < rd.pos.length; o++) rd.prev[o] = rd.pos[o]! - v[o % 3]! * H;
  const over = Math.min(11, 3 + hard * 0.5) * rng.range(0.8, 1.2);
  // Feet first from under them, the head back toward the car; thrown clear, either way over.
  const way = clear && rng.next() < 0.5 ? 1 : -1;
  cartwheel(rd, dir.x * way, dir.z * way, over, side * (corner ? rng.range(3, 8) : rng.range(-2, 4)));
  for (const hand of [P.handL, P.handR, P.footL, P.footR])
    applyImpulse(
      rd,
      hand,
      { x: rng.range(-1, 1), y: rng.range(0, 1), z: rng.range(-1, 1) },
      rng.range(1, 3.5),
    );
}

/**
 * Bowled over by something that is not a car: a burning tyre, a water cannon, wet foam underfoot. The same
 * fall as a car hit for everybody, and nobody is hurt by it: they all get up again.
 */
export function bowlOver(
  world: World,
  p: OnFoot,
  dir: { x: number; z: number },
  speed: number,
  by: 'tyre' | 'cannon' | 'foam' | 'blanket' | 'hose' | 'skid' | 'blast',
): void {
  const vel = { x: dir.x, y: 0.4, z: dir.z };
  const side = world.rngFx.next() < 0.5 ? 1 : -1;
  const at = side > 0 ? P.kneeR : P.kneeL;
  if (world.reels) delete world.reels[p.id];
  if (p.kind === 'suspect') {
    const d = p.i ? world.extras[p.i - 1]! : world.driver;
    throwSuspect(world, p.i, at, Math.max(0, Math.min(2, d.hp - 1)));
  } else if (p.kind === 'officer') {
    dropPerson(world, p.id, 'fall', { thrown: { vel, at } });
    officerFalls(world, world.officers[p.i]!, undefined, BOWLED_S);
  } else {
    const dmg = p.kind === 'civ' ? Math.max(0, Math.min(2, world.civilians[p.i]!.hp - 1)) : 2;
    hitCivilian(world, p.id, 'leg', dmg, 'driver', 'car', {
      part: 7,
      dir: vel,
      thrown: { vel, at },
      dead: false,
    });
  }
  const rd =
    p.kind === 'suspect' ? (p.i ? world.extras[p.i - 1]! : world.driver).ragdoll : world.bodies?.[p.id]?.rd;
  if (rd) sweep(world, rd, dir, side, speed, 0.3, by === 'blast');
  note(world, { id: by }, p, 'hit', speed, dir, false);
}
/** An officer is back up sooner than after a car (s). */
const BOWLED_S = 2.2;

/** Returns true when it killed him. */
function throwSuspect(world: World, i: number, at: number, dmg: number): boolean {
  return asSuspect(world, i, () => {
    const d = world.driver;
    d.hp -= dmg;
    d.flinch = 0.3;
    d.phoneOut = false;
    if (dmg > 12) d.sore ??= at === P.kneeR ? 'R' : 'L';
    if (d.hp < 50) d.wounded = true;
    dropGun(world);
    const ragdoll = startRagdoll(world, 'fall');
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
  if (car.rail !== undefined) noteTry(world, 'inRoad');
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
  officerFalls(world, o, undefined, CAR_HIT.out);
}

/** A suspect who still has somewhere to be fights his way back up, limping. */
function getUps(world: World): void {
  [world.driver, ...world.extras].forEach((d, i) => {
    if (d.floored === undefined || world.t < d.floored || (d.ragdoll && onCar(d.ragdoll))) return;
    delete d.floored;
    if (d.state !== 'prone' || d.intent === 'comply' || d.hp <= 25) return;
    asSuspect(world, i, () => {
      setState(world, 'struggling');
      world.driver.rise = 0;
    });
  });
}

/** One tick, once every car has moved. `updateCars` has already dealt with the cars that are driven. */
export function updateCarHits(world: World): void {
  for (const car of world.cars) if (car.rail !== undefined) strikePeople(world, car);
  stepReels(world);
  for (const [id, l] of Object.entries(world.limps ?? {})) if (world.t >= l.until) delete world.limps![id];
  getUps(world);
  // An officer is not back on their feet while they are still on somebody's hood.
  world.officers.forEach((o, i) => {
    const rd = world.bodies?.[`officer:${i}`]?.rd;
    if (o.down?.winded && rd && onCar(rd)) o.down.until = Math.max(o.down.until, world.t + OFF_CAR_S);
  });
  for (const [id, b] of Object.entries(world.bodies ?? {}))
    limpNearCars(world, id, b.rd, b.upAt === undefined && !id.startsWith('officer:'));
  [world.driver, ...world.extras].forEach(
    (d, i) => d.ragdoll && limpNearCars(world, `suspect:${i}`, d.ragdoll, d.hp <= 0),
  );
}

/** For the picture: how long each has been reeling, and how much of it is left (1 to 0). */
export function reelFrame(world: World): Pick<Frame, 'reels' | 'limps' | 'arms'> {
  const limps: [string, 'L' | 'R'][] = Object.entries(world.limps ?? {}).map(([id, l]) => [id, l.leg]);
  world.officers.forEach((o, i) => limping(o) && limps.push([`officer:${i}`, 'R']));
  const arms = { ...world.arms };
  // Suspects have a wound record of their own. (`woundPose.ts` hangs the arm; this is for how it swings.)
  [world.driver, ...world.extras].forEach((d, i) => {
    if (d.hp <= 0 || d.bleed <= 0) return;
    const on = (['L', 'R'] as const).filter((side) => armHurt(d, side)).join('');
    if (on) arms[`suspect:${i}`] = on as Legs;
  });
  // An officer's good hand is the one the gun goes in.
  world.officers.forEach((o, i) => shaky(o) && (arms[`officer:${i}`] = 'L'));
  return {
    ...(limps.length ? { limps: Object.fromEntries(limps) } : {}),
    ...(Object.keys(arms).length ? { arms } : {}),
    ...reelsNow(world),
  };
}
function reelsNow(world: World): Pick<Frame, 'reels'> {
  if (!world.reels) return {};
  const cm = (n: number) => Math.round(n * 1000) / 1000;
  return {
    reels: Object.fromEntries(
      Object.entries(world.reels).map(([id, r]) => [
        id,
        [
          cm(world.t - r.at),
          cm(Math.min(1, Math.max(0, (r.until - world.t) / r.secs))),
          ...(r.blind ? [1 as const] : []),
        ] as [number, number, 1?],
      ]),
    ),
  };
}
