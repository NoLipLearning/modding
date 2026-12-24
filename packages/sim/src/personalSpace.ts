import type { Vec3 } from '@ci/shared';
import { walkable } from './nav';
import { DT, type World } from './types';

/** Two people with these big heads stand at least this far apart (m), or they are inside each other. */
export const ELBOW_ROOM = 0.7;

/**
 * Where somebody new can stand: at `p`, or, when somebody already does, the nearest spot next to them. (Two
 * walk-ons on one call used to be put on the very same spot, one inside the other: Eric, Dec 24.)
 */
export function freeSpot(world: World, p: Vec3, taken: readonly Vec3[]): Vec3 {
  const free = (q: Vec3) => taken.every((o) => Math.hypot(o.x - q.x, o.z - q.z) >= ELBOW_ROOM);
  if (free(p)) return { ...p };
  for (const far of [0.85, 1.2, 1.7])
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6;
      const q = { ...p, x: p.x + Math.sin(a) * far, z: p.z + Math.cos(a) * far };
      if (free(q) && walkable(world.level, p, q)) return q;
    }
  return { ...p };
}

/** How fast they make room for each other (m/s): a quick step aside. */
const ASIDE = 2;
/** Two people on their feet who got too close each step aside, unless there is a wall there. */
export function makeRoom(world: World, a: Vec3, b: Vec3, room = ELBOW_ROOM): void {
  let [dx, dz] = [b.x - a.x, b.z - a.z];
  let d = Math.hypot(dx, dz);
  if (d >= room) return;
  if (d < 0.01) [dx, dz, d] = [1, 0, 1];
  const step = Math.min((room - Math.hypot(b.x - a.x, b.z - a.z)) / 2, ASIDE * DT);
  for (const [p, k] of [
    [a, -step / d],
    [b, step / d],
  ] as const) {
    const to = { x: p.x + dx * k, y: p.y, z: p.z + dz * k };
    if (walkable(world.level, p, to)) Object.assign(p, { x: to.x, z: to.z });
  }
}
