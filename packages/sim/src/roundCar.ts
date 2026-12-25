import type { Vec3 } from '@ci/shared';
import { standable, toLocal } from './emsCrew';
import { DT, type World } from './types';
import { carPoint } from './vehicle';

/** How far from the side of a car somebody runs, so that their arms have room to swing (m). */
const ROOM = 0.62;
/** How fast they ease out to that (m/s). */
const EASE = 1.6;
const HALF = { x: 0.95, z: 2.4 };
type Spot = { x: number; z: number };

/** Does the straight line go through the car? Both ends in the car's own frame. */
function through(h: { x: number; z: number }, a: Spot, b: Spot): boolean {
  let [from, to] = [0, 1];
  for (const k of ['x', 'z'] as const) {
    const d = b[k] - a[k];
    if (Math.abs(d) < 1e-6) {
      if (Math.abs(a[k]) >= h[k]) return false;
      continue;
    }
    const [p, q] = [(-h[k] - a[k]) / d, (h[k] - a[k]) / d];
    from = Math.max(from, Math.min(p, q));
    to = Math.min(to, Math.max(p, q));
  }
  return from < to;
}

/**
 * Paths know the level and not the cars. Somebody whose way goes through a parked car runs along it and round
 * the nearer corner, instead of on the spot with their face against the paint (Eric, Dec 25: arms stay out of the
 * fire truck), and whoever runs past one keeps an arm's length off. `was` is where they were before this step.
 */
export function roundCars(world: World, was: Vec3, p: Vec3, to: Vec3 | undefined, speed: number): void {
  if (!to) return;
  for (const c of world.cars) {
    const h = c.half ?? HALF;
    const a = toLocal(c, was);
    const gap = Math.max(Math.abs(a.x) - h.x, Math.abs(a.z) - h.z);
    if (gap > ROOM || gap < 0) continue;
    const b = toLocal(c, to);
    // Going to the car itself, to a door or the hose: right up to it.
    if (Math.max(Math.abs(b.x) - h.x, Math.abs(b.z) - h.z) < ROOM) {
      if (!through(h, a, b)) continue;
    }
    // Beside it, or at one of its ends?
    const [along, off] =
      Math.abs(a.x) - h.x > Math.abs(a.z) - h.z ? (['z', 'x'] as const) : (['x', 'z'] as const);
    const side = Math.sign(a[off]) || 1;
    let next = { ...toLocal(c, p) };
    if (through(h, a, b)) {
      const over = h[along] + ROOM;
      const way = (d: number) => Math.abs(a[along] - d * over) + Math.abs(b[along] - d * over);
      next = { ...a };
      next[along] += (way(1) <= way(-1) ? 1 : -1) * speed * DT;
    }
    next[off] = side * Math.min(h[off] + ROOM, Math.max(side * next[off], side * a[off] + EASE * DT));
    const at = carPoint(c, next);
    if (!standable(world, at)) continue;
    p.x = at.x;
    p.z = at.z;
    return;
  }
}
