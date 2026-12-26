import type { Vec3 } from '@ci/shared';
import { bowlOver, onFoot, reel, startle, type OnFoot } from './carHit';
import { alive, hurtCritter } from './critters';
import { ahead, standable, towards, wayTo } from './emsCrew';
import { burning, douse, sprout, tamed, type Fire } from './fires';
import { groundBurns, solids, walled, type Fuel } from './fuel';
import { hurtDog } from './k9Hurt';
import { findPath } from './nav';
import { createRng, type Rng } from './rng';
import { DT, type World } from './types';
import { aimJet, jetAt, jetTime, type Jet } from './water';

/**
 * How each fire spreads, and the stuff a crew leaves about (Eric, Dec 24: "mix all three", of each). What is
 * burning says which it is: a pump lights the ground round it and grass burns outward in a ring, a car
 * loses its tyres, alight, and they roll off through whoever is there, and everything else spits embers that
 * light what they land on, hats included. All of it on top of the line that runs at the truck
 * (`fireLines.ts`), and all of it with dice of its own, so nothing else in the call moves over because of it.
 * Foam and the blanket are here too; who holds what is in `fireCrew.ts`.
 */
export type Spread = 'wall' | 'tyres' | 'embers';
export type Cell = { x: number; z: number; at: number; next: number; of: number; wet?: true };
export type Tyre = {
  x: number;
  z: number;
  yaw: number;
  roll: number;
  speed: number;
  from: number;
  /** When it next leaves something burning behind it, and the fire it came off. */
  drop: number;
  of: number;
  /** Who it has been through already. */
  hit: string[];
};
export type Sheet = {
  x: number;
  z: number;
  yaw: number;
  /** How high they have it, how flat it lies (0 to 1) and how far they have it open (0 to 1). */
  y: number;
  down: number;
  open: number;
  phase: 'go' | 'over' | 'stomp' | 'up';
  since: number;
  fire: number;
  /** The way there. */
  path: Vec3[];
};
export type FireWays = {
  rng: number;
  /** Ground that is burning (or has), by square. */
  cells: Record<string, Cell>;
  embers: (Jet & { from: number; t: number; of: number })[];
  /** Somebody with their hat alight, and until when. */
  hats: { id: string; until: number }[];
  tyres: Tyre[];
  /** Bits that burn where they fell for a few seconds and are gone. */
  trail: { x: number; z: number; at: number }[];
  /** When each fire next lets go of something, and how many tyres it has left. */
  next: Record<number, number>;
  left: Record<number, number>;
  /** Not knocked over again by any of this before then, by id. */
  spare: Record<string, number>;
  foam: { x: number; z: number; r: number; at: number }[];
  sheet?: Sheet;
};
export const waysOf = (world: World): FireWays =>
  (world.fireWays ??= {
    rng: (world.seed ^ 0x3f1e7a1d) >>> 0,
    cells: {},
    embers: [],
    hats: [],
    tyres: [],
    trail: [],
    next: {},
    left: {},
    spare: {},
    foam: [],
  });
/** Rolls the fires' own dice. */
export function dice<T>(world: World, roll: (rng: Rng) => T): T {
  const w = waysOf(world);
  const rng = createRng(w.rng);
  const out = roll(rng);
  w.rng = rng.state();
  return out;
}

const SPIT: readonly (Fuel | 'ground' | 'piece')[] = ['bin', 'tree', 'wood', 'stove', 'soft'];
/** What this one does. A scene's own fire does nothing of its own: that is the scene's to tell. */
export function spreadOf(world: World, f: Fire): Spread | null {
  if (f.piece || f.on) return null;
  if (f.cause === 'car') return 'tyres';
  if (f.cause === 'pump') return 'wall';
  if (f.cause === 'ground') return groundBurns(world, f) ? 'wall' : null;
  return SPIT.includes(f.cause) ? 'embers' : null;
}

