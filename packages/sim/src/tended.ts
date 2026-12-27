import { dist2d, type Vec3 } from '@ci/shared';
import { POSES } from './skeleton';
import type { World } from './types';

/** How somebody lies there: sprawled, or with their arms in once a medic is a step away from them. */
export function lyingPose(world: World, id: string, pos: Vec3): number[] {
  const e = world.ems;
  const near =
    e?.patient === id && !e.held && e.medics.some((m) => !m.gone && !m.up && dist2d(m.pos, pos) < 1.8);
  return near ? POSES.tended : POSES.down;
}
