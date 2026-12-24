import type { Vec3 } from '@ci/shared';
import { ahead, standable } from './emsCrew';
import { BIT, douseLines, lay, updateLines } from './fireLines';
import { FUEL_SIZE, fuelOf, groundBurns, seatOn, solids, walled, type Fuel } from './fuel';
import { douseWays, updateWays } from './fireWays';
import { findPath } from './nav';
import { pointInBox } from './raycastTags';
import { DT, type World } from './types';

/**
 * Fires: anything in a call that is alight. Shooting (or tasing) a petrol pump sets it off, a parked car
 * goes up after a few rounds, a bin or a cooker after two; a scene's own `groundFire` counts as one too, so the
 * fire department (`fireCrew.ts`) comes to every kind. A fire catches, burns until water puts it out,
 * and then smokes for a good while. Left alone it spreads, but only to
 * what would burn (`fuel.ts`), running there in a line of flame if there is a gap (`fireLines.ts`), and what
 * has been put out beside it can catch again. It is all in the world, so co-op players see the same fire.
 */
export type Fire = {
  id: number;
  x: number;
  y: number;
  z: number;
  /** How far across what is burning is (metres, middle to edge). */
  size: number;
  /** 0 out, 1 burning well, above that a flare-up. */
  heat: number;
  /** Water turning to steam on it just now, 0 to 1. */
  steam: number;
  litAt: number;
  outAt?: number;
  cause: Fuel | 'ground' | 'piece';
  /** The scene's piece this is (it draws its own flames, and the script puts it out). */
  piece?: string;
  /** It has had its one flare-up. */
  flared?: true;
  /** The fire department has been told. */
  called?: true;
  /** The fire this one crept from (the first of them all). */
  root?: number;
  /** When it next tries to spread. */
  creepAt?: number;
  /** What it is burning on, when that can drive away: a car's id. */
  on?: string;
};
/** What the fires keep an eye on: events read so far, and rounds taken by each thing that can burn. */
export type FireWatch = {
  seen: number;
  hits: Record<string, number>;
  next: number;
  born?: Record<number, number>;
  /** What each line of fire is going to light, by the line's id. */
  wants?: Record<number, Pick<Fire, 'x' | 'y' | 'z' | 'size' | 'cause'>>;
};

/** Rounds it takes: a pump goes at once. */
export const TO_LIGHT: Partial<Record<Fuel, number>> = { pump: 1, car: 5, bin: 2, stove: 2 };
/** Two fires nearer than this are one. */
const SAME = 2.2;
const MAX_FIRES = 8;
/** As many as this burn at once from one start, and as many as this ever do. */
const AT_ONCE = 5;
const EVER = 11;
/** It creeps no further than this from where it started (metres). */
const CREEP_REACH = 9;
/** Heat alone sets off what is this near; further than that it has to run there. */
const HEAT_REACH = 1.7;
const LINE_REACH = 6;
/** Further than this and it would burn out on the way (metres). */
const LONGEST = 26;
/** Heat it gets back every second that nobody has water on it. */
const REGROW = 0.05;
/** How long to burn up from nothing (s). */
const CATCH_S = 2.5;
/** A taser's wires this near a pump are near enough for the fumes. */
const FUMES = 1.1;

/** The smoke rolls out this fast, hangs this long once the fire is out, and takes this long to thin. */
const ROLL_S = 14;
const HANG_S = 34;
export const THIN_S = 14;

/**
 * How far the smoke of a fire reaches along the ground (metres), 0 when there is none left: out over the
 * road while it burns, and half as far again over everybody once they have drowned it. The rules (who
 * coughs) and the picture both ask this, so whoever looks like they are in it is in it.
 */
export function smokeReach(size: number, age: number, out?: number): number {
  const before = (5.5 + size * 2.8) * Math.min(1, (age - (out ?? 0)) / ROLL_S);
  if (out === undefined) return before;
  if (out > HANG_S + THIN_S) return 0;
  return before * (1 + 0.55 * Math.min(1, out / 7)) * Math.min(1, (HANG_S + THIN_S - out) / THIN_S);
}

/** How deep in the smoke somebody standing at `x, z` is: 0 clear of it, 1 in the thick of it. */
export function smokeAt(world: World, x: number, z: number): number {
  let deep = 0;
  for (const f of world.fires ?? []) {
    const out = f.outAt === undefined ? undefined : world.t - f.outAt;
    const r = smokeReach(f.size, world.t - f.litAt, out);
    if (r > 0) deep = Math.max(deep, Math.min(1, (1 - Math.hypot(f.x - x, f.z - z) / r) * 2.5));
  }
  return deep;
}

export const burning = (f: Fire): boolean => f.outAt === undefined;

