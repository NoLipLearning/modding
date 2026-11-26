import type { Vec3 } from '@ci/shared';
import type { World } from './types';

/** A named point: the call's site's own first, then the level's. */
export function pointAt(world: Pick<World, 'level' | 'site'>, name: string): Vec3 | undefined {
  return world.site?.points?.[name] ?? world.level.points[name];
}
