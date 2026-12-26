import type { AnimalPart, Vec3 } from '@ci/shared';
import { offPeople, offThings, onTheirFeet, type Long } from './animalRoom';
import { carThrow, toss } from './animalToss';
import { partKind } from './animalShape';
import { crewSize, onDuty } from './crew';
import { officerFalls } from './officerDown';
import { freshGun } from './longGuns';
import { pointAt } from './points';
import { createRng, type Rng } from './rng';
import { raise } from './stopCar';
import { DT, type Frame, type Officer, type World } from './types';
import { newCar } from './vehicle';

/**
 * Raccoons (`critters` in an incident file). They start out sitting round the yard and begging, and
 * when the call raises the flag `flood` (or somebody hurts one) every one of them comes at the officers,
 * more running out of the woods until the call's whole count is used up. A few at a time go in to bite
 * and the rest circle, so it is a crowd to be worked through and never a wall of teeth.
 *
 * They are not suspects: shooting them is never graded. They roll their own dice, so a call without
 * them plays exactly as it did before there were any.
 */
export type CritterState =
  'idle' | 'beg' | 'rush' | 'wind' | 'leap' | 'eat' | 'flee' | 'cling' | 'down' | 'dead';
export type HurtBy = 'gun' | 'shotgun' | 'rifle' | 'beanbag' | 'taser' | 'punch' | 'car';
export type Critter = {
  id: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Ground speed and sideways throw (m/s), and how fast it is going up while it is thrown. */
  vx: number;
  vz: number;
  vy?: number;
  st: CritterState;
  /** When this state started, and when it is up for a change. */
  at: number;
  until: number;
  /** Where it is off to (idle ones potter about; a leaping one is aimed). */
  tx: number;
  tz: number;
  hp: number;
  size: number;
  /** One of the old males with no tail left. */
  big?: true;
  /** Shot to pieces. */
  burst?: true;
  /** How many legs it can't put any weight on. */
  lame?: number;
  /** Fresh from the taser: all over the place until then. */
  dizzy?: number;
  /** Waits this long before it goes in to bite again. */
  biteAt: number;
  /** Which way round it circles. */
  side: 1 | -1;
  /** Hanging on to this officer's chest, all over the camera (`cling`), and when it next has a nibble. */
  on?: number;
  nibble?: number;
  /** Pushed up against something: going round it until then. */
  round?: number;
};
export type Critters = {
  rng: number;
  next: number;
  list: Critter[];
  /** Still out in the woods. */
  waiting: number;
  total: number;
  killed: number;
  killedBy: number[];
  flood: boolean;
  floodAt: number;
  spawnAt: number;
  wave: number;
  /** Kibble on the ground: they can't help themselves. */
  food?: { x: number; z: number; until: number };
  foodAt: number;
  /** The siren only works once. */
  spooked?: true;
  /** Nobody gets bitten twice in the same second. */
  bitten: number[];
  bites: number;
  /** When each officer last took something out of the car. */
  supplyAt: number[];
  cleared?: true;
  /** One may hang on to somebody from then on. */
  clingAt?: number;
  /** They were let be and went home. */
  left?: true;
  /** When the last of them is out of sight, after they were sent home. */
  goneAt?: number;
};

const WALK = 0.8;
const RUN: readonly [number, number] = [3.3, 4.7];
/** How close one has to be to jump, how long it crouches first (the tell), and how long it is in the air. */
const LEAP_FROM = 1.7;
const WINDUP_S = 0.42;
const LEAP_S = 0.38;
/** A leap lands if the officer is still this close to where it was aimed. */
const REACH = 0.62;
/** It comes down this far short of the middle of them: on them, not in them. */
const SHORT = 0.45;
/** Its middle, its head and its behind. */
const bodyOf = (c: Critter): Long => [
  { far: 0, r: 0.17 * c.size },
  { far: 0.27 * c.size, r: 0.11 * c.size },
  { far: -0.24 * c.size, r: 0.11 * c.size },
];
const BITE: readonly [number, number] = [1.5, 2.8];
/** Below this much health the bites are half as bad: a chance to get to the car. */
const LAST_LEGS = 35;
const BITE_GAP_S = 1.1;
const REST: readonly [number, number] = [1.4, 3];
/** This many go for one officer at a time; the rest circle this far out. */
const ATTACKERS = 3;
const RING: readonly [number, number] = [2.4, 4.2];
/** What a round does by where it goes in: any of them drops one through the head, a leg or a tail doesn't. */
const HURTS = { head: 4, body: 1, leg: 0.5, tail: 0.5 } as const;
/** Knocked flat and still alive: this long before it finds its feet (seconds). */
/** How long one staggers about after the taser. */
const DIZZY_S = 2.6;
/** Off a car and on the ground: this long before it gets up. */
const OFF_CAR_S = 0.8;
const DOWN_S: Record<HurtBy, number> = {
  gun: 0.7,
  shotgun: 1,
  rifle: 1,
  beanbag: 1.7,
  taser: 2.2,
  punch: 1.1,
  car: 1.8,
};
/** How hard each thing throws it along the ground, and up (m/s). */
const THROW: Record<HurtBy, readonly [number, number]> = {
  gun: [3, 1.4],
  shotgun: [6.5, 2.8],
  rifle: [5, 2.2],
  beanbag: [5, 2.2],
  taser: [0.4, 0.4],
  punch: [4, 2],
  // As fast as the car goes: see `carThrow`.
  car: [0, 0],
};
/** A shotgun this close, or a car this fast (m/s), leaves nothing to fall over. */
const BURST_M = 6;
const BURST_CAR = 13;
/** Each bad leg takes this off its speed. */
const LAME = 0.62;
const FOOD_S = 6;
const FOOD_EVERY = 17;
/** The patrol car has ammunition and bandages for as long as this lasts. */
const CAR_REACH = 3.5;
const SUPPLY_EVERY = 1.5;
const BANDAGE_HP = 3;
/**
 * With two officers or more (Eric, Dec 26: harder with more of you, and you need each other). Every officer past
 * the first brings `more` of them, `up` more at once. And now and then one that lands doesn't let go: it hangs on
 * the front of him, right over the camera, until somebody else pulls it off (F, or anything that hits it). Left
 * to itself it drops off after `lasts`. The picture has room for 162 raccoons (`raccoonView.ts`): 96 and 3 x 22.
 */