export function lightFire(
  world: World,
  f: Pick<Fire, 'x' | 'y' | 'z' | 'size' | 'cause' | 'piece'>,
): Fire | null {
  const fires = (world.fires ??= []);
  const near = fires.find((o) => burning(o) && Math.hypot(o.x - f.x, o.z - f.z) < SAME);
  if (near) return null;
  if (fires.length >= MAX_FIRES) {
    const old = fires.findIndex((o) => !burning(o));
    if (old < 0) return null;
    fires.splice(old, 1);
  }
  const w = watchOf(world);
  const fire: Fire = { ...f, id: w.next++, heat: 0.15, steam: 0, litAt: world.t };
  fires.push(fire);
  world.events.push({
    t: world.t,
    type: 'fire',
    phase: 'lit',
    at: { x: f.x, y: f.y, z: f.z },
    cause: f.cause,
  });
  return fire;
}

/** Water (or foam) landing at `x, z`: `much` is how much of a fire's heat it takes, dead on. */
export function douse(world: World, x: number, z: number, much: number): void {
  douseLines(world, x, z, much);
  douseWays(world, x, z);
  for (const f of world.fires ?? []) {
    const off = Math.hypot(f.x - x, f.z - z) - f.size;
    if (off > 0.7 || !burning(f)) continue;
    const k = off <= 0 ? 1 : 1 - off / 0.7;
    f.steam = Math.min(1, f.steam + much * k * 5);
    if (f.piece) continue;
    f.heat -= much * k;
    if (f.heat <= 0.02) putOut(world, f);
  }
}

/** Alight again, from its own embers or the fire next to it. */
function relight(world: World, f: Fire): void {
  delete f.outAt;
  f.heat = 0.3;
  world.events.push({
    t: world.t,
    type: 'fire',
    phase: 'flare',
    at: { x: f.x, y: f.y, z: f.z },
    cause: f.cause,
  });
}

/** All the fires that came from the same start as `f`. */
export const family = (world: World, f: Fire): Fire[] => {
  const root = f.root ?? f.id;
  return (world.fires ?? []).filter((o) => (o.root ?? o.id) === root);
};

/** Something `f` threw catches where it landed. Null when there is enough alight from the one start already. */
export function sprout(
  world: World,
  f: Fire,
  at: Pick<Fire, 'x' | 'y' | 'z' | 'size' | 'cause'>,
): Fire | null {
  const root = f.root ?? f.id;
  const kin = family(world, f);
  const born = (watchOf(world).born ??= {});
  const running = (world.fireLines ?? []).filter((l) => l.root === root && !l.end && l.to !== 'engine');
  if (kin.filter(burning).length + running.length >= AT_ONCE || (born[root] ?? 0) >= EVER) return null;
  const lit = lightFire(world, at);
  if (!lit) return null;
  lit.root = root;
  if (kin.find((o) => o.id === root)?.called) lit.called = true;
  born[root] = (born[root] ?? 0) + 1;
  return lit;
}

/** It leaks petrol, which burns on anything. */
const leaks = (f: Fire) => f.cause === 'pump' || f.cause === 'car' || f.cause === 'piece';

/** Every bit of the way there would burn. */
function burnsAlong(world: World, a: Vec3, b: Vec3): boolean {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5);
  for (let k = 0; k <= n; k++)
    if (!groundBurns(world, { x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n })) return false;
  return true;
}

/** Starts a line of fire running from `f`. Null when there is no way there for it. */
export function runLine(world: World, f: Fire, to: Vec3, then: 'engine' | number, sure = false): boolean {
  const from = { x: f.x, y: 0, z: f.z };
  // Under the cars and all: it is on the ground, and they are not.
  const corners = then === 'engine' ? findPath(world.level, from, to) : [to];
  if (!corners) return false;
  const id = watchOf(world).next++;
  const way = lay(from, corners, id);
  if (way.length / 2 > LONGEST / BIT) return false;
  let last: { x: number; z: number } = from;
  for (let k = 0; k < way.length; k += 2) {
    const p = { x: way[k]!, z: way[k + 1]! };
    if (walled(world, last, p, 0.4)) return false;
    last = p;
  }
  // It starts at the edge of the fire, not under it.
  const skip = Math.min(way.length / 2 - 3, Math.floor((f.size * 0.6) / BIT));
  if (skip < 0) return false;
  (world.fireLines ??= []).push({
    id,
    root: f.root ?? f.id,
    way: way.slice(skip * 2),
    lit: [],
    next: world.t,
    tough: then === 'engine' ? 0.4 : 0.1,
    to: then,
    ...(sure ? { sure: true as const } : {}),
  });
  return true;
}

