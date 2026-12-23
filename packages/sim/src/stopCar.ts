import { STOP_CAR } from './points';
import { poseAt, railOf, type Rail } from './pursuitRail';
import { clamp } from '@ci/shared';
import { carPoint, newCar } from './vehicle';
import { DT, type Vehicle, type World } from './types';

/**
 * A stopped car that can leave (`stopCar` in an incident file). On those calls it is one of the world's
 * cars instead of part of the scenery: it follows a route of the call's own when the script says so, the
 * driver, the door and the window go with it (see `pointAt`), and the officer's patrol car is a real one
 * to go after it in. It never runs into anyone's car: it stops short, and says so with a flag.
 */

/** It pulls away harder than traffic does, and brakes harder still. */
const PULL = 4.5;
const BRAKE = 11;
/** Clear road it wants in front of its nose (metres), and how long it sits there before it counts as boxed in. */
const ROOM = 1.6;
const BOXED_S = 1.5;
/** A window goes all the way up or down in this many seconds. */
const WINDOW_S = 2.4;

export const stopCar = (w: World): Vehicle | undefined => w.cars.find((c) => c.id === STOP_CAR);
/** Which way whoever sits in the stopped car faces when looking ahead. */
export const stopCarYaw = (w: World): number => stopCar(w)?.yaw ?? 0;
export const stopCarMoving = (w: World): boolean => (stopCar(w)?.speed ?? 0) > 0.3;
/** The driver's window, 0 open to 1 shut. */
export const stopCarWindow = (w: World): number => stopCar(w)?.window ?? 0;

/** Puts the stopped car and the officer's own on the road, for a call that wants them. */
export function placeStopCar(world: World): void {
  const def = world.incident.stopCar;
  if (!def) return;
  const prop = world.site?.adds?.props?.find((p) => p.id === STOP_CAR);
  if (!prop) throw new Error(`level ${world.level.id} has no stopped car for this call`);
  world.cars.push({
    ...newCar(STOP_CAR, prop.pos, prop.rotY ?? 0, false),
    rail: 0,
    window: 0,
    ...(def.half ? { half: { ...def.half } } : {}),
  });
  const at = world.site?.points?.patrolCar ?? world.level.points.patrolCar;
  if (at) world.cars.push({ ...newCar('unit', { ...at, y: 0 }, prop.rotY ?? 0), lights: true, suv: true });
}

/** It sets off along one of the call's routes. */
export function driveOff(world: World, route: string): void {
  const car = stopCar(world);
  if (!car || !world.incident.stopCar?.routes[route]) return;
  car.route = route;
  car.rail = 0;
  raise(world, `left:${route}`);
}

const railFor = (world: World, route: string): Rail => {
  const path = world.incident.stopCar!.routes[route]!;
  return railOf(world.level, {
    id: `stop:${world.incident.id}:${route}`,
    name: route,
    path,
    at: path.at(-1)!,
  });
};

/** Something of the officer's in the way: how far the nose can still go. */
function roomAhead(world: World, car: Vehicle): number {
  const nose = car.half?.z ?? 2.4;
  let room = Infinity;
  const s = Math.sin(car.yaw);
  const c = Math.cos(car.yaw);
  for (const o of world.cars) {
    if (o === car) continue;
    for (const z of [-2.2, 0, 2.2]) {
      const p = carPoint(o, { x: 0, z });
      const dx = p.x - car.pos.x;
      const dz = p.z - car.pos.z;
      const ahead = dx * s + dz * c;
      if (ahead > 0 && Math.abs(dx * c - dz * s) < 1.9) room = Math.min(room, ahead - nose - 1);
    }
  }
  return room;
}

const raise = (world: World, name: string): void => {
  if (world.mission.flags.includes(name)) return;
  world.mission.flags.push(name);
  world.events.push({ t: world.t, type: 'flag', name });
};

export function updateStopCar(world: World): void {
  const car = stopCar(world);
  if (!car) return;
  const want = car.windowTo ?? car.window ?? 0;
  const now = car.window ?? 0;
  car.window = now + clamp(want - now, -DT / WINDOW_S, DT / WINDOW_S);
  if (car.route === undefined) return;
  // Nobody at the wheel: it rolls to a stop and stays there.
  const empty = world.driver.state !== 'in_car' && !world.driver.escaped;
  if (empty && car.speed < 0.3) {
    car.speed = 0;
    delete car.route;
    return;
  }
  const rail = railFor(world, car.route);
  const here = poseAt(rail, car.rail ?? 0);
  const room = roomAhead(world, car) - ROOM;
  // The fastest it can go and still stop in the road it has.
  const limit = empty ? 0 : Math.min(Math.max(here.v, 1.2), Math.sqrt(2 * BRAKE * Math.max(0, room)));
  car.speed += clamp(limit - car.speed, -BRAKE * DT, PULL * DT);
  if (car.speed < 0.05 && room <= 0.05) {
    car.speed = 0;
    car.stuck = (car.stuck ?? 0) + DT;
    if (car.stuck > BOXED_S) raise(world, 'boxedIn');
    return;
  }
  car.stuck = 0;
  car.rail = Math.min(rail.total, (car.rail ?? 0) + car.speed * DT);
  const at = poseAt(rail, car.rail);
  car.pos = { x: at.x, y: 0, z: at.z };
  car.yaw = at.yaw;
  if (car.rail >= rail.total) {
    raise(world, `arrived:${car.route}`);
    car.speed = 0;
    delete car.route;
  }
}