export const CLING = {
  more: 22,
  up: 8,
  most: 70,
  /** The first one tries this long after they come, then this long after the last one (shared by the crew). */
  first: 9,
  every: 13,
  lasts: 11,
  bite: 1,
  biteEvery: 1.6,
  reach: 2.4,
  /** In front of his middle, and off the ground. */
  out: 0.48,
  y: 0.68,
} as const;
export const CRITTER_TAG = 'critter:';

export const critterIndex = (tag: string): number =>
  tag.startsWith(CRITTER_TAG) ? Number(tag.slice(CRITTER_TAG.length)) : -1;

export const alive = (c: Critter) => c.st !== 'dead';
export const crittersUp = (w: World): number => (w.critters?.list ?? []).filter(alive).length;
/** How many are still to be dealt with. */
export const crittersLeft = (w: World): number =>
  w.critters && !w.critters.cleared ? w.critters.total - w.critters.killed : 0;

function make(k: Critters, rng: Rng, x: number, z: number, t: number, big: boolean): Critter {
  const c: Critter = {
    id: k.next++,
    x,
    y: 0,
    z,
    yaw: rng.range(-Math.PI, Math.PI),
    vx: 0,
    vz: 0,
    st: 'idle',
    at: t,
    until: t + rng.range(0, 3),
    tx: x,
    tz: z,
    hp: big ? 4 : 1,
    size: big ? 1.55 : rng.range(0.82, 1.15),
    ...(big ? { big: true as const } : {}),
    biteAt: 0,
    side: rng.next() < 0.5 ? 1 : -1,
  };
  k.list.push(c);
  return c;
}

/** Puts the call's raccoons round the yard, and the officer's own car (with its trunk) in the drive. */
export function placeCritters(world: World): void {
  const def = world.incident.critters;
  if (!def) return;
  const rng = createRng((world.seed ^ 0x4acc0017) >>> 0);
  const k: Critters = {
    rng: 0,
    next: 0,
    list: [],
    waiting: 0,
    total: def.count,
    killed: 0,
    killedBy: [],
    flood: false,
    floodAt: 0,
    spawnAt: 0,
    wave: 0,
    foodAt: 0,
    bitten: [],
    bites: 0,
    supplyAt: [],
  };
  world.critters = k;
  for (const s of def.spots)
    for (let i = 0; i < s.n; i++) {
      const a = rng.range(0, Math.PI * 2);
      const r = Math.sqrt(rng.next()) * s.r;
      const c = make(k, rng, s.x + Math.cos(a) * r, s.z + Math.sin(a) * r, 0, k.next < (def.big ?? 0));
      settle(world, c);
    }
  k.waiting = Math.max(0, def.count - k.list.length);
  k.rng = rng.state();
  const at = pointAt(world, 'patrolCar');
  if (at && !world.cars.some((c) => c.id === 'unit'))
    world.cars.push({ ...newCar('unit', { ...at, y: 0 }, def.carYaw ?? 0), suv: true });
}

/** Out of walls, trees and cars, and inside the map. */
function settle(world: World, c: Critter): boolean {
  return offThings(world, c, c.yaw, bodyOf(c), c.y > 0.05 ? c.y : 0);
}

const go = (c: Critter, st: CritterState, t: number, dur = 0) => {
  c.st = st;
  c.at = t;
  c.until = t + dur;
};

