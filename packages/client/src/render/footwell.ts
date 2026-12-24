import type { Kit } from './carKit';

/** Lower in front of the front seats, for shins to hang down: from `back` to `front`, metal and carpet. */
export const FOOTWELL = { back: 0.06, front: 0.88, under: 0.25, metal: 0.3, top: 0.325 } as const;
/** The dark under a car, low where the footwell is. */
export function underCar(k: Kit): void {
  k.box('dark', 1.4, 0.25, 2.05, 0, 0.275, -1.025);
  k.box('dark', 1.4, 0.13, 1, 0, 0.215, 0.5);
  k.box('dark', 1.4, 0.25, 1.05, 0, 0.275, 1.525);
}
/** Two pedals under the driver's soles, square to the shins; `z` is where the seat is. */
export const PEDALS = [-0.115, 0.115].map((x) => ({ x, y: 0.37, z: 0.445, tilt: 0.97 }));
