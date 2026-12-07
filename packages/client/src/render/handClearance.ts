import * as THREE from 'three';
import { raycast, type World } from '@ci/sim';

// Straight ahead, and toward where the tool sits (right and down): the nearest thing along any of them counts.
const DIRS = [
  new THREE.Vector3(0, 0, -1),
  new THREE.Vector3(0.14, -0.1, -1).normalize(),
  new THREE.Vector3(0.3, -0.24, -1).normalize(),
];
const dir = new THREE.Vector3();

/**
 * Metres from the camera to the nearest wall, car, door or person in front of the tool in the
 * hand (Infinity when the way is clear), so the tool can pull in instead of poking through it.
 */
export function toolClearance(world: World, from: THREE.Vector3, facing: THREE.Quaternion): number {
  let best = Infinity;
  for (const d of DIRS) {
    dir.copy(d).applyQuaternion(facing);
    const hit = raycast(world, from, dir, 1.5);
    if (hit) best = Math.min(best, hit.dist);
  }
  return best;
}

const AHEAD = new THREE.Vector3(0, 0, -1);

/** Metres to whatever the flashlight beam lands on, out to 4.5 m (Infinity beyond): the beam dims up close. */
export function beamClearance(world: World, from: THREE.Vector3, facing: THREE.Quaternion): number {
  dir.copy(AHEAD).applyQuaternion(facing);
  return raycast(world, from, dir, 4.5)?.dist ?? Infinity;
}