/** They have had enough of being looked at. */
export function startFlood(world: World): void {
  const k = world.critters;
  if (!k || k.flood || k.left) return;
  k.flood = true;
  k.floodAt = world.t;
  const more = (crewSize(world) - 1) * CLING.more;
  if (more > 0) {
    k.total += more;
    k.waiting += more;
    k.clingAt = world.t + CLING.first;
  }
  k.spawnAt = world.t + 5;
  k.foodAt = world.t + 14;
  k.wave = 1;
  raise(world, 'flood');
  world.events.push({ t: world.t, type: 'critterWave', n: 1, left: crittersLeft(world) });
}

function turn(c: Critter, x: number, z: number, rate: number): void {
  const want = Math.atan2(x - c.x, z - c.z);
  let d = want - c.yaw;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  c.yaw += Math.max(-rate * DT, Math.min(rate * DT, d));
}

/** One step toward a point. True when it is there. */
function head(world: World, c: Critter, x: number, z: number, speed: number): boolean {
  let dx = x - c.x;
  let dz = z - c.z;
  const d = Math.hypot(dx, dz);
  if (c.dizzy && world.t < c.dizzy) {
    // Off to one side, then the other, and never quite where it meant to go.
    const a = Math.sin((world.t + c.id) * 4.6) * 1.25;
    [dx, dz] = [dx * Math.cos(a) - dz * Math.sin(a), dz * Math.cos(a) + dx * Math.sin(a)];
    speed *= 0.38;
  } else delete c.dizzy;
  if (c.lame) speed *= Math.max(0.3, LAME ** c.lame);
  if (d < 0.12) {
    c.vx = c.vz = 0;
    return true;
  }
  dx /= d;
  dz /= d;
  if (c.round && world.t < c.round) [dx, dz] = [dx * 0.25 - dz * c.side, dz * 0.25 + dx * c.side];
  c.vx = dx * speed;
  c.vz = dz * speed;
  turn(c, c.x + dx, c.z + dz, 11);
  const step = Math.min(d, speed * DT);
  c.x += dx * step;
  c.z += dz * step;
  // Up against a wall or a tree: along it for a moment, then have another go.
  // The other way each time, and a bit further, or one in a corner would stay in it for good.
  if (settle(world, c) && !(c.round && world.t < c.round)) {
    c.side = c.side === 1 ? -1 : 1;
    c.round = world.t + 0.6 + (c.id % 5) * 0.25;
  }
  return false;
}

const fair = (o: Officer) => o.alive && !o.away;

function nearest(world: World, c: Critter): number {
  let best = -1;
  let bestD = Infinity;
  world.officers.forEach((o, i) => {
    if (!fair(o)) return;
    const d = Math.hypot(o.pos.x - c.x, o.pos.z - c.z);
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  });
  return best;
}

function bite(world: World, k: Critters, rng: Rng, c: Critter, oi: number, hurts?: number): void {
  const o = world.officers[oi]!;
  k.bitten[oi] = world.t;
  k.bites += 1;
  o.hp -= (hurts ?? rng.range(BITE[0], BITE[1]) * (c.big ? 1.6 : 1)) * (o.hp < LAST_LEGS ? 0.5 : 1);
  world.events.push({
    t: world.t,
    type: 'critterBite',
    hp: o.hp,
    at: { x: Math.round(c.x * 100) / 100, z: Math.round(c.z * 100) / 100 },
    ...(oi > 0 ? { oi } : {}),
  });
  if (o.hp <= 0 && o.alive) officerFalls(world, o);
}

/** The one hanging on to this officer. */
export const clinging = (w: World, oi: number): Critter | undefined =>
  w.critters?.list.find((c) => c.st === 'cling' && c.on === oi);

/** It landed on him: does it hang on? Never on somebody with nobody to pull it off him. */
function hangsOn(world: World, k: Critters, oi: number): boolean {
  if (k.clingAt === undefined || world.t < k.clingAt || clinging(world, oi)) return false;
  const o = world.officers[oi]!;
  const free = onDuty(world).filter((x) => x !== o && !clinging(world, world.officers.indexOf(x)));
  return !o.ai && o.alive && !o.seated && free.length > 0;
}

/** On the front of him, wherever he goes, having a nibble. */
function cling(world: World, k: Critters, rng: Rng, c: Critter): void {
  const o = world.officers[c.on!];
  if (!o || !o.alive || o.away || o.seated || world.t >= c.until) return dropOff(world, c);
  c.x = o.pos.x - Math.sin(o.yaw) * CLING.out;
  c.z = o.pos.z - Math.cos(o.yaw) * CLING.out;
  c.y = CLING.y;
  c.yaw = o.yaw;
  c.vx = c.vz = 0;
  if (world.t < (c.nibble ?? 0)) return;
  c.nibble = world.t + CLING.biteEvery;
  bite(world, k, rng, c, c.on!, CLING.bite);
}

