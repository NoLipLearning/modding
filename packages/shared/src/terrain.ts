import type { Level } from './schemas';

/**
 * Height of the ground at a point (m). A level is flat unless it has `terrain`: a grid of heights,
 * smoothed between its points. Off the grid the ground is flat at 0, so end a hill at 0 or behind something solid.
 */
export function heightAt(level: Level, x: number, z: number): number {
  const t = level.terrain;
  if (!t) return 0;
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