export const CELL = 0.62;
/** How long a square burns (s), how many burn at once, and how many ever do. */
const CELL_BURN = 6;
const CELLS_LIT = 100;
const CELLS_EVER = 240;
/** A burning pump leaves petrol this far round it; grass carries fire this far from where it caught (m). */
const POOL = 3.7;
const GRASS = 6.5;
const TRAIL_S = 5.5;
const TYRES = 4;
const TYRE_V = 5.4;
export const TYRE_R = 0.385;
/** From this fast it takes their legs; slower they hop out of the way. */
const BOWLS = 2.4;
const SPARE_S = 8;

/** Clear floor: nothing standing there, and no car parked on it. */
export function clear(world: World, p: { x: number; z: number }, room = 0.3): boolean {
  if (!standable(world, { x: p.x, y: 0, z: p.z })) return false;
  return !world.cars.some((c) => {
    const [s, k] = [Math.sin(c.yaw), Math.cos(c.yaw)];
    const [dx, dz] = [p.x - c.pos.x, p.z - c.pos.z];
    const half = c.half ?? { x: 0.95, z: 2.35 };
    return Math.abs(dx * k - dz * s) < half.x + room && Math.abs(dx * s + dz * k) < half.z + room;
  });
}

export function updateWays(world: World): void {
  const live = (world.fires ?? []).filter((f) => burning(f) && spreadOf(world, f));
  if (!world.fireWays && !live.length) return;
  const w = waysOf(world);
  const keen = live.filter((f) => world.t - f.litAt > 2.5 && f.heat > 0.4 && !tamed(world, f));
  dice(world, (rng) => {
    carpet(world, w, keen, rng);
    embers(world, w, keen, rng);
    tyres(world, w, keen, rng);
    slips(world, w, rng);
  });
  w.trail = w.trail.filter((b) => world.t - b.at < TRAIL_S);
  const c = world.fireCrew;
  const on = c?.phase === 'work' || c?.phase === 'soak';
  // It goes down by itself once nobody is adding to it.
  if (!on) for (const f of w.foam) if (world.t - f.at > 6) f.r -= DT * 0.11;
  w.foam = w.foam.filter((f) => f.r > 0.12);
  if (live.length || on || w.sheet || w.foam.length || w.tyres.length || w.embers.length) return;
  if (w.trail.length || w.hats.length || Object.values(w.cells).some((x) => lit(world, x))) return;
  delete world.fireWays;
}

// ---------------------------------------------------------------- a wall of flame

const lit = (world: World, c: Cell): boolean => !c.wet && world.t - c.at < CELL_BURN;

function carpet(world: World, w: FireWays, keen: Fire[], rng: Rng): void {
  const all = Object.values(w.cells);
  const from = keen.filter((f) => spreadOf(world, f) === 'wall');
  if (!from.length && !all.length) return;
  let burningNow = all.filter((c) => lit(world, c)).length;
  let ever = all.length;
  const catchFire = (f: Fire, x: number, z: number, by: { x: number; z: number }) => {
    const [i, j] = [Math.round(x / CELL), Math.round(z / CELL)];
    const k = `${i},${j}`;
    if (w.cells[k] || burningNow >= CELLS_LIT || ever >= CELLS_EVER) return;
    const p = { x: i * CELL, z: j * CELL };
    const grass = groundBurns(world, p);
    const d = Math.hypot(p.x - f.x, p.z - f.z);
    // Petrol runs further one way than another.
    const pool = f.cause === 'pump' ? POOL + Math.sin(Math.atan2(p.x - f.x, p.z - f.z) * 3 + f.id) * 0.7 : 0;
    if (d > pool && !(grass && d < Math.min(GRASS, 1.6 + f.size * 3.4))) return;
    if (!standable(world, { ...p, y: 0 }) || walled(world, by, p, 0.4)) return;
    w.cells[k] = {
      x: p.x + rng.range(-0.16, 0.16),
      z: p.z + rng.range(-0.16, 0.16),
      at: world.t,
      next: world.t + rng.range(0.9, 2.7),
      of: f.id,
    };
    burningNow++;
    ever++;
  };
  for (const f of from)
    if (world.t - f.litAt < 7 || rng.next() < 0.004)
      for (let a = 0; a < 6.3; a += 0.7)
        catchFire(f, f.x + Math.sin(a) * f.size * 0.9, f.z + Math.cos(a) * f.size * 0.9, f);
  for (const c of all) {
    if (c.wet || c.next < 0 || world.t < c.next) continue;
    c.next = -1;
    const f = from.find((x) => x.id === c.of);
    if (!f) continue;
    for (const [dx, dz] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const)
      if (rng.next() < 0.86) catchFire(f, c.x + dx * CELL, c.z + dz * CELL, c);
  }
}