/** Off him and onto the ground, away from him. */
function dropOff(world: World, c: Critter): void {
  c.vx = Math.sin(c.yaw) * -2;
  c.vz = Math.cos(c.yaw) * -2;
  c.vy = 1;
  delete c.on;
  go(c, 'down', world.t, DOWN_S.punch);
}

/** Somebody else's raccoon that this officer can get hold of. */
export function onMate(w: World): Critter | undefined {
  const me = w.officers.indexOf(w.officer);
  if (!w.officer.alive || w.officer.seated) return undefined;
  return w.critters?.list.find((c) => {
    const o = c.st === 'cling' && c.on !== me ? w.officers[c.on!] : undefined;
    return !!o && Math.hypot(o.pos.x - w.officer.pos.x, o.pos.z - w.officer.pos.z) < CLING.reach;
  });
}

/** F: pulls it off him and throws it. */
export function pullOff(world: World): boolean {
  const c = onMate(world);
  if (!c) return false;
  const who = c.on!;
  hurtCritter(world, c.id, 'punch', { x: -Math.sin(c.yaw), y: 0.6, z: -Math.cos(c.yaw) });
  world.events.push({ t: world.t, type: 'critterOff', who, ...tagOf(world) });
  return true;
}
const tagOf = (w: World) => {
  const oi = w.officers.indexOf(w.officer);
  return oi > 0 ? { oi } : {};
};

/** Somebody hurt one. `dir` throws it; `oi` is who; `part` is where, and `far` how far off the gun was. */
export function hurtCritter(
  world: World,
  id: number,
  by: HurtBy,
  dir: { x: number; y: number; z: number },
  p?: Vec3,
  dmg = 1,
  oi = Math.max(0, world.officers.indexOf(world.officer)),
  part: AnimalPart = 'body',
  far = 0,
): void {
  const k = world.critters;
  const c = k?.list.find((x) => x.id === id);
  if (!k || !c || c.burst) return;
  const body = !alive(c);
  const round = by === 'gun' || by === 'shotgun' || by === 'rifle';
  const where = partKind(part);
  // The taser and a beanbag flatten it, however small. They never finish it off.
  const mild = by === 'taser' || by === 'beanbag';
  if (!body) c.hp = Math.max(mild ? Math.min(c.hp, 1) : -99, c.hp - dmg * (round ? HURTS[where] : 1));
  const dead = !body && c.hp <= 1e-6;
  const burst = dead && ((by === 'shotgun' && far < BURST_M) || (by === 'car' && far > BURST_CAR));
  world.events.push({
    t: world.t,
    type: 'critterHit',
    n: id,
    by,
    dead,
    p: p ?? { x: c.x, y: 0.2 * c.size, z: c.z },
    dir: { x: dir.x, y: dir.y, z: dir.z },
    size: c.size,
    part,
    ...(burst ? { burst: true } : {}),
    ...(body ? { body: true } : {}),
    ...(oi > 0 ? { oi } : {}),
  });
  const [push, up] = by === 'car' ? (Object.values(carThrow(far)) as [number, number]) : THROW[by];
  // It keeps some of the way it was going. The rest of the same shell adds nothing to that.
  const share = body ? (world.t - c.at < 0.05 ? 0 : 0.6) : 1;
  if (share) {
    c.vx = c.vx * 0.4 + dir.x * push * share;
    c.vz = c.vz * 0.4 + dir.z * push * share;
    c.vy = up * share;
  }
  if (body) return;
  delete c.on;
  if (dead) {
    go(c, 'dead', world.t);
    if (burst) c.burst = true;
    k.killed += 1;
    k.killedBy[oi] = (k.killedBy[oi] ?? 0) + 1;
  } else {
    c.tx = c.x + dir.x * 4;
    c.tz = c.z + dir.z * 4;
    if (round && where === 'leg') c.lame = Math.min(3, (c.lame ?? 0) + 1);
    // Clipped on the tail it only bolts. Anything else takes it off its feet for a moment.
    if (round && where === 'tail') go(c, 'flee', world.t, 0.8);
    else go(c, 'down', world.t, DOWN_S[by]);
    if (by === 'taser') c.dizzy = c.until;
  }
  startFlood(world);
}

/** Everything in front of the officer inside a cone: fists, a shove, and the pepper spray. */
export function crittersInFront(world: World, o: Officer, reach: number, cone: number): Critter[] {
  const fx = -Math.sin(o.yaw);
  const fz = -Math.cos(o.yaw);
  return (world.critters?.list ?? [])
    .filter((c) => {
      if (!alive(c) || (c.st === 'cling' && world.officers[c.on!] === o)) return false;
      const dx = c.x - o.pos.x;
      const dz = c.z - o.pos.z;
      const d = Math.hypot(dx, dz);
      return d <= reach && (d < 0.3 || (dx * fx + dz * fz) / d >= Math.cos(cone));
    })
    .sort((a, b) => Math.hypot(a.x - o.pos.x, a.z - o.pos.z) - Math.hypot(b.x - o.pos.x, b.z - o.pos.z));
}

