import type { Vec3 } from '@ci/shared';
import { DT, type World } from './types';

/**
 * A line of fire: it runs along the ground, bit by bit, to the next thing that is going to burn, like a lit
 * fuse. Water on the front of it stops it dead; water anywhere else only puts out what is behind.
 */
export type FireLine = {
  id: number;
  /** The first fire of the family it belongs to. */
  root: number;
  /** The way it runs, a bit every `BIT` metres: x, z, x, z. */
  way: number[];
  /** When each bit it has reached caught, or -1 once that is drowned. */
  lit: number[];
  next: number;
  /** Water the front of it can still take. */
  tough: number;
  to: 'engine' | number;
  /** No water stops this one. */
  sure?: true;
  /** It got there, or it was cut off. */
  end?: 'there' | 'cut';
};

export const BIT = 0.45;
/** How fast it runs (m/s), and how long each bit burns behind it (s). */
const LINE_SPEED = 0.85;
const ENGINE_SPEED = 1.15;
const BURN_S = 10;
/** Water this near the front of it lands on it, and this near the rest (metres). */
const WET_R = 0.85;
const WET_TAIL = 0.4;

/** Lays the way of a line over these corners, wandering a little like something spilled. */
export function lay(from: Vec3, corners: readonly Vec3[], seed: number): number[] {
  const way: number[] = [];
  let a = from;
  let walked = 0;
  let next = BIT;
  for (const b of corners) {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d < 1e-3) continue;
    const [ux, uz] = [(b.x - a.x) / d, (b.z - a.z) / d];
    for (; next <= walked + d; next += BIT) {
      const k = next - walked;
      const off = 0.16 * Math.sin(next * 1.9 + seed) * Math.min(1, k, d - k);
      way.push(a.x + ux * k + uz * off, a.z + uz * k - ux * off);
    }
    walked += d;
    a = b;
  }
  return way;
}

export const bits = (l: FireLine): number => l.way.length / 2;
export const bitAt = (l: FireLine, k: number): Vec3 => ({ x: l.way[k * 2]!, y: 0, z: l.way[k * 2 + 1]! });
/** The front of it. */
export const headOf = (l: FireLine): Vec3 => bitAt(l, Math.max(0, l.lit.length - 1));

/** The line on its way to the fire engine just now. */
export const atEngine = (world: World): FireLine | undefined =>
  world.fireLines?.find((l) => l.to === 'engine' && !l.end);

export function douseLines(world: World, x: number, z: number, much: number): void {
  for (const l of world.fireLines ?? []) {
    l.lit.forEach((t, k) => {
      const front = !l.end && k >= l.lit.length - 2;
      const off = Math.hypot(l.way[k * 2]! - x, l.way[k * 2 + 1]! - z);
      if (t < 0 || off > (front ? WET_R : WET_TAIL)) return;
      if (!front) l.lit[k] = -1;
      else if (!l.sure && (l.tough -= much) <= 0) {
        l.lit[k] = -1;
        l.end = 'cut';
      }
    });
  }
}

/** Runs them on. `there` is called with each one that has just arrived. */
export function updateLines(world: World, there: (l: FireLine) => void): void {
  const lines = world.fireLines;
  if (!lines?.length) return;
  for (const l of [...lines]) {
    if (!l.end && world.t >= l.next) {
      if (l.lit.length >= bits(l)) {
        l.end = 'there';
        there(l);
      } else {
        l.lit.push(world.t);
        l.next = world.t + BIT / (l.to === 'engine' ? ENGINE_SPEED : LINE_SPEED) - DT / 2;
        // Right under the bumper, and it finds nothing left to burn. They will call that a save.
        if (l.to === 'engine' && !l.sure && l.lit.length >= bits(l) - 1) l.end = 'cut';
      }
    }
  }
  world.fireLines = lines.filter((l) => !l.end || l.lit.some((t) => t >= 0 && world.t - t < BURN_S));
  if (!world.fireLines.length) delete world.fireLines;
}

/** How high each bit burns just now, for the picture: x, z, height, over and over. */
export function lineFrame(world: World): number[] {
  const out: number[] = [];
  const r = (v: number) => Math.round(v * 100) / 100;
  for (const l of world.fireLines ?? [])
    l.lit.forEach((t, k) => {
      const age = world.t - t;
      if (t < 0 || age > BURN_S) return;
      const front = !l.end && k >= l.lit.length - 3 ? 1.25 : 0.8;
      const h = front * Math.min(1, 0.25 + age / 0.35) * Math.min(1, (BURN_S - age) / 2.5);
      if (h > 0.02) out.push(r(l.way[k * 2]!), r(l.way[k * 2 + 1]!), r(h));
    });
  return out;
}
