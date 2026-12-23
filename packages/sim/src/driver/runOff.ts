import { dist2d, everyRoom, type Vec3 } from '@ci/shared';
import { findPath } from '../nav';
import type { World } from '../types';

/** Far enough that he is out of the call when he gets there. */
const AWAY_M = 62;
/** Longer round than this, and it is not running away any more. */
const ROUND = 1.9;

/**
 * Where somebody runs whose call names no place: outdoors, about a street away, as straight away from the
 * officer as the houses let him. Picked once per suspect, with no dice, so both players see the same run.
 * Null on the small maps with one scene, where he goes up the road (see `flee` in ai.ts).
 */
export function runOffTo(world: World): Vec3 | null {
  const d = world.driver;
  const { level } = world;
  if (d.runTo) return d.runTo;
  if ((level.sites?.length ?? 0) < 2) return null;
  const o = world.officer.pos;
  const away = Math.atan2(d.pos.x - o.x, d.pos.z - o.z);
  const b = level.bounds;
  const indoors = (p: Vec3) =>
    everyRoom(level).some((r) =>
      r.areas.some((q) => p.x >= q.minX && p.x <= q.maxX && p.z >= q.minZ && p.z <= q.maxZ),
    );
  for (const far of [AWAY_M, AWAY_M / 2, AWAY_M / 4])
    for (let k = 0; k < 16; k++) {
      // Straight away first, then a little to each side, and back past the officer last.
      const a = away + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (Math.PI / 8);
      const to = { x: d.pos.x + Math.sin(a) * far, y: 0, z: d.pos.z + Math.cos(a) * far };
      if (to.x < b.minX + 3 || to.x > b.maxX - 3 || to.z < b.minZ + 3 || to.z > b.maxZ - 3) continue;
      const path = findPath(level, d.pos, to);
      const end = path?.at(-1);
      if (!path || !end || dist2d(end, to) > 4 || indoors(end)) continue;
      let long = 0;
      path.forEach((p, i) => (long += dist2d(i ? path[i - 1]! : d.pos, p)));
      if (long > far * ROUND) continue;
      return (d.runTo = end);
    }
  return null;
}
