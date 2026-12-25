import { heightAt, type Vec3 } from '@ci/shared';
import { freshGun } from './longGuns';
import { officerFalls } from './officerDown';
import { pointAt } from './points';
import { createRng, type Rng } from './rng';
import { raise } from './stopCar';
import { DRONE_SIZE } from './swarmShape';
import { DT, type LongGunId, type Officer, type World } from './types';

/**
 * Drones after a building (`swarm` in an incident file). They come in waves: racers scream low over the
 * officer's head, climb, hang for a moment with a red light on (the tell) and dive at a generator, a chiller, a
 * water tank or the officer. Bombers hover over something and drop things on it, and the big one does both.
 *
 * Every drone flies itself into something in the end, so a wave is always over sooner or later, whether
 * anybody shoots or not. What gets through comes off the building's uptime (`hp`). They roll their own dice.
 */
export const RACER = 0;
export const BOMBER = 1;
export const BOSS = 2;
export const BOMB = 3;
export type DroneState = 'in' | 'pass' | 'out' | 'aim' | 'dive' | 'hover' | 'fall' | 'leave';
/** The states by number, as the picture gets them. */
export const DRONE_STATES: readonly DroneState[] = [
  'in',
  'pass',
  'out',
  'aim',
  'dive',
  'hover',
  'fall',
  'leave',
];
export type Drone = {
  id: number;
  kind: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  hp: number;
  st: DroneState;
  /** When this state started, and when it is up. */
  at: number;
  until: number;
  /** Where it is off to. */
  tx: number;
  ty: number;
  tz: number;
  /** What it is after: a target's number, or -1 - the officer's number. */
  on: number;
  passes: number;
  dropAt: number;
};
export type Swarm = {
  rng: number;
  next: number;
  phase: 'open' | 'talk' | 'wave' | 'break' | 'done' | 'down';
  /** When this phase started. */
  at: number;
  /** The wave that is up, or the last one that was (0: none yet). */
  n: number;
  of: number;
  list: Drone[];
  /** Still to come this wave, by kind, and how many of the wave are not dealt with yet. */
  waiting: [number, number, number];
  left: number;
  spawnAt: number;
  gate: number;
  hp: number;
  /** How often each target has been hit. */
  hits: number[];
  killed: number;
  killedBy: number[];
  divesAt: number;
  /** When each officer was last knocked about, and last took something from the crate. */
  hurtAt: number[];
  supplyAt: number[];
  gens?: true;
  deluge?: true;
  unplug?: true;
  /** When somebody set off to pull the plug. */
  walkAt?: number;
};

const SPEED = [23, 9, 7, 0] as const;
const DIVE = 30;
const ACCEL = [60, 14, 9, 0] as const;
const HP = [1, 6, 34, 1] as const;
/** What the building gets back once a wave is over. */
const MEND = 8;
/** Off the building's hundred when one gets through. */
const COST = [3, 7, 12, 4] as const;
/** The first wave takes its time, so there is somebody to point the green triangles at. */
const FIRST_IN = 13;
/** How long one hangs there with its light on before it dives (s). */
const AIM_S = 0.85;
/** The next wave comes by itself after this long, talk or no talk (s). */
const TALK_S = 75;
const BREAK_S = 45;
const G = 13;
const BLAST = 4;
const HURT = 13;
const HURT_GAP = 3.5;
const FLAT_S = 1.8;
const CRATE_REACH = 2.6;
/** With the water on they fly this much slower. */
const WET = 0.7;
/** It is a really long building (s). */
const WALK_S = 11;
const cm = (v: number) => Math.round(v * 100) / 100;

export const droneName = (kind: number): string => ['RACER', 'BOMBER', 'HEAVY', 'PACKAGE'][kind] ?? '';
/** Drones are up right now: nobody grades a round that is fired at the sky. */
export const swarmUp = (w: World): boolean => w.swarm?.phase === 'wave' || !!w.swarm?.list.length;