/** The nearest bit of burning ground to somebody with a hose, that he can see. */
export function edgeOf(world: World, p: Vec3): Vec3 | undefined {
  let best: { x: number; z: number; d: number } | undefined;
  for (const c of Object.values(world.fireWays?.cells ?? {})) {
    const d = Math.hypot(c.x - p.x, c.z - p.z);
    if (lit(world, c) && d > 1.4 && d < 11 && (!best || d < best.d)) best = { x: c.x, z: c.z, d };
  }
  return best && !walled(world, p, best, 0.9) ? { x: best.x, y: 0, z: best.z } : undefined;
}

// ---------------------------------------------------------------- embers

const indoors = (f: Fire): boolean => f.cause === 'stove' || f.cause === 'soft';

function embers(world: World, w: FireWays, keen: Fire[], rng: Rng): void {
  for (const f of keen) {
    if (spreadOf(world, f) !== 'embers' || world.t < (w.next[f.id] ??= world.t + rng.range(0.3, 2))) continue;
    w.next[f.id] = world.t + rng.range(1.3, 2.9);
    const reach: [number, number] = indoors(f) ? [1.6, 3.2] : [2.8, 7];
    const near = onFoot(world).filter((p) => {
      const d = Math.hypot(p.pos.x - f.x, p.pos.z - f.z);
      return d > 1.2 && d < reach[1] && !walled(world, f, p.pos);
    });
    const crew = near.filter((p) => p.kind === 'fire');
    const luck = rng.next();
    const at =
      luck < 0.3 && crew.length ? rng.pick(crew) : luck < 0.38 && near.length ? rng.pick(near) : null;
    for (let n = 0; n < 8; n++) {
      const to =
        at && n === 0
          ? { ...at.pos, y: 1.3 }
          : ahead({ x: f.x, y: 0, z: f.z }, rng.range(0, 6.28), rng.range(...reach));
      if ((n || !at) && (!standable(world, { ...to, y: 0 }) || walled(world, f, to))) continue;
      const from = { x: f.x, y: Math.max(0.6, f.y) + 0.5, z: f.z };
      const d = Math.hypot(to.x - f.x, to.z - f.z);
      // Under the ceiling, or well up into the sky.
      const j = aimJet(from, to, Math.sqrt(9.8 * d) * (indoors(f) ? 1.02 : rng.range(1.08, 1.2)) + 0.3, true);
      w.embers.push({ ...j, from: world.t, t: jetTime(j, to.y), of: f.id });
      break;
    }
  }
  if (w.embers.length) {
    const people = onFoot(world);
    w.embers = w.embers.filter((e) => {
      if (world.t - e.from < e.t) return true;
      land(world, w, e, people, rng);
      return false;
    });
  }
  w.hats = w.hats.filter((h) => world.t < h.until);
}

function land(world: World, w: FireWays, e: FireWays['embers'][number], people: OnFoot[], rng: Rng): void {
  const p = jetAt(e, e.t);
  const who = people.find((q) => Math.hypot(q.pos.x - p.x, q.pos.z - p.z) < 0.6);
  if (who) {
    if (w.hats.some((h) => h.id === who.id)) return;
    // One of theirs goes round in circles with it (`fireCrew.ts`). Anybody else beats it out on the spot.
    w.hats.push({ id: who.id, until: world.t + (who.kind === 'fire' ? 4.5 : 1.7) });
    if (who.kind === 'fire') return;
    const way = rng.range(0, 6.28);
    reel(world, who.id, { x: Math.sin(way), z: Math.cos(way) }, 1.2, 1.5);
    startle(world, who);
    return;
  }
  const f = world.fires?.find((x) => x.id === e.of);
  if (f && burning(f) && !tamed(world, f) && groundBurns(world, p))
    if (sprout(world, f, { x: p.x, y: 0, z: p.z, size: rng.range(0.42, 0.62), cause: 'ground' })) return;
  // Nothing here for it: it burns a few seconds where it fell.
  for (let n = 0; n < 3; n++)
    w.trail.push({ x: p.x + rng.range(-0.2, 0.2), z: p.z + rng.range(-0.2, 0.2), at: world.t });
}