/** Pepper spray or a shove: they back off for a while, and hold it against you. */
export function scareCritters(
  world: World,
  list: Critter[],
  from: { x: number; z: number },
  dur: number,
): void {
  for (const c of list) {
    if (c.st === 'down') continue;
    if (c.st === 'cling') {
      dropOff(world, c);
      continue;
    }
    const d = Math.hypot(c.x - from.x, c.z - from.z) || 1;
    c.tx = c.x + ((c.x - from.x) / d) * 9;
    c.tz = c.z + ((c.z - from.z) / d) * 9;
    go(c, 'flee', world.t, dur);
  }
  if (list.length) startFlood(world);
}

/** Food on the ground: every one that isn't already in the air goes for it. */
export function dropKibble(world: World, x: number, z: number): void {
  const k = world.critters;
  if (!k) return;
  k.food = { x, z, until: world.t + FOOD_S };
  world.events.push({ t: world.t, type: 'critterFood', at: { x, y: 0, z } });
}

export function updateCritters(world: World): void {
  const k = world.critters;
  const def = world.incident.critters;
  if (!k || !def) return;
  const rng = createRng(0);
  rng.setState(k.rng);
  const flags = world.mission.flags;
  if (flags.includes('flood') && !k.flood) startFlood(world);
  if (flags.includes('kibble') && !k.food && !k.flood) {
    const d = world.driver.pos;
    dropKibble(world, d.x + Math.sin(world.driver.yaw) * 3, d.z + Math.cos(world.driver.yaw) * 3);
    flags.splice(flags.indexOf('kibble'), 1);
  }
  // Nobody is feeding them any more, so they go home. It really does work.
  if (flags.includes('goHome') && !k.flood && !k.left) {
    k.left = true;
    k.goneAt = world.t + 45;
    for (const c of k.list) {
      if (!alive(c) || c.st === 'down') continue;
      const w = way(def.from, c);
      c.tx = w.x;
      c.tz = w.z;
      go(c, 'flee', world.t + rng.range(0, 5), 60);
    }
  }
  if (k.goneAt && world.t > k.goneAt) {
    delete k.goneAt;
    raise(world, 'raccoonsLeft');
  }
  if (k.food && world.t > k.food.until) delete k.food;
  if (k.flood && !k.cleared) {
    flood(world, k, rng);
    supply(world, k);
  }
  const attackers = world.officers.map(() => 0);
  for (const c of k.list) if (c.st === 'wind' || c.st === 'leap') attackers[nearest(world, c)]! += 1;
  for (const c of k.list) if (alive(c) && c.st !== 'down') think(world, k, rng, c, attackers);
  for (let i = 0; i < 2; i++) shuffle(k);
  // Round people's legs, and whoever was pushed about is not pushed into a wall.
  const people = onTheirFeet(world);
  for (const c of k.list) {
    if (!alive(c) || c.st === 'leap' || c.st === 'cling' || c.st === 'down') continue;
    offPeople(people, c, c.yaw, bodyOf(c));
    settle(world, c);
  }
  runOver(world, k);
  for (const c of k.list) {
    if (c.st !== 'dead' && c.st !== 'down') continue;
    thrown(world, c);
    if (c.st !== 'down' || world.t < c.until || c.y) continue;
    go(c, 'flee', world.t, c.dizzy ? DIZZY_S : 0.7);
    if (c.dizzy) c.dizzy = world.t + DIZZY_S;
  }
  if (k.flood && !k.cleared && k.killed >= k.total) {
    k.cleared = true;
    raise(world, 'raccoonsDone');
    world.events.push({ t: world.t, type: 'crittersCleared', killed: k.killed, bites: k.bites });
  }
  k.rng = rng.state();
}

/** Through the air, down, and along the ground to a stop: the dead stay there, the others get up. */
function thrown(world: World, c: Critter): void {
  if (!c.vx && !c.vz && !c.vy && !c.y) return;
  const b = { x: c.x, y: c.y, z: c.z, vx: c.vx, vy: c.vy ?? 0, vz: c.vz };
  const on = toss(world, b);
  Object.assign(c, b);
  if (!c.y) delete c.vy;
  settle(world, c);
  // It finds its feet once it is off the car.
  if (on && c.st === 'down') c.until = Math.max(c.until, world.t + OFF_CAR_S);
}

const way = (from: readonly { x: number; z: number }[], c: { x: number; z: number }) =>
  [...from].sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0]!;