export function placeSwarm(world: World): void {
  const def = world.incident.swarm;
  if (!def) return;
  world.swarm = {
    rng: createRng((world.seed ^ 0x5d20e5) >>> 0).state(),
    next: 0,
    phase: 'open',
    at: 0,
    n: 0,
    of: def.waves.length,
    list: [],
    waiting: [0, 0, 0],
    left: 0,
    spawnAt: 0,
    gate: 0,
    hp: 100,
    hits: def.targets.map(() => 0),
    killed: 0,
    killedBy: [],
    divesAt: 0,
    hurtAt: [],
    supplyAt: [],
  };
}

const has = (w: World, f: string) => w.mission.flags.includes(f);
/** Takes a flag down again, so the script can put it up another time. */
function take(w: World, f: string): boolean {
  const i = w.mission.flags.indexOf(f);
  if (i < 0) return false;
  w.mission.flags.splice(i, 1);
  return true;
}
const fair = (o: Officer) => o.alive && !o.away && !o.ai;
const go = (c: Drone, st: DroneState, t: number, dur = 99) => {
  c.st = st;
  c.at = t;
  c.until = t + dur;
};
const aimAt = (c: Drone, x: number, y: number, z: number) => {
  c.tx = x;
  c.ty = y;
  c.tz = z;
};

function startWave(world: World, k: Swarm): void {
  const def = world.incident.swarm!;
  const wave = def.waves[k.n]!;
  // More players, more drones.
  const crowd = 1 + 0.5 * (world.officers.filter((o) => !o.ai && !o.away).length - 1);
  const many = (n = 0) => Math.round(n * crowd);
  k.n += 1;
  k.phase = 'wave';
  k.at = world.t;
  k.waiting = [many(wave.racer), many(wave.bomber), wave.boss ?? 0];
  k.left = k.waiting[0] + k.waiting[1] + k.waiting[2];
  k.spawnAt = world.t + (k.n > 1 ? 0.6 : 0);
  k.gate = 0;
  k.divesAt = world.t + (k.n > 1 ? 4 : 11);
  raise(world, 'swarmOn');
  take(world, 'ready');
  world.events.push({ t: world.t, type: 'swarmWave', n: k.n, of: k.of, left: k.left });
}

function spawn(world: World, k: Swarm, rng: Rng): void {
  const def = world.incident.swarm!;
  const wave = def.waves[k.n - 1]!;
  if (world.t < k.spawnAt || !(k.waiting[0] || k.waiting[1] || k.waiting[2])) return;
  const up = k.list.filter((c) => c.st !== 'fall' && c.kind !== BOMB).length;
  const gate = def.from[wave.from[k.gate % wave.from.length]!]!;
  const first = k.n === 1 && !k.gate;
  let room = Math.min(wave.up - up, first ? 6 : 4);
  if (room <= 0) return;
  const far = Math.hypot(gate.x, gate.z) || 1;
  // Side by side, square to the way in.
  const [sx, sz] = [-gate.z / far, gate.x / far];
  let i = 0;
  for (const kind of [BOSS, BOMBER, RACER] as const)
    while (room > 0 && k.waiting[kind] > 0 && !(kind === BOMBER && i > 0)) {
      const wide = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 5.5;
      const c: Drone = {
        id: k.next++,
        kind,
        x: gate.x + sx * wide,
        y: 15 + rng.range(-3, 5) + (kind ? 3 : 0),
        z: gate.z + sz * wide,
        vx: (-gate.x / far) * 8,
        vy: 0,
        vz: (-gate.z / far) * 8,
        hp: HP[kind],
        st: 'in',
        at: world.t,
        until: world.t + 30,
        tx: 0,
        ty: 0,
        tz: 0,
        on: 0,
        passes: 0,
        dropAt: 0,
      };
      aimAt(c, c.x * 0.3, kind ? 13 : 11 + rng.range(-2, 3), c.z * 0.3);
      k.list.push(c);
      k.waiting[kind] -= 1;
      room--;
      i++;
    }
  k.gate++;
  k.spawnAt = world.t + (k.n === 1 ? 5 : 2.6);
}

/** Low over somebody's head, or across the middle when nobody is up. */
function overHead(world: World, k: Swarm, rng: Rng, c: Drone): void {
  const all = world.officers.filter(fair);
  const o = all.length ? rng.pick(all) : world.officers[0]!;
  c.passes += 1;
  aimAt(c, o.pos.x + rng.range(-2.6, 2.6), o.pos.y + rng.range(2.7, 4.6), o.pos.z + rng.range(-2.6, 2.6));
  go(c, 'pass', world.t, 7);
}