// ---------------------------------------------------------------- tyres

function tyres(world: World, w: FireWays, keen: Fire[], rng: Rng): void {
  for (const f of keen) {
    if (spreadOf(world, f) !== 'tyres') continue;
    const next = (w.next[f.id] ??= world.t + rng.range(1.5, 4));
    const left = (w.left[f.id] ??= TYRES);
    if (world.t < next || !left) continue;
    // The last ones wait for somebody to bowl over.
    const people = onFoot(world).filter((p) => {
      const d = Math.hypot(p.pos.x - f.x, p.pos.z - f.z);
      return d > 2.2 && d < 11 && !walled(world, f, p.pos);
    });
    if (left < TYRES && !people.length) continue;
    const off = roll(world, f, people, rng);
    w.next[f.id] = world.t + (off ? rng.range(4, 7.5) : 1);
    if (!off) continue;
    w.left[f.id] = left - 1;
    w.tyres.push(off);
  }
  if (!w.tyres.length) return;
  const people = onFoot(world);
  w.tyres = w.tyres.filter((o) => rolls(world, w, o, people, rng));
}

/** One comes off, at somebody if it can. Null when it is hemmed in. */
function roll(world: World, f: Fire, people: OnFoot[], rng: Rng): Tyre | null {
  const c = { x: f.x, y: 0, z: f.z };
  for (let n = 0; n < 10; n++) {
    const yaw =
      n < 5 && people.length ? towards(c, rng.pick(people).pos) + rng.range(-0.08, 0.08) : rng.range(0, 6.28);
    // From the first clear ground outside the car.
    for (let d = 0.8; d < 3.6; d += 0.2) {
      const p = ahead(c, yaw, d);
      if (!clear(world, p, 0.1)) continue;
      if (walled(world, c, p, 0.3) || !clear(world, ahead(p, yaw, 1.2), 0.1)) break;
      return { x: p.x, z: p.z, yaw, roll: 0, speed: TYRE_V, from: world.t, drop: 0, of: f.id, hit: [] };
    }
  }
  return null;
}

function rolls(world: World, w: FireWays, o: Tyre, people: OnFoot[], rng: Rng): boolean {
  const age = world.t - o.from;
  o.speed = Math.max(0, o.speed - DT * 0.85);
  // It wobbles, and curls round as it slows down.
  o.yaw += (Math.sin(age * 5) * 0.32 + age * 0.12) * DT;
  const p = ahead({ x: o.x, y: 0, z: o.z }, o.yaw, o.speed * DT);
  // Off a wall or somebody's bumper, and away again.
  if (!clear(world, p, 0.1)) {
    o.yaw += Math.PI * rng.range(0.65, 1);
    o.speed *= 0.75;
  } else {
    o.x = p.x;
    o.z = p.z;
  }
  o.roll += (o.speed * DT) / TYRE_R;
  if (world.t >= o.drop) {
    o.drop = world.t + 0.42 / Math.max(1, o.speed);
    w.trail.push({ x: o.x, z: o.z, at: world.t });
  }
  const dir = { x: Math.sin(o.yaw), z: Math.cos(o.yaw) };
  if (o.speed > 0.7) {
    for (const q of people) {
      if (o.hit.includes(q.id) || Math.hypot(q.pos.x - o.x, q.pos.z - o.z) > 0.6) continue;
      o.hit.push(q.id);
      if (o.speed < BOWLS || (w.spare[q.id] ?? 0) > world.t) {
        reel(world, q.id, dir, 1.6);
        startle(world, q);
        continue;
      }
      w.spare[q.id] = world.t + SPARE_S;
      bowlOver(world, q, dir, o.speed + 0.6, 'tyre');
      o.speed *= 0.85;
      o.yaw += rng.range(-0.5, 0.5);
    }
    animals(world, o, dir);
  }
  if (o.speed > 0.15) return true;
  // It falls over and burns where it lies.
  const f = world.fires?.find((x) => x.id === o.of);
  if (f && !tamed(world, f)) sprout(world, f, { x: o.x, y: 0, z: o.z, size: 0.5, cause: 'ground' });
  return false;
}

