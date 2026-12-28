import { levelGeometry, type Level } from '@ci/shared';
import { ceilingOver } from './buildingDress';

type Box = { center: { x: number; y: number; z: number }; half: { x: number; y: number; z: number } };
const known = new WeakMap<Level, readonly Box[]>();
/** Half as thick as a slab over a room is taken to be. */
const HALF = 0.1;

/**
 * What stands fast in a level, with the ceilings of its rooms. The rules know no ceilings (nobody gets that high), so this is for the
 * eye only: smoke gathers under them and what flies up comes down again. The same list each time, until the level is another.
 */
export function solidsOf(level: Level): readonly Box[] {
  let to = known.get(level);
  if (!to) {
    const inside = level.interior;
    const lids = (inside?.ceiling ? inside.floors : []).map(({ area: a }) => ({
      center: { x: (a.minX + a.maxX) / 2, y: ceilingOver(inside!, a) + HALF, z: (a.minZ + a.maxZ) / 2 },
      half: { x: (a.maxX - a.minX) / 2, y: HALF, z: (a.maxZ - a.minZ) / 2 },
    }));
    known.set(level, (to = [...levelGeometry(level).colliders, ...lids]));
  }
  return to;
}