/** One fire having a go at whatever is next to it. */
function creep(world: World, f: Fire): void {
  const kin = family(world, f);
  const root = f.root ?? f.id;
  const from = kin.find((o) => o.id === root) ?? f;
  const w = watchOf(world);
  const born = (w.born ??= {});
  const running = (world.fireLines ?? []).filter((l) => l.root === root && !l.end && l.to !== 'engine');
  if (kin.filter(burning).length + running.length >= AT_ONCE || (born[root] ?? 0) >= EVER) return;
  const count = () => (born[root] = (born[root] ?? 0) + 1);
  const free = (p: { x: number; z: number }) =>
    !kin.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < SAME) &&
    !running.some((l) => Math.hypot(l.way.at(-2)! - p.x, l.way.at(-1)! - p.z) < SAME) &&
    Math.hypot(from.x - p.x, from.z - p.z) < CREEP_REACH;
  const here = { x: f.x, y: 0, z: f.z };
  // The nearest thing that burns, if it can get to it: by its heat, or by running over petrol or grass.
  const things = solids(world)
    .flatMap((b) => {
      const kind = fuelOf(b.tag);
      if (!kind || Math.abs(b.center.x - f.x) > LINE_REACH + b.half.x) return [];
      if (Math.abs(b.center.z - f.z) > LINE_REACH + b.half.z || b.center.y - b.half.y > 1) return [];
      const at = seatOn(b, kind, f);
      const gap = Math.hypot(at.x - f.x, at.z - f.z) - f.size - (kind === 'car' ? 1 : 0);
      return free(at) && gap < LINE_REACH ? [{ kind, at, gap }] : [];
    })
    .sort((a, b) => a.gap - b.gap);
  for (const { kind, at, gap } of things.slice(0, 6)) {
    if (walled(world, here, at)) continue;
    const next = { ...at, size: FUEL_SIZE[kind] * 0.85, cause: kind };
    if (gap <= HEAT_REACH) {
      const lit = lightFire(world, next);
      if (!lit) continue;
      lit.root = root;
      if (from.called) lit.called = true;
      count();
      return;
    }
    if (!leaks(f) && !burnsAlong(world, here, at)) continue;
    const id = w.next;
    if (!runLine(world, f, at, id)) continue;
    (w.wants ??= {})[id] = next;
    count();
    return;
  }
  // Something they had put out, close by, catches again.
  const again = kin.find(
    (o) =>
      !burning(o) &&
      !o.piece &&
      world.t - o.outAt! > 3 &&
      Math.hypot(o.x - f.x, o.z - f.z) < 4.2 &&
      !walled(world, f, o),
  );
  if (again) {
    count();
    return relight(world, again);
  }
  // Or it goes over the grass, or wherever its petrol has run.
  const people = [
    ...world.officers.map((o) => o.pos),
    world.driver.pos,
    ...world.civilians.map((c) => c.pos),
    ...(world.fireCrew?.men ?? []).filter((m) => !m.gone).map((m) => m.pos),
  ];
  for (let n = 0; n < 8; n++) {
    const p = ahead(here, world.rng.range(0, Math.PI * 2), world.rng.range(2.3, 3.3));
    if (!free(p) || !standable(world, p) || walled(world, here, p)) continue;
    if (!burnsAlong(world, here, p) && !leaks(f)) continue;
    // Not under anybody's feet.
    if (people.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.2)) continue;
    const lit = lightFire(world, { ...p, size: world.rng.range(0.5, 0.85), cause: 'ground' });
    if (!lit) return;
    lit.root = root;
    if (from.called) lit.called = true;
    count();
    return;
  }
}

export function putOut(world: World, f: Fire): void {
  if (!burning(f)) return;
  f.heat = 0;
  f.outAt = world.t;
  world.events.push({
    t: world.t,
    type: 'fire',
    phase: 'out',
    at: { x: f.x, y: f.y, z: f.z },
    cause: f.cause,
  });
}

/** Somebody has made it worse. */
export function flareUp(world: World, f: Fire): void {
  f.heat = 1.5;
  f.flared = true;
  world.events.push({
    t: world.t,
    type: 'fire',
    phase: 'flare',
    at: { x: f.x, y: f.y, z: f.z },
    cause: f.cause,
  });
}

const watchOf = (world: World): FireWatch => (world.fireWatch ??= { seen: 0, hits: {}, next: 1 });