/** Up on the spot with its light on: this is the one that is about to go for something. */
function pick(world: World, k: Swarm, rng: Rng, c: Drone): void {
  const def = world.incident.swarm!;
  const cops = world.officers.flatMap((o, i) => (fair(o) && world.t - (k.hurtAt[i] ?? -99) > 9 ? [i] : []));
  const other = k.list.some((x) => x !== c && x.on < 0 && (x.st === 'aim' || x.st === 'dive'));
  if (c.kind === RACER && k.n > 1 && cops.length && !other && rng.next() < 0.3) c.on = -1 - rng.pick(cops);
  else {
    // Whatever has been hit least, more or less.
    const least = Math.min(...k.hits);
    c.on = rng.pick(def.targets.map((_, i) => i).filter((i) => k.hits[i]! <= least + 1));
  }
  k.divesAt = world.t + Math.max(0.5, 2.6 - k.n * 0.4) * rng.range(0.7, 1.4);
  go(c, 'aim', world.t, AIM_S);
}

const spot = (world: World, on: number): Vec3 => {
  if (on >= 0) return world.incident.swarm!.targets[on]!.at;
  const o = world.officers[-1 - on] ?? world.officers[0]!;
  return { x: o.pos.x, y: o.pos.y + 1, z: o.pos.z };
};

/** Out past the edge the way it was going, up, and round for another go. */
function outside(c: Drone, rng: Rng, t: number): void {
  const v = Math.hypot(c.vx, c.vz) || 1;
  const a = rng.range(-0.5, 0.5);
  const [ux, uz] = [c.vx / v, c.vz / v];
  const r = rng.range(30, 44);
  aimAt(
    c,
    c.x * 0.3 + (ux * Math.cos(a) - uz * Math.sin(a)) * r,
    rng.range(9, 15),
    c.z * 0.3 + (uz * Math.cos(a) + ux * Math.sin(a)) * r,
  );
  go(c, 'out', t, 4);
}

/** Gone: nothing of it is left in the air. */
function lose(k: Swarm, c: Drone): void {
  k.list.splice(k.list.indexOf(c), 1);
}

function boom(
  world: World,
  k: Swarm,
  c: Drone,
  what: 'generator' | 'chiller' | 'tank' | 'officer' | 'air' | 'ground' | 'scrap',
  target?: string,
): void {
  world.events.push({
    t: world.t,
    type: 'swarmBoom',
    at: { x: cm(c.x), y: cm(c.y), z: cm(c.z) },
    what,
    kind: c.kind,
    hp: k.hp,
    ...(target ? { target } : {}),
  });
}

/** Everybody close to where it went off is knocked flat, and up again in a moment. */
function shake(world: World, k: Swarm, c: Drone, reach: number): void {
  world.officers.forEach((o, i) => {
    if (!o.alive || o.away || o.seated) return;
    const d = Math.hypot(o.pos.x - c.x, o.pos.y + 0.9 - c.y, o.pos.z - c.z);
    if (d > reach || world.t - (k.hurtAt[i] ?? -99) < HURT_GAP) return;
    k.hurtAt[i] = world.t;
    o.hp -= HURT * (1 - (0.5 * d) / reach);
    world.events.push({
      t: world.t,
      type: 'swarmHurt',
      hp: o.hp,
      at: { x: cm(c.x), z: cm(c.z) },
      ...(i > 0 ? { oi: i } : {}),
    });
    const from = { x: c.x, y: c.y, z: c.z };
    if (o.hp <= 0) officerFalls(world, o, from);
    else if (d < reach * 0.75) officerFalls(world, o, from, FLAT_S);
  });
}

/** It got where it was going. */
function land(world: World, k: Swarm, c: Drone): void {
  const def = world.incident.swarm!;
  // Whatever is right there takes it, meant or not.
  let hit = -1;
  let best = c.kind === BOMB ? 3.4 : 2.6;
  def.targets.forEach((t, i) => {
    const d = Math.hypot(t.at.x - c.x, (t.at.y - c.y) * 0.6, t.at.z - c.z);
    if (d < best) [best, hit] = [d, i];
  });
  if (hit >= 0) {
    k.hits[hit]! += 1;
    k.hp = Math.max(0, k.hp - COST[c.kind]!);
  }
  const t = def.targets[hit];
  boom(world, k, c, t ? t.kind : c.on < 0 && c.kind !== BOMB ? 'officer' : 'ground', t?.id);
  if (c.kind !== BOMB) k.left -= 1;
  lose(k, c);
  shake(world, k, c, c.kind === BOSS ? 6 : 2.4);
}

