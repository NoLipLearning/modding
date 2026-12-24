import { carSolid, ballOnCar, type Loose } from './ragdoll/carSolid';
import { DT, type World } from './types';

/**
 * An animal through the air and along the ground (Eric, Dec 24: their falls "aren't as good" as people's).
 * People land on the hood, ride along and slide off; the raccoons and the K9 went straight through the car.
 * Now they meet its metal too. `y` is counted from the ground under them.
 */
/** How thick an animal is to a car (m). */
const BALL = 0.15;
/** What the ground, and a car's paint, leave of a slide each tick. */
const GRASS = 0.92;
const PAINT = 0.94;
/** The curve of a fast car's nose sends it up no harder than this (m/s): it went six metres up. */
export const UP_MOST = 5.6;
/** Higher than this it is on a car, not on the ground (m). */
const UP_ON = 0.45;
/** A car slower than this lets it slither off, this hard (m/s, m/s each second). */
const PARKED = 2.5;
const SLITHER = 6;

/** What a car throws an animal with: most of its own speed, and up over the bumper. */
export const carThrow = (speed: number, share = 0.85): { push: number; up: number } => ({
  push: Math.min(12, speed * share),
  up: Math.min(5.6, 1.6 + speed * 0.36),
});

/** One tick. True while it is up on a car: nobody finds their feet there. */
export function toss(world: World, b: Loose): boolean {
  b.vy -= 9.8 * DT;
  b.x += b.vx * DT;
  b.y += b.vy * DT;
  b.z += b.vz * DT;
  let on = false;
  // Lying on the road it goes under the car, between the wheels.
  if (b.y > 0.05)
    for (const car of world.cars) {
      if (Math.hypot(b.x - car.pos.x, b.z - car.pos.z) > 5) continue;
      const c = { ...carSolid(car), y: 0 };
      const ball = { ...b, y: b.y + BALL };
      if (!ballOnCar(c, ball, BALL)) continue;
      Object.assign(b, ball, { y: Math.max(0, ball.y - BALL) });
      b.vy = Math.min(b.vy, UP_MOST);
      if (b.y < UP_ON) continue;
      on = true;
      const s = Math.sin(car.yaw);
      const k = Math.cos(car.yaw);
      // The paint drags it along with the car.
      b.vx = s * car.speed + (b.vx - s * car.speed) * PAINT;
      b.vz = k * car.speed + (b.vz - k * car.speed) * PAINT;
      if (Math.abs(car.speed) > PARKED) continue;
      const lx = (b.x - car.pos.x) * k - (b.z - car.pos.z) * s;
      const lz = (b.x - car.pos.x) * s + (b.z - car.pos.z) * k;
      const nose = lz > 1.2;
      const way = Math.sign(lx) || 1;
      b.vx += (nose ? s : k * way) * SLITHER * DT;
      b.vz += (nose ? k : -s * way) * SLITHER * DT;
    }
  if (b.y <= 0) {
    b.y = b.vy = 0;
    b.vx *= GRASS;
    b.vz *= GRASS;
    if (Math.hypot(b.vx, b.vz) < 0.05) b.vx = b.vz = 0;
  }
  return on;
}