export function updateFires(world: World): void {
  const w = watchOf(world);
  // The log can be trimmed or wound back under us.
  if (w.seen > world.events.length) w.seen = world.events.length;
  for (; w.seen < world.events.length; w.seen++) {
    const e = world.events[w.seen]!;
    if (e.type === 'shot' && e.hit?.kind === 'world')
      struck(world, e.hit.p, e.hit.n, e.hit.tag, e.gun === 'shotgun' ? 3 : e.gun ? 2 : 1);
    else if (e.type === 'taser') {
      const pump = solids(world).find((c) => c.tag === 'pump' && pointInBox(e.b, c, FUMES));
      if (pump) struck(world, e.b, { x: e.a.x - e.b.x, y: 0, z: e.a.z - e.b.z }, 'pump', 1);
    }
  }
  scripted(world);
  updateWays(world);
  updateLines(world, (l) => {
    if (l.to === 'engine') return;
    const want = w.wants?.[l.to];
    delete w.wants?.[l.to];
    const lit = want && lightFire(world, want);
    if (!lit) return;
    lit.root = l.root;
    lit.called = true;
  });
  for (const f of [...(world.fires ?? [])]) {
    f.steam = Math.max(0, f.steam - DT * 0.8);
    if (!burning(f) || f.piece) continue;
    // It burns up to its full height, and a flare-up settles back down to it.
    if (f.heat > 1) f.heat -= DT * 0.25;
    else if (world.t - f.litAt < CATCH_S) f.heat += Math.min(DT / CATCH_S, 1 - f.heat);
    // On bare ground it has nothing left to live on once they have the better of the rest.
    else if (f.cause === 'ground' && tamed(world, f) && !groundBurns(world, f)) {
      f.heat -= DT * 0.06;
      if (f.heat <= 0.02) putOut(world, f);
    } else if (f.steam < 0.05) f.heat = Math.min(1, f.heat + DT * REGROW);
    if (f.on) {
      // It goes where its car goes.
      const car = world.cars.find((c) => c.id === f.on);
      if (!car) putOut(world, f);
      else {
        f.x = car.pos.x - Math.sin(car.yaw) * 1.6;
        f.z = car.pos.z - Math.cos(car.yaw) * 1.6;
      }
      continue;
    }
    // Burning well with no water on it, it reaches for the next thing. Not once they have the measure of it.
    f.creepAt ??= world.t + world.rng.range(8, 11);
    if (world.t < f.creepAt) continue;
    f.creepAt = world.t + world.rng.range(6, 10);
    if (f.heat > 0.6 && f.steam < 0.3 && !tamed(world, f)) creep(world, f);
  }
}

/** They have been at it long enough: it has nothing left to spread with. */
export const tamed = (world: World, f: Fire): boolean => {
  const c = world.fireCrew;
  return !!c?.beaten && !!world.fires?.some((o) => o.id === c.fire && (o.root ?? o.id) === (f.root ?? f.id));
};

function struck(world: World, p: Vec3, n: Vec3, tag: string | undefined, rounds: number): void {
  // This lot are not coming to a call that isn't a comedy.
  if (world.incident.serious || world.level.terrain) return;
  const kind = fuelOf(tag);
  const takes = kind && TO_LIGHT[kind];
  if (!kind || !takes) return;
  // A call with a petrol fire of its own lights it itself, when its story gets there.
  if (kind === 'pump' && world.site?.adds?.props?.some((q) => q.params?.model === 'groundFire')) return;
  const box = solids(world).find((c) => c.tag === tag && pointInBox(p, c, kind === 'pump' ? FUMES : 0.08));
  if (!box) return;
  const w = watchOf(world);
  const key = `${kind}:${box.center.x.toFixed(1)}:${box.center.z.toFixed(1)}`;
  const hits = (w.hits[key] = (w.hits[key] ?? 0) + rounds);
  if (hits < takes || hits - rounds >= takes) return;
  // A pump burns at its foot, on the side it was hit; the rest burn where they stand.
  const l = Math.hypot(n.x, n.z) || 1;
  const out = kind === 'pump' ? 0.7 : 0;
  const at = kind === 'pump' ? { x: p.x, y: 0, z: p.z } : seatOn(box, kind, p);
  lightFire(world, {
    x: at.x + (n.x / l) * out,
    y: at.y,
    z: at.z + (n.z / l) * out,
    size: FUEL_SIZE[kind],
    cause: kind,
  });
}

/** The scene's own burning petrol: lit and put out by its script, and a fire like any other to the crew. */
function scripted(world: World): void {
  if (!world.pieces) return;
  for (const p of world.site?.adds?.props ?? []) {
    if (p.params?.model !== 'groundFire' || !p.id) continue;
    const s = world.pieces[p.id];
    if (!s || s.set === 'gone') continue;
    const f = world.fires?.find((x) => x.piece === p.id);
    if (s.set === 'out') {
      if (f) putOut(world, f);
    } else if (!f) {
      const w = typeof p.params.w === 'number' ? p.params.w : 1.6;
      const lit = lightFire(world, {
        x: p.pos.x,
        y: 0,
        z: p.pos.z,
        size: w / 2,
        cause: 'piece',
        piece: p.id,
      });
      if (lit) lit.heat = 1;
    }
  }
}