/** Somebody hit one. */
export function hurtDrone(
  world: World,
  id: number,
  dir: { x: number; y: number; z: number },
  p?: Vec3,
  dmg = 1,
  oi = Math.max(0, world.officers.indexOf(world.officer)),
): void {
  const k = world.swarm;
  const c = k?.list.find((x) => x.id === id);
  if (!k || !c) return;
  const was = c.st === 'fall';
  c.hp -= dmg;
  const dead = !was && c.hp <= 0;
  world.events.push({
    t: world.t,
    type: 'swarmHit',
    drone: id,
    kind: c.kind,
    dead,
    p: p ?? { x: c.x, y: c.y, z: c.z },
    dir: { x: dir.x, y: dir.y, z: dir.z },
    ...(oi > 0 ? { oi } : {}),
  });
  c.vx += dir.x * (c.kind === RACER ? 6 : 1.5);
  c.vz += dir.z * (c.kind === RACER ? 6 : 1.5);
  if (!dead) return;
  if (c.kind !== BOMB) {
    k.killed += 1;
    k.killedBy[oi] = (k.killedBy[oi] ?? 0) + 1;
    k.left -= 1;
  }
  // Some go off where they are and take their friends with them; the rest come down in a spin.
  if (c.kind === BOMB || (c.kind !== BOSS && c.id % 3 === 0)) {
    burst(world, k, c, dir, oi);
    return;
  }
  go(c, 'fall', world.t, 12);
  c.vy = Math.min(c.vy, 0) + (c.kind === RACER ? 3 : 0);
}

function burst(world: World, k: Swarm, c: Drone, dir: { x: number; y: number; z: number }, oi: number): void {
  boom(world, k, c, 'air');
  lose(k, c);
  const near = k.list.filter((x) => x.st !== 'fall' && Math.hypot(x.x - c.x, x.y - c.y, x.z - c.z) < BLAST);
  for (const x of near) if (k.list.includes(x)) hurtDrone(world, x.id, dir, undefined, 2, oi);
}

/** The first box of the level this point is in, or just over. */
function under(world: World, c: Drone, room: number): number {
  let top = -99;
  for (const b of world.level.colliders)
    if (
      Math.abs(c.x - b.center.x) < b.half.x + room &&
      Math.abs(c.z - b.center.z) < b.half.z + room &&
      c.y > b.center.y - b.half.y - room
    )
      top = Math.max(top, b.center.y + b.half.y);
  return top;
}

/** One step toward where it is off to. */
function fly(world: World, k: Swarm, c: Drone, speed: number, accel: number): number {
  let [dx, dy, dz] = [c.tx - c.x, c.ty - c.y, c.tz - c.z];
  const d = Math.hypot(dx, dy, dz) || 1;
  [dx, dy, dz] = [dx / d, dy / d, dz / d];
  if (c.st !== 'dive') {
    // They never fly quite straight.
    const s = Math.sin(world.t * (2.6 + (c.id % 5) * 0.4) + c.id * 2.1) * (c.kind ? 0.1 : 0.34);
    [dx, dz] = [dx - dz * s, dz + dx * s];
    dy += Math.sin(world.t * 3.1 + c.id) * 0.08;
    // Over the top of anything in the way.
    const top = under(world, c, 1.4);
    if (c.y < top + 1.2) dy = Math.max(dy, 0.9);
  }
  // Not through each other.
  for (const o of k.list) {
    if (o === c || o.kind === BOMB || o.st === 'fall') continue;
    const [ox, oy, oz] = [c.x - o.x, c.y - o.y, c.z - o.z];
    const gap = Math.hypot(ox, oy, oz);
    const want = 1.2 + DRONE_SIZE[c.kind]! + DRONE_SIZE[o.kind]!;
    if (gap < want && gap > 0.01) {
      const push = (want - gap) / want / gap;
      dx += ox * push;
      dy += oy * push;
      dz += oz * push;
    }
  }
  const v = c.st === 'aim' || c.st === 'hover' ? Math.min(speed, d * 2.5) : speed;
  const [ax, ay, az] = [dx * v - c.vx, dy * v - c.vy, dz * v - c.vz];
  const a = Math.hypot(ax, ay, az) || 1;
  const f = Math.min(1, (accel * DT) / a);
  c.vx += ax * f;
  c.vy += ay * f;
  c.vz += az * f;
  c.x += c.vx * DT;
  c.y += c.vy * DT;
  c.z += c.vz * DT;
  if (c.st !== 'dive') {
    const top = under(world, c, 0.3);
    if (c.y < top + 0.5) c.y = top + 0.5;
    if (c.y < 1.9 && heightAt(world.level, c.x, c.z) === 0) c.y = 1.9;
  }
  return Math.hypot(c.tx - c.x, c.ty - c.y, c.tz - c.z);
}

