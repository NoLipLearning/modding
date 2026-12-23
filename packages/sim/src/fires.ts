import type { Vec3 } from '@ci/shared';
import { pointInBox } from './raycastTags';
import { DT, type World } from './types';

/**
 * Fires: anything in a call that is alight. Shooting (or tasing) a petrol pump sets it off, a parked car
 * goes up after a few rounds and a bin after two; a scene's own `groundFire` counts as one too, so the
 * fire department (`fireCrew.ts`) comes to every kind. A fire catches, burns until water puts it out,
 * and then smokes for a good while. It is all in the world, so co-op players see the same fire.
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
};
/** What the fires keep an eye on: events read so far, and rounds taken by each thing that can burn. */
export type FireWatch = { seen: number; hits: Record<string, number>; next: number };

/** Rounds it takes: a pump goes at once. */
export const TO_LIGHT = { pump: 1, car: 5, bin: 2 } as const;
const SIZE = { pump: 1.25, car: 1.35, bin: 0.55 } as const;
/** How high off the ground each burns. */
const HEIGHT = { pump: 0, car: 0.75, bin: 0.55 } as const;
/** Two fires nearer than this are one. */
const SAME = 2.2;
const MAX_FIRES = 4;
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
  for (const f of world.fires ?? []) {
    f.steam = Math.max(0, f.steam - DT * 0.8);
    if (!burning(f) || f.piece) continue;
    // It burns up to its full height, and a flare-up settles back down to it.
    f.heat +=
      f.heat > 1 ? -DT * 0.25 : Math.min(DT / CATCH_S, 1 - f.heat) * (world.t - f.litAt < CATCH_S ? 1 : 0.02);
  }
}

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
