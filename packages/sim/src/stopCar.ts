import { escape } from './driver/ai';
import { parkedCar, STOP_CAR } from './points';
import { poseAt, railOf, type Rail } from './pursuitRail';
import { clamp, levelGeometry, type Vec3 } from '@ci/shared';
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
  // One that only ever goes straight on is scenery until it does.
  if (!def || Object.values(def.routes).every((r) => !Array.isArray(r))) return;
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
  const way = world.incident.stopCar?.routes[route];
  if (!way || world.driver.state !== 'in_car' || world.driver.hp <= 0) return;
  let car = stopCar(world);
  if (!car) {
    const prop = parkedCar(world);
    if (!prop) return;
    car = newCar(STOP_CAR, prop.pos, prop.rotY ?? 0, false);
    world.cars.push(car);
  }
  car.route = route;
  car.rail = 0;
  raise(world, `left:${route}`);
  if (Array.isArray(way) || !way.away) return;
  world.driver.fledOnce = true;
  world.events.push({ t: world.t, type: 'flee', car: true });
}

const railFor = (world: World, route: string): Rail => {
  const path = world.incident.stopCar!.routes[route] as { x: number; z: number }[];
  return railOf(world.level, {
    id: `stop:${world.incident.id}:${route}`,
    name: route,
    path,
    at: path.at(-1)!,
  });
};

/** Something of the officer's in the way: how far the nose can still go. */
export function roomAhead(world: World, car: Vehicle): number {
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

export const raise = (world: World, name: string): void => {
  if (world.mission.flags.includes(name)) return;
  world.mission.flags.push(name);
  world.events.push({ t: world.t, type: 'flag', name });
};

/** How far off somebody on foot in front of the nose is. */
export function peopleAhead(world: World, car: Vehicle): number {
  const s = Math.sin(car.yaw);
  const c = Math.cos(car.yaw);
  const nose = car.half?.z ?? 2.4;
  let room = Infinity;
  const people = [
    ...world.officers.filter((o) => !o.away && !o.seated),
    ...world.civilians.filter((x) => x.state !== 'gone'),
    ...world.extras.filter((x) => x.state !== 'in_car'),
  ];
  for (const { pos } of people) {
    const dx = pos.x - car.pos.x;
    const dz = pos.z - car.pos.z;
    const ahead = dx * s + dz * c;
    if (ahead > nose - 0.3 && Math.abs(dx * c - dz * s) < 1.3) room = Math.min(room, ahead - nose - 1);
  }
  return Math.max(0, room);
}

/** This far off he has got away. */
const AWAY_M = 45;

/**
 * Straight on, wherever it was stopped: a creep of a metre or two, or away for good. It won't run
 * anybody over: with somebody standing in front of it, it stands there too. Nobody at the wheel (out
 * of the car, or shot) and it rolls to a stop.
 */
function straightOn(
  world: World,
  car: Vehicle,
  way: { ahead: number; top: number; away?: true | undefined },
): void {
  const d = world.driver;
  const was = car.rail ?? 0;
  const manned = d.state === 'in_car' && d.hp > 0;
  if (!manned) car.speed = Math.max(0, car.speed - BRAKE * DT);
  else car.speed = Math.min(way.top, car.speed + (way.away ? PULL * 1.4 : way.top) * DT);
  const room = Math.max(0, Math.min(peopleAhead(world, car), roomAhead(world, car)));
  car.speed = Math.min(car.speed, Math.sqrt(2 * BRAKE * room));
  const step = Math.min(car.speed * DT, room, way.ahead - was);
  if (room < 0.05) {
    car.speed = 0;
    car.stuck = (car.stuck ?? 0) + DT;
    if (car.stuck > BOXED_S) raise(world, 'boxedIn');
  } else car.stuck = 0;
  car.rail = was + step;
  car.pos = { x: car.pos.x + Math.sin(car.yaw) * step, y: 0, z: car.pos.z + Math.cos(car.yaw) * step };
  if (manned && way.away && was < AWAY_M && car.rail >= AWAY_M) escape(world, true);
  if (car.rail < way.ahead && (manned || car.speed > 0)) return;
  if (car.rail >= way.ahead) raise(world, `arrived:${car.route!}`);
  car.speed = 0;
  delete car.route;
}

/** He has his foot on the gas: he isn't getting out, answering or reaching for anything. */
export const drivingAway = (w: World): boolean => {
  const route = stopCar(w)?.route;
  const way = route === undefined ? undefined : w.incident.stopCar?.routes[route];
  return !!way && !Array.isArray(way) && !!way.away;
};

type Geometry = ReturnType<typeof levelGeometry>;
const moved = new WeakMap<Geometry, { x: number; z: number; out: Geometry }>();

/**
 * The level's collision boxes as they stand now: the same list in the same order, with the stopped
 * car's own boxes wherever it has got to.
 */
export function geometryNow(world: World): Geometry {
  const g = levelGeometry(world.level);
  const car = stopCar(world);
  const from: Vec3 | undefined = car && parkedCar(world)?.pos;
  if (!car || !from) return g;
  const dx = car.pos.x - from.x;
  const dz = car.pos.z - from.z;
  if (!dx && !dz) return g;
  const hit = moved.get(g);
  if (hit && hit.x === dx && hit.z === dz) return hit.out;
  const mine = (x: number, z: number) => Math.hypot(x - from.x, z - from.z) < 0.6;
  const out: Geometry = {
    ...g,
    solids: g.solids.map((b) =>
      mine((b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2)
        ? { minX: b.minX + dx, maxX: b.maxX + dx, minZ: b.minZ + dz, maxZ: b.maxZ + dz }
        : b,
    ),
    colliders: g.colliders.map((c) =>
      c.tag === 'car' && mine(c.center.x, c.center.z)
        ? { ...c, center: { x: c.center.x + dx, y: c.center.y, z: c.center.z + dz } }
        : c,
    ),
  };
  moved.set(g, { x: dx, z: dz, out });
  return out;
}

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
  const way = world.incident.stopCar!.routes[car.route]!;
  if (!Array.isArray(way)) {
    straightOn(world, car, way);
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
