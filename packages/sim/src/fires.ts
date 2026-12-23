import type { Vec3 } from '@ci/shared';
import { pointInBox } from './raycastTags';
import { ahead, standable } from './emsCrew';
import { DT, type World } from './types';

/**
 * Fires: anything in a call that is alight. Shooting (or tasing) a petrol pump sets it off, a parked car
 * goes up after a few rounds and a bin after two; a scene's own `groundFire` counts as one too, so the
 * fire department (`fireCrew.ts`) comes to every kind. A fire catches, burns until water puts it out,
 * and then smokes for a good while. Left alone it creeps: to a car or a bin near it, or just along the
 * ground, and what has been put out beside it can catch again. It is all in the world, so co-op players see the same fire.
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
  cause: 'pump' | 'car' | 'bin' | 'piece';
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
};

/** Rounds it takes: a pump goes at once. */
export const TO_LIGHT = { pump: 1, car: 5, bin: 2 } as const;
const SIZE = { pump: 1.25, car: 1.35, bin: 0.55 } as const;
/** How high off the ground each burns. */
const HEIGHT = { pump: 0, car: 0.75, bin: 0.55 } as const;
/** Two fires nearer than this are one. */
const SAME = 2.2;
const MAX_FIRES = 8;
/** As many as this burn at once from one start, and as many as this ever do. */
const AT_ONCE = 5;
const EVER = 11;
/** It creeps no further than this from where it started (metres). */
const CREEP_REACH = 7.5;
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

/** One fire having a go at whatever is next to it. */
function creep(world: World, f: Fire): void {
  const kin = family(world, f);
  const root = f.root ?? f.id;
  const from = kin.find((o) => o.id === root) ?? f;
  const w = watchOf(world);
  const born = (w.born ??= {});
  if (kin.filter(burning).length >= AT_ONCE || (born[root] ?? 0) >= EVER) return;
  // Something they had put out, close by: that goes first.
  const again = kin.find(
    (o) => !burning(o) && world.t - o.outAt! > 3 && Math.hypot(o.x - f.x, o.z - f.z) < 4.2,
  );
  if (again) {
    born[root] = (born[root] ?? 0) + 1;
    relight(world, again);
    return;
  }
  const free = (x: number, z: number) =>
    !kin.some((o) => Math.hypot(o.x - x, o.z - z) < SAME) && Math.hypot(from.x - x, from.z - z) < CREEP_REACH;
  let to: Pick<Fire, 'x' | 'y' | 'z' | 'size' | 'cause'> | null = null;
  for (const c of world.level.colliders) {
    const kind = c.tag === 'car' ? 'car' : c.tag === 'trashcan' ? 'bin' : null;
    if (!kind || Math.hypot(c.center.x - f.x, c.center.z - f.z) > 4.6 || !free(c.center.x, c.center.z))
      continue;
    to = { x: c.center.x, y: HEIGHT[kind], z: c.center.z, size: SIZE[kind] * 0.85, cause: kind };
    break;
  }
  const people = [
    ...world.officers.map((o) => o.pos),
    world.driver.pos,
    ...world.civilians.map((c) => c.pos),
    ...(world.fireCrew?.men ?? []).filter((m) => !m.gone).map((m) => m.pos),
  ];
  for (let n = 0; n < 6 && !to; n++) {
    const p = ahead({ x: f.x, y: 0, z: f.z }, world.rng.range(0, Math.PI * 2), world.rng.range(2.3, 3.3));
    const half = { x: (p.x + f.x) / 2, y: 0, z: (p.z + f.z) / 2 };
    if (!free(p.x, p.z) || !standable(world, p) || (f.y < 0.1 && !standable(world, half))) continue;
    // Not under anybody's feet.
    if (people.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.2)) continue;
    to = { x: p.x, y: 0, z: p.z, size: world.rng.range(0.5, 0.85), cause: 'bin' };
  }
  if (!to) return;
  const lit = lightFire(world, to);
  if (!lit) return;
  born[root] = (born[root] ?? 0) + 1;
  lit.root = root;
  if (from.called) lit.called = true;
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
      const pump = world.level.colliders.find((c) => c.tag === 'pump' && pointInBox(e.b, c, FUMES));
      if (pump) struck(world, e.b, { x: e.a.x - e.b.x, y: 0, z: e.a.z - e.b.z }, 'pump', 1);
    }
  }
  scripted(world);
  for (const f of [...(world.fires ?? [])]) {
    f.steam = Math.max(0, f.steam - DT * 0.8);
    if (!burning(f) || f.piece) continue;
    // It burns up to its full height, and a flare-up settles back down to it.
    if (f.heat > 1) f.heat -= DT * 0.25;
    else if (world.t - f.litAt < CATCH_S) f.heat += Math.min(DT / CATCH_S, 1 - f.heat);
    else if (f.steam < 0.05) f.heat = Math.min(1, f.heat + DT * REGROW);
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
const tamed = (world: World, f: Fire): boolean => {
  const c = world.fireCrew;
  return !!c?.beaten && !!world.fires?.some((o) => o.id === c.fire && (o.root ?? o.id) === (f.root ?? f.id));
};

function struck(world: World, p: Vec3, n: Vec3, tag: string | undefined, rounds: number): void {
  // This lot are not coming to a call that isn't a comedy.
  if (world.incident.serious || world.level.terrain) return;
  const kind = tag === 'pump' ? 'pump' : tag === 'car' ? 'car' : tag === 'trashcan' ? 'bin' : null;
  if (!kind) return;
  // A call with a petrol fire of its own lights it itself, when its story gets there.
  if (kind === 'pump' && world.site?.adds?.props?.some((q) => q.params?.model === 'groundFire')) return;
  const box = world.level.colliders.find(
    (c) => c.tag === tag && pointInBox(p, c, kind === 'pump' ? FUMES : 0.08),
  );
  if (!box) return;
  const w = watchOf(world);
  const key = `${kind}:${box.center.x.toFixed(1)}:${box.center.z.toFixed(1)}`;
  const hits = (w.hits[key] = (w.hits[key] ?? 0) + rounds);
  if (hits < TO_LIGHT[kind] || hits - rounds >= TO_LIGHT[kind]) return;
  // A pump burns at its foot, on the side it was hit; the rest burn where they stand.
  const l = Math.hypot(n.x, n.z) || 1;
  const out = kind === 'pump' ? 0.7 : 0;
  lightFire(world, {
    x: (kind === 'pump' ? p.x : box.center.x) + (n.x / l) * out,
    y: HEIGHT[kind],
    z: (kind === 'pump' ? p.z : box.center.z) + (n.z / l) * out,
    size: SIZE[kind],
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
