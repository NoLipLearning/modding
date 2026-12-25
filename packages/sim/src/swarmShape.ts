import type { Vec3 } from '@ci/shared';

/** The size of each kind of drone, for rounds going at it: 0 racer, 1 bomber, 2 the big one, 3 a bomb. */
export const DRONE_TAG = 'drone:';
export const droneIndex = (tag: string): number =>
  tag.startsWith(DRONE_TAG) ? Number(tag.slice(DRONE_TAG.length)) : -1;
export const DRONE_SIZE = [0.65, 1.1, 2.1, 0.4] as const;

/**
 * How far along a ray it meets a drone, or -1. They are small and quick, so the further off one is the
 * more room a round gets: a shot that looks right on it should be.
 */
export function meetDrone(
  c: { x: number; y: number; z: number; kind: number },
  o: Vec3,
  rd: { x: number; y: number; z: number },
): number {
  const [dx, dy, dz] = [c.x - o.x, c.y - o.y, c.z - o.z];
  const t = dx * rd.x + dy * rd.y + dz * rd.z;
  if (t < 0) return -1;
  const r = DRONE_SIZE[c.kind]! + Math.min(1.5, t * 0.02);
  return dx * dx + dy * dy + dz * dz - t * t <= r * r ? t : -1;
}