/** More of them out of the woods, and now and then a handful of kibble from the old lady. */
function flood(world: World, k: Critters, rng: Rng): void {
  const def = world.incident.critters!;
  const upTo = Math.min(Math.max(def.up, CLING.most), def.up + (crewSize(world) - 1) * CLING.up);
  if (k.waiting > 0 && world.t >= k.spawnAt) {
    const n = Math.min(upTo - k.list.filter(alive).length, k.waiting, 6);
    if (n > 0) {
      const gate = rng.pick(def.from);
      for (let i = 0; i < n; i++) {
        const c = make(k, rng, gate.x + rng.range(-2, 2), gate.z + rng.range(-2, 2), world.t, false);
        settle(world, c);
        go(c, 'rush', world.t);
      }
      k.waiting -= n;
    }
    k.spawnAt = world.t + 1.6;
  }
  // Every third of the way through, word gets round.
  const part = 1 + Math.min(2, Math.floor((3 * k.killed) / k.total));
  if (part > k.wave && k.killed < k.total) {
    k.wave = part;
    world.events.push({ t: world.t, type: 'critterWave', n: part, left: crittersLeft(world) });
  }
  const d = world.driver;
  if (world.t >= k.foodAt && d.hp > 0 && (d.state === 'standing' || d.state === 'hands_up')) {
    k.foodAt = world.t + FOOD_EVERY;
    const a = rng.range(0, Math.PI * 2);
    const b = world.level.bounds;
    const x = Math.max(b.minX + 2, Math.min(b.maxX - 2, d.pos.x + Math.sin(a) * 6));
    const z = Math.max(b.minZ + 2, Math.min(b.maxZ - 2, d.pos.z + Math.cos(a) * 6));
    dropKibble(world, x, z);
  }
  if (!k.spooked && world.cars.some((c) => c.siren)) {
    k.spooked = true;
    for (const c of k.list) {
      if (!alive(c) || c.st === 'down' || c.st === 'cling') continue;
      const w = way(def.from, c);
      c.tx = w.x;
      c.tz = w.z;
      go(c, 'flee', world.t, rng.range(2.5, 4.5));
    }
  }
}

/** Beside your own car: the belt is filled up and the bites get a bandage, a little at a time. */
function supply(world: World, k: Critters): void {
  const car = world.cars.find((c) => c.id === 'unit');
  if (!car) return;
  const eq = world.equipment;
  world.officers.forEach((o, i) => {
    if (!fair(o) || o.seated || o.ai || world.t < (k.supplyAt[i] ?? 0)) return;
    if (Math.hypot(o.pos.x - car.pos.x, o.pos.z - car.pos.z) > CAR_REACH) return;
    const gun = o.longGun ? freshGun(o.longGun.id, eq) : null;
    const heal = o.hp < 100;
    if (o.mags >= eq.pistol.mags && !(gun && o.longGun!.spare < gun.spare) && !heal) return;
    k.supplyAt[i] = world.t + SUPPLY_EVERY;
    o.mags = Math.max(o.mags, eq.pistol.mags);
    if (gun) o.longGun!.spare = Math.max(o.longGun!.spare, gun.spare);
    if (heal) o.hp = Math.min(100, o.hp + BANDAGE_HP);
    world.events.push({
      t: world.t,
      type: 'critterSupply',
      ...(heal ? { heal: true as const } : {}),
      ...(i > 0 ? { oi: i } : {}),
    });
  });
}