function think(world: World, k: Swarm, rng: Rng, c: Drone): void {
  const t = world.t;
  const wet = k.deluge ? WET : 1;
  const speed = SPEED[c.kind]! * wet;
  const accel = ACCEL[c.kind]!;
  if (c.st === 'fall' || c.kind === BOMB) {
    c.vy -= G * DT;
    c.x += c.vx * DT;
    c.y += c.vy * DT;
    c.z += c.vz * DT;
    if (c.y > Math.max(under(world, c, 0), heightAt(world.level, c.x, c.z)) + 0.15 && t < c.until) return;
    if (c.kind === BOMB) return land(world, k, c);
    boom(world, k, c, 'scrap');
    lose(k, c);
    if (c.kind === BOSS) shake(world, k, c, 5);
    return;
  }
  if (c.st === 'leave') {
    fly(world, k, c, speed, accel);
    if (t > c.until) lose(k, c);
    return;
  }
  if (c.st === 'in') {
    const slow = k.n === 1 && c.id < 6 && t < k.at + 9 ? FIRST_IN : speed;
    if (fly(world, k, c, slow, accel) > 5) return;
    if (c.kind === RACER) return overHead(world, k, rng, c);
    pick(world, k, rng, c);
    c.dropAt = t + 3;
    return go(c, 'hover', t, c.kind === BOSS ? 44 : 22);
  }
  if (c.st === 'pass') {
    if (fly(world, k, c, speed, accel) > 2.2 && t < c.until) return;
    return outside(c, rng, t);
  }
  if (c.st === 'out') {
    if (fly(world, k, c, speed, accel) > 5 && t < c.until) return;
    if (t >= k.divesAt || c.passes > 4) {
      pick(world, k, rng, c);
      const p = spot(world, c.on);
      const far = Math.hypot(c.x - p.x, c.z - p.z) || 1;
      aimAt(c, p.x + ((c.x - p.x) / far) * 17, Math.max(12, p.y + 7), p.z + ((c.z - p.z) / far) * 17);
      return go(c, 'aim', t, 2.2);
    }
    return overHead(world, k, rng, c);
  }
  if (c.st === 'aim') {
    const near = fly(world, k, c, speed, accel);
    // It has to be there before it starts to hang there.
    if (near > 4 && t < c.until) return;
    if (near <= 4 && c.passes >= 0) {
      c.passes = -1;
      return go(c, 'aim', t, AIM_S);
    }
    if (t < c.until) return;
    const p = spot(world, c.on);
    aimAt(c, p.x, p.y, p.z);
    return go(c, 'dive', t, 5);
  }
  if (c.st === 'hover') {
    const p = spot(world, c.on);
    aimAt(c, p.x, Math.max(11, p.y + 6.5), p.z);
    const near = fly(world, k, c, speed, accel);
    if (t > c.until) {
      aimAt(c, p.x, p.y, p.z);
      return go(c, 'dive', t, 6);
    }
    if (t < c.dropAt || Math.hypot(c.tx - c.x, c.tz - c.z) > 2 || near > 5) return;
    c.dropAt = t + (c.kind === BOSS ? 3.4 : 4.2);
    k.list.push({
      ...c,
      id: k.next++,
      kind: BOMB,
      y: c.y - DRONE_SIZE[c.kind]!,
      vx: 0,
      vy: -1,
      vz: 0,
      hp: 1,
      at: t,
      until: t + 8,
    });
    // On to the next thing.
    const n = world.incident.swarm!.targets.length;
    c.on = Math.floor(rng.next() * n) % n;
    return;
  }
  // Down it goes. It can still follow somebody running, but not in the last moment: stepping aside works.
  const o = c.on < 0 ? world.officers[-1 - c.on] : undefined;
  if (o && fair(o) && Math.hypot(o.pos.x - c.x, o.pos.z - c.z) > 13) {
    const p = spot(world, c.on);
    aimAt(c, p.x, p.y, p.z);
  }
  const near = fly(world, k, c, (c.kind ? speed * 1.8 : DIVE) * wet, c.kind ? 24 : 75);
  const floor = Math.max(under(world, c, 0), heightAt(world.level, c.x, c.z));
  if (near < 1.1 || c.y < floor + 0.35 || t > c.until) land(world, k, c);
}

