import { dist2d, roomAt, type Vec3 } from '@ci/shared';
import { findPath, walkable } from '../nav';
import { eyeOf } from '../player';
import { lineOfSight } from '../raycast';
import type { Civilian, World } from '../types';

/**
 * Where somebody goes who has left the call. The way out of most calls is only the pavement by the door,
 * often a few steps from the officer: gone the moment they got there, they vanished in plain sight. They
 * walk on until nobody can see them.
 */

/** Further off than this nobody misses them. */
const FAR = 45;
/** They give up on finding a corner to go round after this long (s). */
const MOST = 60;

const watched = (world: World, p: Vec3): boolean =>
  world.officers.some(
    (o) =>
      o.alive &&
      !o.away &&
      dist2d(o.pos, p) < FAR &&
      [0.5, 1.5].some((y) => lineOfSight(world, eyeOf(o), { x: p.x, y: p.y + y, z: p.z })),
  );

/** The path to the next spot out of sight, or null when they are out of sight already (or there is no way). */
export function onward(world: World, c: Civilian): Vec3[] | null {
  const { level } = world;
  // Indoors the way out is chosen round a corner. A Real Call goes as it went.
  if (world.incident.real || roomAt(level, c.pos.x, c.pos.z) || world.t - (c.left ?? world.t) > MOST)
    return null;
  if (!watched(world, c.pos)) return null;
  const b = level.bounds;
  const near = (p: Vec3) => Math.min(...world.officers.map((o) => (o.alive ? dist2d(o.pos, p) : 99)));
  const spots: { p: Vec3; cost: number }[] = [];
  for (const r of [8, 14, 22, 32, 44])
    for (let k = 0; k < 16; k++) {
      const a = (k * Math.PI) / 8;
      const p = { x: c.pos.x + Math.sin(a) * r, y: 0, z: c.pos.z + Math.cos(a) * r };
      if (p.x < b.minX + 1 || p.x > b.maxX - 1 || p.z < b.minZ + 1 || p.z > b.maxZ - 1) continue;
      if (roomAt(level, p.x, p.z) || !walkable(level, p, p)) continue;
      // Away from the officer rather than past them.
      spots.push({ p, cost: r + 3 * Math.max(0, near(c.pos) + 4 - near(p)) });
    }
  spots.sort((s, t) => s.cost - t.cost);
  let tries = 0;
  for (const { p } of spots) {
    if (watched(world, p)) continue;
    const path = findPath(level, c.pos, p);
    if (path && path.length < 8) return path;
    if (++tries >= 4) break;
  }
  // Nothing to go behind: straight away from everybody, as far as it goes.
  const open = spots.map((s) => s.p).sort((p, q) => near(q) - near(p));
  for (const p of open.slice(0, 3)) {
    const path = near(p) > near(c.pos) + 3 ? findPath(level, c.pos, p) : null;
    if (path) return path;
  }
  return null;
}
