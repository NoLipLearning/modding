import type { Vec3 } from '@ci/shared';
import type { World } from './types';

/** The stopped car's id: its prop at the site, and the car itself on a call where it can leave. */
export const STOP_CAR = 'sedan';
/** Something that comes through a call once (see `passing.ts`). */
export const PASSING = 'passing';
/** Its prop: the place's own, or the map's. */
export const parkedCar = (world: Pick<World, 'level' | 'site'>) =>
  world.site?.adds?.props?.find((p) => p.id === STOP_CAR) ?? world.level.props.find((p) => p.id === STOP_CAR);
/** Points that belong to the stopped car, and go where it goes. */
const ON_CAR = ['suspectCar', 'driverSeat', 'driverStand', 'driverDoor', 'driverGround', 'backSeat'];

/** Points on the officer's patrol car, on a call where it is a real one (`stopCar`). */
const ON_UNIT = ['unitDoor', 'unitSeat'];

/** A named point: the call's site's own first, then the level's. */
export function pointAt(
  world: Pick<World, 'level' | 'site'> & Partial<Pick<World, 'cars'>>,
  name: string,
): Vec3 | undefined {
  const p = world.site?.points?.[name] ?? world.level.points[name];
  const own = ON_UNIT.includes(name);
  if (!p || (!own && !ON_CAR.includes(name))) return p;
  const car = world.cars?.find((c) => c.id === (own ? 'unit' : STOP_CAR));
  const parked = car && parkedCar(world);
  // The officer's car starts out behind the stopped one, facing the same way.
  const from = own ? (world.site?.points?.patrolCar ?? world.level.points.patrolCar) : parked?.pos;
  if (!car || !from || !parked) return p;
  // Where it is in the parked car's own frame, put back at wherever the car has got to.
  const turn = car.yaw - (parked.rotY ?? 0);
  const s = Math.sin(turn);
  const c = Math.cos(turn);
  const x = p.x - from.x;
  const z = p.z - from.z;
  return { x: car.pos.x + x * c + z * s, y: p.y, z: car.pos.z - x * s + z * c };
}
