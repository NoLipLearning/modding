import { heightAt, type Vec3 } from '@ci/shared';
import { geometryNow } from './stopCar';
import { collide } from './player';
import { collideDoors, doorDistance, openedBy } from './doors';
import { DT, type World } from './types';

/**
 * One tick of walking along a path (people, not the officer): steps toward the next corner, opens
 * closed unlocked doors on the way, and keeps out of walls and door panels. Moves `pos` in place.
 * Returns the heading walked and whether the path is used up.
 */
export function walkStep(
  world: World,
  pos: Vec3,
  path: Vec3[],
  speed: number,
  radius: number,
  /** Running for it: an open door does not stop him. */
  barge = false,
): { yaw: number; arrived: boolean } {
  const next = path[0];
  if (!next) return { yaw: 0, arrived: true };
  const dx = next.x - pos.x;
  const dz = next.z - pos.z;
  const d = Math.hypot(dx, dz);
  const stepLen = speed * DT;
  if (d <= stepLen) {
    pos.x = next.x;
    pos.z = next.z;
    path.shift();
  } else {
    pos.x += (dx / d) * stepLen;
    pos.z += (dz / d) * stepLen;
  }
  openDoors(world, pos);
  collide(pos, radius, geometryNow(world).solids, world.level.bounds);
  collideDoors(world, pos, radius, barge);
  pos.y = heightAt(world.level, pos.x, pos.z);
  return { yaw: Math.atan2(dx, dz), arrived: path.length === 0 };
}

/** Anybody walking opens the doors they come to, unless they are locked. */
export function openDoors(world: World, pos: Vec3): void {
  (world.level.doors ?? []).forEach((def, i) => {
    const st = world.doors[i]!;
    if (st.open || st.locked || def.kind === 'gate') return;
    if (doorDistance(world, i, pos) < 0.7) {
      st.open = true;
      st.peek = false;
      world.events.push({ t: world.t, type: 'door', id: def.id, open: true });
      openedBy(world, i, pos);
    }
  });
}