/** The dog and the raccoons go flying as well, and get up again. */
function animals(world: World, o: Tyre, dir: { x: number; z: number }): void {
  const way = { x: dir.x, y: 0.4, z: dir.z };
  for (const c of world.critters?.list ?? []) {
    const id = `critter:${c.id}`;
    if (!alive(c) || o.hit.includes(id) || Math.hypot(c.x - o.x, c.z - o.z) > 0.55) continue;
    o.hit.push(id);
    hurtCritter(world, c.id, 'punch', way, undefined, 0);
  }
  const k = world.k9;
  if (!k || k.down || k.phase === 'waiting' || k.phase === 'gone' || o.hit.includes('k9')) return;
  if (Math.hypot(k.dog.pos.x - o.x, k.dog.pos.z - o.z) > 0.6) return;
  o.hit.push('k9');
  hurtDog(world, 'punch', 'body', way, undefined, 'driver', 2);
}

// ---------------------------------------------------------------- water on it

export function douseWays(world: World, x: number, z: number, r = 1.05): void {
  const w = world.fireWays;
  if (!w) return;
  for (const c of Object.values(w.cells)) if (Math.hypot(c.x - x, c.z - z) < r) c.wet = true;
  w.trail = w.trail.filter((b) => Math.hypot(b.x - x, b.z - z) > r * 0.7);
}

// ---------------------------------------------------------------- foam

const FOAM = 70;
/** Foam landing: it piles up, slides outward, and what is under it goes out. Never through a wall. */
export function foamAt(world: World, x: number, z: number): void {
  const w = waysOf(world);
  const best = w.foam.find((f) => Math.hypot(f.x - x, f.z - z) < 0.75);
  if (!best) {
    if (w.foam.length < FOAM && standable(world, { x, y: 0, z })) w.foam.push({ x, z, r: 0.35, at: world.t });
    return;
  }
  best.at = world.t;
  best.r = Math.min(1.35, best.r + DT * 2.6);
  if (best.r < 0.95 || w.foam.length >= FOAM) return;
  dice(world, (rng) => {
    if (rng.next() > 0.35) return;
    const p = ahead({ x: best.x, y: 0, z: best.z }, rng.range(0, 6.28), 0.95);
    if (!standable(world, p) || walled(world, best, p, 0.3)) return;
    if (!w.foam.some((f) => Math.hypot(f.x - p.x, f.z - p.z) < 0.7))
      w.foam.push({ x: p.x, z: p.z, r: 0.35, at: world.t });
  });
}

/** Anybody running through it: feet out in front, flat on their back. */
function slips(world: World, w: FireWays, rng: Rng): void {
  if (!w.foam.length) return;
  for (const p of onFoot(world)) {
    const g = world.going?.[p.id];
    const v = g ? Math.hypot(g.vx, g.vz) : 0;
    if (v < 2 || (w.spare[p.id] ?? 0) > world.t) continue;
    if (!w.foam.some((f) => f.r > 0.6 && Math.hypot(f.x - p.pos.x, f.z - p.pos.z) < f.r * 0.8)) continue;
    if (rng.next() > 0.9 * DT) continue;
    w.spare[p.id] = world.t + SPARE_S;
    bowlOver(world, p, { x: g!.vx / v, z: g!.vz / v }, 4.4, 'foam');
  }
}

// ---------------------------------------------------------------- the picnic blanket

/** Which of them has a hold of it, and the bit of it each has. */
export const BLANKET_MEN = [1, 2, 3, 4, 6, 7];
export const SHEET_HALF = 2.1;
const CORNERS = [
  [-1, 1],
  [0, 1],
  [1, 1],
  [1, -1],
  [0, -1],
  [-1, -1],
] as const;
export const wideOf = (s: { open: number }): number => SHEET_HALF * (0.32 + 0.68 * s.open);
export const cornerOf = (
  s: { x: number; z: number; yaw: number; open: number },
  n: number,
  out = 1,
): Vec3 => {
  const [a, b] = CORNERS[n]!;
  const [sn, cs] = [Math.sin(s.yaw), Math.cos(s.yaw)];
  const [u, v] = [a * wideOf(s) * out, b * wideOf(s) * out];
  return { x: s.x + u * cs + v * sn, y: 0, z: s.z - u * sn + v * cs };
};