function think(world: World, k: Critters, rng: Rng, c: Critter, attackers: number[]): void {
  const t = world.t;
  if (c.st === 'cling') return cling(world, k, rng, c);
  if (c.st === 'flee') {
    if (t < c.at) return;
    head(world, c, c.tx, c.tz, 4.2);
    if (t >= c.until) go(c, k.flood ? 'rush' : 'idle', t, rng.range(0.5, 2));
    return;
  }
  if (c.st === 'leap') {
    // In the air: it goes where it was aimed, so stepping aside works.
    const left = Math.max(DT, c.until - t);
    const f = 1 - left / LEAP_S;
    c.vx = (c.tx - c.x) / left;
    c.vz = (c.tz - c.z) / left;
    c.x += c.vx * DT;
    c.z += c.vz * DT;
    c.y = Math.sin(Math.min(1, f) * Math.PI) * 0.75;
    settle(world, c);
    if (t < c.until - 1e-6) return;
    c.y = 0;
    const oi = nearest(world, c);
    const o = world.officers[oi];
    if (
      o &&
      !o.seated &&
      Math.hypot(o.pos.x - c.x - Math.sin(c.yaw) * SHORT, o.pos.z - c.z - Math.cos(c.yaw) * SHORT) < REACH &&
      t - (k.bitten[oi] ?? -9) >= BITE_GAP_S
    ) {
      bite(world, k, rng, c, oi);
      if (o.alive && hangsOn(world, k, oi)) {
        k.clingAt = t + CLING.every;
        c.on = oi;
        c.nibble = t + CLING.biteEvery;
        go(c, 'cling', t, CLING.lasts);
        world.events.push({ t, type: 'critterOn', ...(oi > 0 ? { oi } : {}) });
        return cling(world, k, rng, c);
      }
    }
    c.biteAt = t + rng.range(REST[0], REST[1]);
    go(c, 'rush', t);
    return;
  }
  if (k.food && c.st !== 'wind') {
    const d = Math.hypot(k.food.x - c.x, k.food.z - c.z);
    if (d < 13) {
      if (d > 0.7 + (c.id % 7) * 0.2) {
        if (c.st !== 'rush') go(c, 'rush', t);
        head(world, c, k.food.x, k.food.z, k.flood ? 4.4 : 2.6);
      } else {
        if (c.st !== 'eat') go(c, 'eat', t);
        c.vx = c.vz = 0;
        turn(c, k.food.x, k.food.z, 6);
      }
      return;
    }
  }
  if (c.st === 'eat') go(c, k.flood ? 'rush' : 'idle', t, 1);
  if (!k.flood) return potter(world, rng, c);
  // The ones sitting about join in over the first few seconds, nearest the front first.
  if (c.st === 'idle' || c.st === 'beg') {
    if (t < k.floodAt + 0.4 + (c.id % 12) * 0.45) return;
    go(c, 'rush', t);
  }
  const oi = nearest(world, c);
  const o = world.officers[oi];
  if (!o) return potter(world, rng, c);
  const dx = o.pos.x - c.x;
  const dz = o.pos.z - c.z;
  const d = Math.hypot(dx, dz);
  if (c.st === 'wind') {
    turn(c, o.pos.x, o.pos.z, 9);
    c.vx = c.vz = 0;
    if (t < c.until) return;
    const short = Math.min(1, SHORT / (d || 1));
    c.tx = o.pos.x - dx * short;
    c.tz = o.pos.z - dz * short;
    if (d > LEAP_FROM + 0.9) return go(c, 'rush', t);
    return go(c, 'leap', t, LEAP_S);
  }
  const mine = t >= c.biteAt && (attackers[oi]! < ATTACKERS || d < 1);
  if (mine && d < LEAP_FROM && !o.seated) {
    attackers[oi]! += 1;
    return go(c, 'wind', t, WINDUP_S);
  }
  const speed = RUN[0] + (RUN[1] - RUN[0]) * ((c.id * 37) % 10) * 0.1;
  if (mine || d > RING[1] + 2) {
    head(world, c, o.pos.x, o.pos.z, speed);
    return;
  }
  // Circling, waiting for a turn.
  const ring = RING[0] + ((c.id * 13) % 10) * 0.1 * (RING[1] - RING[0]);
  const a = Math.atan2(-dx, -dz) + c.side * 0.5;
  head(world, c, o.pos.x + Math.sin(a) * ring, o.pos.z + Math.cos(a) * ring, speed * 0.7);
}

/** Before it all goes wrong: nosing about, sitting up, and following whoever has the kibble. */
function potter(world: World, rng: Rng, c: Critter): void {
  const t = world.t;
  const d = world.driver.pos;
  // One in four belongs to the old lady: it keeps after her wherever she goes.
  const hers = c.id % 4 === 0 && world.driver.hp > 0;
  // Nobody gets stood on: they shuffle out from under feet.
  for (const o of world.officers) {
    const gap = Math.hypot(o.pos.x - c.x, o.pos.z - c.z);
    if (gap < 1.1 && gap > 0.01) {
      head(world, c, c.x + ((c.x - o.pos.x) / gap) * 2, c.z + ((c.z - o.pos.z) / gap) * 2, 1.7);
      return;
    }
  }
  if (hers) {
    const a = c.id * 2.4;
    const r = 1.4 + (c.id % 5) * 0.35;
    const x = d.x + Math.sin(a) * r;
    const z = d.z + Math.cos(a) * r;
    if (Math.hypot(x - c.x, z - c.z) > (c.st === 'beg' ? 1.2 : 0.3)) {
      if (c.st !== 'idle') go(c, 'idle', t, 1);
      head(world, c, x, z, Math.hypot(x - c.x, z - c.z) > 3 ? 2.6 : 1.2);
    } else {
      if (c.st !== 'beg') go(c, 'beg', t);
      c.vx = c.vz = 0;
      turn(c, d.x, d.z, 5);
    }
    return;
  }
  if (t >= c.until) {
    const roll = rng.next();
    if (roll < 0.25) go(c, 'beg', t, rng.range(1.5, 4));
    else {
      go(c, 'idle', t, rng.range(2, 6));
      const a = rng.range(0, Math.PI * 2);
      c.tx = c.x + (roll < 0.6 ? Math.sin(a) * rng.range(0.4, 1.8) : 0);
      c.tz = c.z + (roll < 0.6 ? Math.cos(a) * rng.range(0.4, 1.8) : 0);
    }
  }
  if (c.st === 'idle') head(world, c, c.tx, c.tz, WALK);
  else c.vx = c.vz = 0;
}

