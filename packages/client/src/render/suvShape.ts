import * as THREE from 'three';
import type { Kit } from './carKit';

/**
 * The dark patrol SUV's own parts (the $80 ticket stop): the back of the car is hollow, with a hard
 * plastic bench behind the cage, and the right rear door swings. The front cabin, the wheels and the
 * footprint are the patrol sedan's, so whoever drives it sits and sees exactly as before.
 */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** The right rear door's hinge (its front edge). It swings out to +1.15 rad. */
export const SUV_REAR_DOOR = V(-0.93, 0.62, -0.32);
/** Top of the back bench where a prisoner sits, and how far forward of the back it is. */
export const SUV_BENCH = { y: 0.86, z: -1.12 };
/** Back end of the rear door. */
const DOOR_Z = -1.32;
const BELT = 0.96;

/** A rear door about its hinge at `o`, on side `s` (+1 the driver's). */
export function suvRearDoor(k: Kit, s: number, o: THREE.Vector3, roof: number): void {
  const X = (wx: number) => o.x + s * (wx - 0.93);
  const Y = (wy: number) => o.y + wy - 0.62;
  const Z = (wz: number) => o.z + wz + 0.32;
  const mid = (-0.32 + DOOR_Z) / 2;
  const long = -0.32 - DOOR_Z;
  k.box('door', 0.05, 0.6, long, X(0.925), Y(0.66), Z(mid));
  k.box('lining', 0.05, 0.54, long - 0.04, X(0.88), Y(0.68), Z(mid));
  k.box('chrome', 0.03, 0.03, 0.17, X(0.96), Y(0.86), Z(DOOR_Z + 0.17));
  // The window frame, leaning in with the side of the car, and barred: it is a police car.
  const top = roof - 0.08;
  const lean = (y: number) => 0.82 - ((y - BELT) / (roof - 0.03 - BELT)) * 0.1;
  const at = (y: number, z: number) => V(X(lean(y)), Y(y), Z(z));
  k.strut('trim', at(BELT, -0.36), at(top, -0.36), 0.05, 0.05);
  k.strut('trim', at(BELT, DOOR_Z + 0.03), at(top, DOOR_Z + 0.03), 0.05, 0.05);
  k.strut('trim', at(top, -0.36), at(top, DOOR_Z + 0.03), 0.05, 0.05);
  k.strut('trim', V(X(0.9), Y(BELT), Z(-0.34)), V(X(0.9), Y(BELT), Z(DOOR_Z)), 0.05, 0.1);
  for (const y of [1.15, 1.34, 1.53]) k.strut('push', at(y, -0.38), at(y, DOOR_Z + 0.05), 0.014, 0.014);
  k.quad(
    'tint2',
    at(0.97, -0.36),
    at(top, -0.36),
    at(top, DOOR_Z + 0.03),
    at(0.97, DOOR_Z + 0.03),
    V(s, 0.2, 0),
  );
}

/** What the open back shows: floor, sill, bench, belts, the cage's back plate, and the cargo end. */
export function suvCabin(k: Kit, roof: number): void {
  k.box('dark', 1.7, 0.02, 0.36, 0, 0.515, -0.85);
  for (const s of [-1, 1]) k.box('chrome', 0.1, 0.02, 0.36, s * 0.87, 0.53, -0.85);
  // The bench: one moulded shell, dished for two, with a slot down the middle.
  k.box('trim', 1.6, 0.03, 0.62, 0, 0.815, -1.31);
  k.box('dark', 1.6, 0.3, 0.03, 0, 0.66, -1.01);
  for (const s of [-1, 1]) {
    k.box('seat', 0.7, 0.05, 0.44, s * 0.38, SUV_BENCH.y - 0.025, -1.23, 0.06, 0, 0);
    k.box('seat', 0.7, 0.62, 0.09, s * 0.38, 1.17, -1.5, -0.14, 0, 0);
    k.box('seat', 0.3, 0.14, 0.08, s * 0.38, 1.54, -1.55);
    k.strut('strap', V(s * 0.7, 1.5, -1.46), V(s * 0.16, 0.89, -1.4), 0.045, 0.012);
    k.box('chrome', 0.05, 0.03, 0.07, s * 0.16, 0.9, -1.38);
    // The third side window, blacked out, and its pillars.
    k.strut('paint', V(s * 0.82, BELT, DOOR_Z - 0.03), V(s * 0.72, roof - 0.05, DOOR_Z - 0.03), 0.09, 0.07);
    k.quad(
      'tint',
      V(s * 0.8, 0.97, DOOR_Z),
      V(s * 0.71, roof - 0.05, DOOR_Z),
      V(s * 0.71, roof - 0.05, -1.98),
      V(s * 0.8, 0.97, -2.2),
      V(s, 0.2, 0),
    );
    // Roof rails.
    k.box('trim', 0.04, 0.05, 2.1, s * 0.68, roof + 0.03, -0.9);
  }
  // Cage: the solid lower plate the prisoner's knees meet, and the bars above the front seats.
  k.box('push', 1.62, 0.5, 0.03, 0, 0.75, -0.69);
  for (const x of [-0.6, -0.3, 0, 0.3, 0.6]) k.box('push', 0.02, 0.3, 0.02, x, 1.6, -0.66);
  k.box('push', 1.44, 0.04, 0.04, 0, roof - 0.07, -0.66);
  // Behind the bench: a closed cargo deck, a tailgate wiper, a high brake light, a taller nose.
  k.box('dark', 1.56, 0.02, 0.66, 0, BELT + 0.012, -1.9);
  k.box('trim', 0.34, 0.02, 0.02, 0.1, 1.06, -2.2);
  k.box('tail', 0.4, 0.03, 0.03, 0, roof - 0.02, -2.08);
  k.box('paint', 1.5, 0.05, 0.22, 0, roof - 0.0, -2.0);
  k.box('paint', 1.36, 0.045, 0.95, 0, 0.965, 1.52, 0.05, 0, 0);
  k.box('dark', 1.2, 0.24, 0.05, 0, 0.72, 2.345);
  for (const y of [0.66, 0.73, 0.8]) k.box('chrome', 1.12, 0.018, 0.03, 0, y, 2.372);
}