/** Room to lay it out flat over this one, coming at it along `yaw`, with somebody on every corner. */
function lies(world: World, f: Fire, yaw: number): boolean {
  const lain = { x: f.x, z: f.z, yaw, open: 1 };
  return CORNERS.every((_, n) => {
    const p = cornerOf(lain, n);
    return clear(world, p) && !walled(world, f, p);
  });
}

/**
 * The way to carry it from where they are to over the fire: folded, round whatever is parked there, to a few
 * metres off, and the last of it straight and wide open. Null when it would never fit over this one.
 */
export function sheetWay(world: World, from: { x: number; z: number }, f: Fire): Vec3[] | null {
  if (f.size > 1.05 || f.y > 0.95 || indoors(f)) return null;
  const at = { x: f.x, y: 0, z: f.z };
  const a = { x: from.x, y: 0, z: from.z };
  // Nothing tall under it: a tree, a wall.
  const tall = solids(world).some(
    (b) =>
      Math.abs(b.center.x - f.x) < SHEET_HALF * 0.75 + b.half.x &&
      Math.abs(b.center.z - f.z) < SHEET_HALF * 0.75 + b.half.z &&
      b.center.y - b.half.y < 1.4 &&
      b.center.y + b.half.y > 1.3,
  );
  if (tall) return null;
  const home = towards(at, a);
  for (const off of [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9, 2.6, -2.6, 3.1]) {
    const p = ahead(at, home + off, 4.6);
    if (!clear(world, p, 0.7) || walled(world, p, f)) continue;
    const yaw = towards(p, at);
    const open = [3.9, 3.2, 2.5].every((d) =>
      [-1.2, 0, 1.2].every((k) =>
        clear(world, ahead(ahead(at, yaw + Math.PI, d), yaw + Math.PI / 2, k), 0.1),
      ),
    );
    if (!open || !lies(world, f, yaw)) continue;
    if (Math.hypot(p.x - a.x, p.z - a.z) < 1) return [p, at];
    if (!findPath(world.level, a, p)) continue;
    return [...wayTo(world, a, p), p, at];
  }
  return null;
}

