import { clamp, damp, wrapAngle } from '@ci/shared';
import type { Frame } from '@ci/sim';

/**
 * What a car does to the camera of whoever sits in it (Eric, Dec 25: "faster driving"). A seated officer has
 * no speed of their own, so at 24 m/s the picture was as still as in a parked car. Drawn only: nothing here
 * touches the sim, so co-op stays in step.
 */

/** The car somebody sits in, as far as the camera cares. */
export type Ride = { speed: number; yaw: number };

/** Degrees the view widens by at top speed. */
export const RIDE_FOV = 11;
/** Speed (m/s) where it starts, and where it is all there. */
const FROM = 6;
const FULL = 21;
/** Most the body slides across the seat (m), and most the head tips (rad), in a corner. */
export const MAX_SWAY = 0.07;
export const MAX_TIP = 0.06;
/** A change of speed this sudden (m/s²) is a crash, which has its own shove. */
const HIT = 40;

/** The car this officer sits in: the nearest one, as the frames do not say which. */
export function rideOf(f: Pick<Frame, 'cars'>, o: Frame['officer']): Ride | undefined {
  if (!o.seated) return undefined;
  let best: Ride | undefined;
  let near = 2.4;
  for (const c of f.cars ?? []) {
    const d = Math.hypot(c.pos.x - o.pos.x, c.pos.z - o.pos.z);
    if (d < near) [near, best] = [d, c];
  }
  return best;
}

export type RideOut = {
  /** World offset of the eye (m). */
  x: number;
  y: number;
  z: number;
  pitch: number;
  roll: number;
  fov: number;
};

export function createRideFeel() {
  let last: Ride | undefined;
  let wide = 0;
  /** Smoothed acceleration (m/s²): along the car, and toward its left. */
  let long = 0;
  let lat = 0;
  let time = 0;
  return {
    reset(): void {
      last = undefined;
      wide = long = lat = time = 0;
    },
    /** `look`: which way the officer faces (a passenger looking out of the side feels a corner as a nod). */
    update(ride: Ride | undefined, look: number, dt: number, comfort: number): RideOut {
      if (dt > 0) {
        time += dt;
        const acc = ride && last ? (ride.speed - last.speed) / dt : 0;
        const turn = ride && last ? wrapAngle(ride.yaw - last.yaw) / dt : 0;
        last = ride && { speed: ride.speed, yaw: ride.yaw };
        const speed = Math.abs(ride?.speed ?? 0);
        wide = damp(wide, clamp((speed - FROM) / (FULL - FROM), 0, 1), 2.5, dt);
        if (Math.abs(acc) < HIT) long = damp(long, acc, 6, dt);
        lat = damp(lat, clamp((ride?.speed ?? 0) * turn, -25, 25), 6, dt);
      }
      const yaw = last?.yaw ?? 0;
      // Out of the corner, and back into the seat under throttle.
      const side = clamp(-lat * 0.006, -MAX_SWAY, MAX_SWAY) * comfort;
      const back = clamp(-long * 0.004, -0.04, 0.04) * comfort;
      const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)];
      const tip = clamp(lat * 0.005, -MAX_TIP, MAX_TIP) * comfort;
      const nod = clamp(long * 0.003, -0.03, 0.03) * comfort;
      // The camera looks down -z and the car drives along +z, so straight ahead is half a turn off.
      const off = look - yaw - Math.PI;
      // The road under the wheels: two beats that never line up, so it does not read as a wobble.
      const shake = wide * 0.0035 * comfort;
      return {
        x: cos * side + sin * back,
        y: (Math.sin(time * 71) + Math.sin(time * 47)) * shake,
        z: -sin * side + cos * back,
        pitch: nod * Math.cos(off) + tip * Math.sin(off) + Math.sin(time * 59) * shake * 0.4,
        roll: -tip * Math.cos(off) + nod * Math.sin(off),
        fov: wide * RIDE_FOV * comfort,
      };
    },
  };
}
