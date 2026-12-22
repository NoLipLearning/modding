import type { Vec3 } from '@ci/shared';
import type { World } from './types';

/** The stopped car's id: its prop at the site, and the car itself on a call where it can leave. */
export const STOP_CAR = 'sedan';
/** Points that belong to the stopped car, and go where it goes. */
const ON_CAR = ['suspectCar', 'driverSeat', 'driverStand', 'driverDoor', 'driverGround', 'backSeat'];

/** A named point: the call's site's own first, then the level's. */
export function pointAt(
  world: Pick<World, 'level' | 'site'> & Partial<Pick<World, 'cars'>>,
  name: string,
): Vec3 | undefined {
  const p = world.site?.points?.[name] ?? world.level.points[name];
  if (!p || !ON_CAR.includes(name)) return p;
  const car = world.cars?.find((c) => c.id === STOP_CAR);
  const from = car && world.site?.adds?.props?.find((x) => x.id === STOP_CAR);
  if (!from) return p;
  // Where it is in the parked car's own frame, put back at wherever the car has got to.
  const turn = car.yaw - (from.rotY ?? 0);
  const s = Math.sin(turn);
  const c = Math.cos(turn);
  const x = p.x - from.pos.x;
  const z = p.z - from.pos.z;
  return { x: car.pos.x + x * c + z * s, y: p.y, z: car.pos.z - x * s + z * c };
}
