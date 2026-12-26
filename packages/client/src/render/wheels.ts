import * as THREE from 'three';
import type { Axle } from './carKit';

/** Anything further than this between two pictures (m) is a car put somewhere else, not one that drove. */
const JUMP = 4;

/**
 * The wheels of a car, one turning piece per axle (left and right together, so a car costs only a few
 * extra draws). Parts are built where they sit on the car; the pivot is the middle of the axle.
 */
export function hangAxles(
  car: THREE.Object3D,
  axles: readonly Axle[],
  add: (into: THREE.Object3D, key: string) => void,
): (metres: number) => void {
  const turning = axles.map((a) => {
    const pivot = new THREE.Group();
    pivot.name = `axle:${a.key}`;
    pivot.position.set(0, a.r, a.z);
    const parts = new THREE.Group();
    parts.position.set(0, -a.r, -a.z);
    pivot.add(parts);
    add(parts, a.key);
    // A dent would make a turning wheel wobble like an egg.
    parts.traverse((o) => (o.userData.noDent = true));
    car.add(pivot);
    return { pivot, r: a.r };
  });
  return (metres) => {
    for (const { pivot, r } of turning) pivot.rotation.x = (pivot.rotation.x + metres / r) % (Math.PI * 2);
  };
}

/** How far a car drove, forwards (or backwards, below zero), since it was at `was`: what its wheels turn by. */
export function drove(
  was: { x: number; z: number } | undefined,
  now: { x: number; z: number },
  yaw: number,
): number {
  if (!was) return 0;
  const [dx, dz] = [now.x - was.x, now.z - was.z];
  return Math.hypot(dx, dz) > JUMP ? 0 : dx * Math.sin(yaw) + dz * Math.cos(yaw);
}
