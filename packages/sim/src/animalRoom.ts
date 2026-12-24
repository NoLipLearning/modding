import type { Aabb2, Vec3 } from '@ci/shared';
import { solidsNearPoint } from './colliderGrid';
import { collide } from './player';
import { carSolid } from './ragdoll/carSolid';
import { geometryNow } from './stopCar';
import type { World } from './types';

/**
 * Room for an animal (the raccoons): longer than it is wide, so its chest and its behind keep out
 * of walls, parked cars and people's legs as well as its middle does (Eric, Dec 24: nothing passes through).
 */
export type Long = {
  /** How far from its middle each round piece of it is, along the way it faces, and how thick it is there (m). */
  far: number;
  r: number;
}[];
/** How much room somebody on their feet takes up on the ground. */
const PERSON_R = 0.24;

const ahead = (p: { x: number; z: number }, yaw: number, far: number) => ({
  x: p.x + Math.sin(yaw) * far,
  z: p.z + Math.cos(yaw) * far,
});

/** The cars of a call are not among the level's walls. A moving one is somebody else's business. */
function offCars(world: World, p: { x: number; z: number }, r: number): void {
  for (const car of world.cars) {
    if (Math.abs(car.speed) > 0.5 || Math.hypot(p.x - car.pos.x, p.z - car.pos.z) > 5) continue;
    const { low, long } = carSolid(car);
    const [s, c] = [Math.sin(car.yaw), Math.cos(car.yaw)];
    const [dx, dz] = [p.x - car.pos.x, p.z - car.pos.z];
    let x = dx * c - dz * s;
    let z = dx * s + dz * c;
    const [inX, inZ] = [low + r - Math.abs(x), long + r - Math.abs(z)];
    if (inX <= 0 || inZ <= 0) continue;
    if (inX < inZ) x += x < 0 ? -inX : inX;
    else z += z < 0 ? -inZ : inZ;
    p.x = car.pos.x + x * c + z * s;
    p.z = car.pos.z - x * s + z * c;
  }
}

/** What still stands in the way of something this far off the ground: the walls, not the cars (see `animalToss.ts`). */
export const wallsOver = (world: World, p: { x: number; z: number }, up: number): Aabb2[] =>
  geometryNow(world)
    .colliders.filter(
      (b) =>
        !(
          b.tag === 'car' &&
          world.cars.some((c) => Math.hypot(c.pos.x - b.center.x, c.pos.z - b.center.z) < 0.6)
        ) &&
        Math.abs(b.center.x - p.x) < b.half.x + 1.2 &&
        Math.abs(b.center.z - p.z) < b.half.z + 1.2 &&
        b.center.y + b.half.y > up &&
        b.center.y - b.half.y < up + 0.3,
    )
    .map(({ center: c, half: h }) => ({
      minX: c.x - h.x,
      maxX: c.x + h.x,
      minZ: c.z - h.z,
      maxZ: c.z + h.z,
    }));

/** Out of the walls, the furniture and the parked cars. True when it was in one. */
export function offThings(
  world: World,
  p: { x: number; z: number },
  yaw: number,
  body: Long,
  /** In the air: whatever is lower than this is under it, and so are the cars. */
  up = 0,
): boolean {
  const near = up ? wallsOver(world, p, up) : solidsNearPoint(geometryNow(world).solids, p.x, p.z, 1.2);
  const was = { x: p.x, z: p.z };
  for (const { far, r } of body) {
    const at = ahead(p, yaw, far);
    const out = { x: at.x, y: 0, z: at.z };
    collide(out, r, near, world.level.bounds);
    if (!up) offCars(world, out, r);
    p.x += out.x - at.x;
    p.z += out.z - at.z;
  }
  return Math.hypot(p.x - was.x, p.z - was.z) > 1e-4;
}

/** Everybody on their feet in the call. */
export function onTheirFeet(world: World): Vec3[] {
  return [
    ...world.officers.filter((o) => o.alive && !o.away && !o.seated && !o.down),
    ...[world.driver, ...world.extras].filter(
      (d) => d.hp > 0 && !d.ragdoll && !d.escaped && d.state !== 'in_car',
    ),
    ...world.civilians.filter((c) => c.hp > 0 && c.state !== 'gone' && c.state !== 'down'),
  ].map((p) => p.pos);
}

/** Round people's legs, not through them. */
export function offPeople(
  people: readonly Vec3[],
  p: { x: number; z: number },
  yaw: number,
  body: Long,
): void {
  for (const o of people) {
    if (Math.abs(o.x - p.x) > 1.2 || Math.abs(o.z - p.z) > 1.2) continue;
    for (const { far, r } of body) {
      const at = ahead(p, yaw, far);
      const [dx, dz] = [at.x - o.x, at.z - o.z];
      const d = Math.hypot(dx, dz);
      const gap = PERSON_R + r - d;
      if (gap <= 0) continue;
      const [x, z] = d > 1e-5 ? [dx / d, dz / d] : [1, 0];
      p.x += x * gap;
      p.z += z * gap;
    }
  }
}