/** Carries it, drops it, and has them jump on it. False when there is nothing left it would fit over. */
export function updateSheet(
  world: World,
  base: Vec3,
  live: Fire[],
  ready: boolean,
  thrown: (from: Vec3) => void,
): boolean {
  const w = waysOf(world);
  const s = (w.sheet ??= {
    x: base.x,
    z: base.z,
    yaw: 0,
    y: 1,
    down: 0,
    open: 0,
    phase: 'go',
    since: world.t,
    fire: -1,
    path: [],
  });
  const f = live.find((x) => x.id === s.fire);
  const go = (p: Sheet['phase']) => {
    s.phase = p;
    s.since = world.t;
  };
  const age = world.t - s.since;
  if (s.phase === 'go') {
    s.y += (1 - s.y) * 0.06;
    s.down = Math.max(0, s.down - DT * 3);
    if (!ready || !live.length) return true;
    if (!f) {
      const near = [...live].sort(
        (a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z),
      );
      for (const next of near) {
        const way = sheetWay(world, s, next);
        if (!way) continue;
        s.fire = next.id;
        s.path = way;
        return true;
      }
      return false;
    }
    const to = s.path[0] ?? { x: f.x, y: 0, z: f.z };
    const d = Math.hypot(to.x - s.x, to.z - s.z);
    const last = s.path.length <= 1;
    const yaw = Math.atan2(to.x - s.x, to.z - s.z);
    if (d > (last ? 1.5 : 0.3)) s.yaw += Math.atan2(Math.sin(yaw - s.yaw), Math.cos(yaw - s.yaw)) * 0.1;
    // They stop to get it open, and then it is up over their heads and in.
    s.open = last ? Math.min(1, s.open + DT * 1.1) : Math.max(0, s.open - DT * 1.5);
    if (last && s.open < 0.75) return true;
    if (last) s.y += (1.75 - s.y) * 0.1;
    const step = (last ? 2.7 : 3.5) * DT;
    if (d > step) {
      s.x += ((to.x - s.x) / d) * step;
      s.z += ((to.z - s.z) / d) * step;
      return true;
    }
    s.x = to.x;
    s.z = to.z;
    if (!last) s.path.shift();
    else if (s.open >= 1) go('over');
  } else if (s.phase === 'over') {
    s.y += (0.2 - s.y) * 0.12;
    s.down = Math.min(1, s.down + DT * 2.4);
    if (age > 0.6) go('stomp');
  } else if (s.phase === 'stomp') {
    s.down = 1;
    douseWays(world, s.x, s.z, SHEET_HALF);
    if (!f) {
      // Out, and they are still at it. For ever, if it was the last one.
      if (live.length) go('go');
      return true;
    }
    f.steam = 0.6;
    f.heat = Math.max(0.03, f.heat - DT * 0.2);
    // Once, it throws the lot of them off.
    if (!f.flared && age > 1.8) {
      f.flared = true;
      f.heat = 1.4;
      thrown({ x: s.x, y: 0, z: s.z });
      s.y = 2.6;
      go('up');
    } else if (age > 3.4) douse(world, f.x, f.z, 9);
  } else {
    // Sailing back down.
    s.down = 0;
    s.y += (0.25 - s.y) * 0.025;
    if (age > 3.4) go('go');
  }
  return true;
}

// ---------------------------------------------------------------- the picture

const sheetNow = ({ x, z, yaw, y, down, open, phase }: Sheet) => ({ x, z, yaw, y, down, open, phase });
const r2 = (v: number) => Math.round(v * 100) / 100;
export function waysFrame(world: World) {
  const w = world.fireWays!;
  const t = world.t;
  const bits: number[] = [];
  for (const c of Object.values(w.cells)) {
    if (!lit(world, c)) continue;
    const age = t - c.at;
    const h = (age < 1.4 ? 1.15 : 0.75) * Math.min(1, 0.2 + age / 0.4) * Math.min(1, (CELL_BURN - age) / 1.6);
    bits.push(r2(c.x), r2(c.z), r2(h));
  }
  for (const b of w.trail) bits.push(r2(b.x), r2(b.z), r2(0.75 * Math.min(1, (TRAIL_S - (t - b.at)) / 2)));
  const people = w.hats.length ? onFoot(world) : [];
  return {
    bits,
    embers: w.embers.map((e) => {
      const p = jetAt(e, t - e.from);
      return { x: r2(p.x), y: r2(p.y), z: r2(p.z), n: Math.round(e.from * 30) };
    }),
    hats: w.hats.flatMap((h) => {
      const p = people.find((q) => q.id === h.id);
      return p ? [{ id: h.id, x: r2(p.pos.x), z: r2(p.pos.z) }] : [];
    }),
    tyres: w.tyres.map((o) => ({
      x: r2(o.x),
      z: r2(o.z),
      yaw: r2(o.yaw),
      roll: r2(o.roll),
      speed: r2(o.speed),
      n: Math.round(o.from * 30),
    })),
    foam: w.foam.flatMap((f) => [r2(f.x), r2(f.z), r2(f.r)]),
    ...(w.sheet ? { sheet: sheetNow(w.sheet) } : {}),
    ...(world.fireCrew?.fight === 'foam' ? { foamy: true as const } : {}),
  };
}
export type WaysFrame = ReturnType<typeof waysFrame>;

/** For the check that every co-op player has the same fire. */
export const waysHash = (w: FireWays): number[] => [
  w.rng,
  Object.keys(w.cells).length,
  ...w.tyres.flatMap((o) => [o.x, o.z]),
  ...w.embers.map((e) => e.t),
  ...w.foam.map((f) => f.r),
  w.sheet?.x ?? -1,
  w.sheet?.down ?? -1,
];