/** At the ammo crate, and for everybody between waves: full pockets, and a bandage. */
function fill(world: World, k: Swarm, o: Officer, i: number, heal: number): boolean {
  const eq = world.equipment;
  const gun = o.longGun ? freshGun(o.longGun.id, eq) : null;
  const needs = o.mags < eq.pistol.mags || (gun && o.longGun!.spare < gun.spare) || (heal > 0 && o.hp < 100);
  if (!needs) return false;
  o.mags = Math.max(o.mags, eq.pistol.mags);
  if (gun) o.longGun!.spare = Math.max(o.longGun!.spare, gun.spare);
  const sore = heal > 0 && o.hp < 100;
  if (sore) o.hp = Math.min(100, o.hp + heal);
  world.events.push({
    t: world.t,
    type: 'swarmSupply',
    ...(sore ? { heal: true as const } : {}),
    ...(i > 0 ? { oi: i } : {}),
  });
  return true;
}

function arm(world: World, id: LongGunId): void {
  for (const o of world.officers) {
    if (o.ai || o.away) continue;
    o.longGun = freshGun(id, world.equipment);
    if (o.alive) o.weapon = 4;
    o.reloadUntil = 0;
  }
}

/** What the script asked for since the last tick. */
function orders(world: World, k: Swarm): void {
  if (take(world, 'giveRifle')) arm(world, 'rifle');
  if (take(world, 'giveShotgun')) arm(world, 'shotgun');
  if (!k.gens && (has(world, 'gens') || has(world, 'townPower'))) {
    k.gens = true;
    k.hp = Math.min(100, k.hp + (has(world, 'townPower') ? 30 : 15));
  }
  if (k.walkAt === undefined && has(world, 'unplug')) k.walkAt = world.t;
  if (!k.deluge && has(world, 'deluge')) k.deluge = true;
  if (k.deluge && !has(world, 'deluge')) delete k.deluge;
}

/** Half of them forget what they were doing. */
function unplug(world: World, k: Swarm): void {
  k.unplug = true;
  const some = k.list.filter((c) => c.kind === RACER && c.st !== 'fall');
  const gone = Math.ceil(k.waiting[0] / 2);
  k.waiting[0] -= gone;
  k.left -= gone + some.length;
  for (const c of some) {
    go(c, 'fall', world.t, 12);
    c.vy = 2 + (c.id % 3);
  }
  world.events.push({ t: world.t, type: 'swarmUnplug', n: some.length + gone });
}

