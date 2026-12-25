import type { Level } from './schemas';

/** The ground of this level is not flat everywhere. */
export const hilly = (level: Level): boolean => !!level.terrain || !!level.hills?.length;

/** How far below the streets the sea lies (m). */
export const SEA = -1.1;
type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
const seas = new WeakMap<Level, { water: Rect[]; piers: Rect[] }>();
/** Open water at a point: not the shore, and not the pier over it. */
export function overWater(level: Level, x: number, z: number): boolean {
  if (!level.edges) return false;
  let s = seas.get(level);
  if (!s) {
    const of = (kind: string) => level.edges!.flatMap((e) => (e.kind === kind && e.area ? [e.area] : []));
    s = { water: of('water'), piers: of('pier') };
    seas.set(level, s);
  }
  const on = (a: Rect) => x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ;
  return s.water.some(on) && !s.piers.some(on);
}

/**
 * How far below the streets the ground is where there is a drop: the sea, or everything past the edge of the
 * `roof` a call is played on. 0 anywhere else.
 */
export function dropAt(level: Level, x: number, z: number): number {
  const r = level.roof;
  if (r) {
    const a = r.area;
    return x >= a.minX && x <= a.maxX && z >= a.minZ && z <= a.maxZ ? 0 : -r.drop;
  }
  return overWater(level, x, z) ? SEA : 0;
}

/** The little hills of a level (`hills`), each a smooth hump that meets the flat ground without an edge. */
function humpsAt(level: Level, x: number, z: number): number {
  let y = 0;
  for (const k of level.hills ?? []) {
    const u = (x - k.x) / k.rx;
    const v = (z - k.z) / k.rz;
    const d = 1 - u * u - v * v;
    if (d > 0) y += k.h * d * d;
  }
  return y;
}

/**
 * Height of the ground at a point (m). A level is flat unless it has `hills` or `terrain`: a grid of heights,
 * smoothed between its points. Off the grid the ground is flat at 0, so end a hill at 0 or behind something solid.
 */
export function heightAt(level: Level, x: number, z: number): number {
  const drop = dropAt(level, x, z);
  if (drop) return drop;
  const y = level.hills ? humpsAt(level, x, z) : 0;
  const t = level.terrain;
  return t ? y + gridAt(t, x, z) : y;
}

function gridAt(t: NonNullable<Level['terrain']>, x: number, z: number): number {
  const rows = t.heights.length;
  const cols = t.heights[0]!.length;
  const u = (x - t.at.x) / t.cell;
  const v = (z - t.at.z) / t.cell;
  if (!(u >= 0 && v >= 0 && u <= cols - 1 && v <= rows - 1)) return 0;
  const i = Math.min(cols - 2, Math.floor(u));
  const j = Math.min(rows - 2, Math.floor(v));
  const a = u - i;
  const b = v - j;
  const near = t.heights[j]!;
  const far = t.heights[j + 1]!;
  return (near[i]! * (1 - a) + near[i + 1]! * a) * (1 - b) + (far[i]! * (1 - a) + far[i + 1]! * a) * b;
}

/** The most a hilltop may come up between a car's wheels before it lifts the car (the body starts at 0.36). */
const CLEARANCE = 0.33;
/**
 * How a car sits on the ground: the height of its middle, how far its nose is up and its left side is
 * up (radians). It rests on its four wheels, so going over the top the hill passes under its belly.
 */
export function carOnGround(
  level: Level,
  p: { x: number; z: number },
  yaw: number,
  half = { x: 0.8, z: 1.45 },
): { y: number; nose: number; left: number } {
  if (!hilly(level)) return { y: 0, nose: 0, left: 0 };
  const s = Math.sin(yaw);
  const c = Math.cos(yaw);
  const h = (lx: number, lz: number) => heightAt(level, p.x + lx * c + lz * s, p.z - lx * s + lz * c);
  const [fl, fr] = [h(half.x, half.z), h(-half.x, half.z)];
  const [bl, br] = [h(half.x, -half.z), h(-half.x, -half.z)];
  return {
    y: Math.max((fl + fr + bl + br) / 4, h(0, 0) - CLEARANCE),
    nose: Math.atan2(fl + fr - bl - br, 4 * half.z),
    left: Math.atan2(fl + bl - fr - br, 4 * half.x),
  };
}