/** They push past each other instead of standing in the same spot. */
function shuffle(k: Critters): void {
  const up = k.list.filter((c) => alive(c) && c.st !== 'leap' && c.st !== 'cling' && c.st !== 'down');
  for (let i = 0; i < up.length; i++)
    for (let j = i + 1; j < up.length; j++) {
      const a = up[i]!;
      const b = up[j]!;
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const min = 0.24 * (a.size + b.size);
      if (Math.abs(dx) > min || Math.abs(dz) > min) continue;
      const d = Math.hypot(dx, dz);
      if (d >= min) continue;
      const s = ((min - d) / 2) * 0.7;
      const nx = d > 1e-5 ? dx / d : Math.sin(a.id);
      const nz = d > 1e-5 ? dz / d : Math.cos(a.id);
      a.x -= nx * s;
      a.z -= nz * s;
      b.x += nx * s;
      b.z += nz * s;
    }
}

function runOver(world: World, k: Critters): void {
  for (const car of world.cars) {
    if (Math.abs(car.speed) < 2) continue;
    const s = Math.sin(car.yaw);
    const cs = Math.cos(car.yaw);
    const at = Math.sign(car.speed);
    for (const c of k.list) {
      // One thrown clear is not hit twice by the same car.
      if (!alive(c) || c.st === 'cling' || (c.st === 'down' && world.t - c.at < 0.6)) continue;
      const dx = c.x - car.pos.x;
      const dz = c.z - car.pos.z;
      if (Math.abs(dx * cs - dz * s) > 1.05 || Math.abs(dx * s + dz * cs) > 2.6) continue;
      // Under the car or up on it: only the bumper can hit one that is down (it came up through the hood).
      if (c.st === 'down' && (c.y > 0.3 || (dx * s + dz * cs) * at < 2)) continue;
      hurtCritter(
        world,
        c.id,
        'car',
        { x: s * at, y: 0.3, z: cs * at },
        undefined,
        9,
        Math.max(0, car.seats[0] ?? 0),
        'body',
        Math.abs(car.speed),
      );
    }
  }
}

/** What the picture needs: seven numbers each (id, x, y, z, yaw, what it is doing, size). */
export const CRITTER_STRIDE = 7;
export const CRITTER_POSE = {
  sit: 0,
  walk: 1,
  run: 2,
  beg: 3,
  wind: 4,
  leap: 5,
  eat: 6,
  dead: 7,
  burst: 8,
  down: 9,
  /** Hanging on to somebody: this and the officer's number (10 to 13). */
  cling: 10,
} as const;

const poseOf = (c: Critter): number => {
  if (c.st === 'dead') return c.burst ? CRITTER_POSE.burst : CRITTER_POSE.dead;
  if (c.st === 'down') return CRITTER_POSE.down;
  if (c.st === 'cling') return CRITTER_POSE.cling + (c.on ?? 0);
  if (c.st === 'beg' || c.st === 'wind' || c.st === 'leap' || c.st === 'eat') return CRITTER_POSE[c.st];
  const v = Math.hypot(c.vx, c.vz);
  return v > 2 ? CRITTER_POSE.run : v > 0.15 ? CRITTER_POSE.walk : CRITTER_POSE.sit;
};
const cm = (v: number) => Math.round(v * 100) / 100;

const drawn = new WeakMap<Critters, { tick: number; frame: NonNullable<Frame['critters']>; dead: string }>();
/**
 * Up to a hundred of them would make the recording enormous, so the list is made ten times a second
 * and shared by the frames in between, and the dead who have stopped moving are one list kept as it is.
 */
export function critterFrame(world: World): Frame['critters'] {
  const k = world.critters;
  if (!k) return undefined;
  const was = drawn.get(k);
  if (was && world.tick - was.tick < 3 && world.tick >= was.tick) return was.frame;
  const up: number[] = [];
  const down: Critter[] = [];
  let sum = 0;
  for (const c of k.list) {
    if (c.st === 'dead' && !c.vx && !c.vz && !c.y) {
      down.push(c);
      sum += (c.id + 1) * (c.x * 3 + c.z);
    } else up.push(...pack(c));
  }
  // One that is shot again as it lies there gets up out of the list and comes back somewhere else in it.
  const lying = `${down.length} ${sum}`;
  const dead = was && was.dead === lying ? was.frame.dead : down.flatMap(pack);
  const frame = { up, dead };
  drawn.set(k, { tick: world.tick, frame, dead: lying });
  return frame;
}
const pack = (c: Critter) => [
  c.id,
  cm(c.x),
  cm(c.y),
  cm(c.z),
  cm(c.yaw),
  poseOf(c),
  // A minus sign is an old male with no tail.
  cm(c.size) * (c.big ? -1 : 1),
];