export function updateSwarm(world: World): void {
  const k = world.swarm;
  const def = world.incident.swarm;
  if (!k || !def) return;
  const t = world.t;
  const rng = createRng(0);
  rng.setState(k.rng);
  orders(world, k);
  const next = (phase: Swarm['phase']) => {
    k.phase = phase;
    k.at = t;
  };
  if (k.phase === 'open' && t >= def.open) {
    next('talk');
    raise(world, 'arrived');
  } else if (k.phase === 'talk' || k.phase === 'break') {
    if (take(world, 'ready') || t - k.at > (k.phase === 'talk' ? TALK_S : BREAK_S)) startWave(world, k);
  } else if (k.phase === 'wave') {
    if (k.walkAt !== undefined && !k.unplug && k.n === k.of && t > Math.max(k.walkAt, k.at) + WALK_S)
      unplug(world, k);
    spawn(world, k, rng);
  }
  for (const c of [...k.list]) if (k.list.includes(c)) think(world, k, rng, c);
  const crate = pointAt(world, 'ammoCrate');
  if (crate && k.phase !== 'open')
    world.officers.forEach((o, i) => {
      if (!fair(o) || t < (k.supplyAt[i] ?? 0)) return;
      if (Math.hypot(o.pos.x - crate.x, o.pos.z - crate.z) > CRATE_REACH) return;
      if (fill(world, k, o, i, 6)) k.supplyAt[i] = t + 1.2;
    });
  if (k.phase === 'wave' && k.hp <= 0) {
    next('down');
    take(world, 'swarmOn');
    for (const c of k.list) {
      if (c.st === 'fall' || c.kind === BOMB) continue;
      // They got what they came for.
      aimAt(c, c.x * 5, 40, c.z * 5 - 60);
      go(c, 'leave', t, 7);
    }
    raise(world, 'dataDown');
    world.events.push({ t, type: 'swarmEnd', held: false, killed: k.killed, hp: 0 });
  } else if (k.phase === 'wave' && k.left <= 0 && !k.list.some((c) => c.kind === BOMB)) {
    take(world, 'swarmOn');
    take(world, 'deluge');
    // Said after the wave had already come by itself: it must not start the next one too.
    take(world, 'ready');
    delete k.deluge;
    k.hp = Math.min(100, k.hp + MEND);
    raise(world, `clear${k.n}`);
    world.events.push({ t, type: 'swarmClear', n: k.n });
    world.officers.forEach((o, i) => fair(o) && fill(world, k, o, i, 35));
    const over = k.n >= k.of;
    next(over ? 'done' : 'break');
    if (over) {
      raise(world, 'swarmDone');
      world.events.push({ t, type: 'swarmEnd', held: true, killed: k.killed, hp: k.hp });
    }
  }
  k.rng = rng.state();
}

export const swarmHash = (k: Swarm): (string | number)[] => [
  k.rng,
  k.phase,
  k.n,
  k.left,
  k.hp,
  k.killed,
  ...k.list.flatMap((c) => [c.id, c.st, c.x, c.y, c.z, c.hp]),
];

/** Each drone in the picture: id, kind, x, y, z, its speed three ways, what it is doing, and what it is after. */
export const SWARM_STRIDE = 10;
export type SwarmFrame = {
  phase: Swarm['phase'];
  at: number;
  n: number;
  of: number;
  left: number;
  hp: number;
  hits: number[];
  list: number[];
  /** Generators running, water on, unplugged. */
  gens?: true;
  deluge?: true;
  unplug?: true;
};
export function swarmFrame(k: Swarm): SwarmFrame {
  return {
    phase: k.phase,
    at: k.at,
    n: k.n,
    of: k.of,
    left: k.left,
    hp: k.hp,
    hits: [...k.hits],
    list: k.list.flatMap((c) => [
      c.id,
      c.kind,
      cm(c.x),
      cm(c.y),
      cm(c.z),
      cm(c.vx),
      cm(c.vy),
      cm(c.vz),
      DRONE_STATES.indexOf(c.st),
      c.on,
    ]),
    ...(k.gens ? { gens: true as const } : {}),
    ...(k.deluge ? { deluge: true as const } : {}),
    ...(k.unplug ? { unplug: true as const } : {}),
  };
}

/** Between two frames: everything that is in both glides from one to the other. */
export function swarmBetween(a: SwarmFrame, b: SwarmFrame | undefined, u: number): SwarmFrame {
  if (!b || u <= 0 || !a.list.length) return a;
  const list = a.list.slice();
  const N = SWARM_STRIDE;
  for (let i = 0, j = 0; i < list.length; i += N) {
    while (j < b.list.length && b.list[j]! < list[i]!) j += N;
    if (b.list[j] !== list[i]) continue;
    for (let q = 2; q < 8; q++) list[i + q]! += (b.list[j + q]! - a.list[i + q]!) * u;
  }
  return { ...a, list };
}
