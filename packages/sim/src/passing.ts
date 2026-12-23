import { DT, type World } from './types';
import { PASSING } from './points';
import { newCar } from './vehicle';
import { peopleAhead, raise, roomAhead } from './stopCar';

/**
 * Something that comes through once and is gone (`passing` in an incident file): the rail truck at the
 * crossing. A scene sends it (`{ "pass": true }`). It keeps to its line, never runs anybody over, and
 * waits for whoever is standing in its way.
 */
const PULL = 1.2;
const BRAKE = 6;

export function sendPassing(world: World): void {
  const def = world.incident.passing;
  if (!def || world.cars.some((c) => c.id === PASSING)) return;
  const { from, to } = def;
  world.cars.push({
    ...newCar(PASSING, { x: from.x, y: 0, z: from.z }, Math.atan2(to.x - from.x, to.z - from.z), false),
    speed: def.top,
    rail: 0,
    hirail: true,
  });
}

export function updatePassing(world: World): void {
  const def = world.incident.passing;
  const car = def && world.cars.find((c) => c.id === PASSING);
  if (!car) return;
  const total = Math.hypot(def.to.x - def.from.x, def.to.z - def.from.z);
  const room = Math.max(0, Math.min(peopleAhead(world, car), roomAhead(world, car)));
  const want = Math.min(def.top, Math.sqrt(2 * BRAKE * room));
  car.speed = want < car.speed ? want : Math.min(want, car.speed + PULL * DT);
  const step = Math.min(car.speed * DT, room);
  car.rail = (car.rail ?? 0) + step;
  car.pos = { x: car.pos.x + Math.sin(car.yaw) * step, y: 0, z: car.pos.z + Math.cos(car.yaw) * step };
  if (car.rail >= def.clear) raise(world, 'passed');
  if (car.rail >= total) world.cars = world.cars.filter((c) => c !== car);
}
