import type * as THREE from 'three';
import { createPuffs } from './smokePuffs';
import { groundY } from './terrain';

type Car = { pos: { x: number; z: number }; yaw: number; speed: number };
/** Seconds between puffs from one car: a wisp off each back wheel, not a fog bank. */
const EVERY = 0.09;

/** Pale smoke off the back tyres of a sliding car. Drawn only. */
export function createTyreSmoke(parent: THREE.Object3D) {
  const puffs = createPuffs(44);
  puffs.mesh.name = 'tyreSmoke';
  parent.add(puffs.mesh);
  let last = -1;
  let was = -1;
  return {
    from(car: Car, t: number): void {
      if (t < last) last = -1;
      if (t - last < EVERY) return;
      last = t;
      const [s, c] = [Math.sin(car.yaw), Math.cos(car.yaw)];
      for (const side of [-0.8, 0.8]) {
        const x = car.pos.x - s * 1.42 + c * side;
        const z = car.pos.z - c * 1.42 - s * side;
        puffs.add(x, groundY(x, z) + 0.12, z, {
          up: 0.5 + Math.random() * 0.4,
          vx: (Math.random() - 0.5) * 0.8,
          vz: (Math.random() - 0.5) * 0.8,
          r: 0.16,
          grow: 0.4 + Math.random() * 0.2,
          life: 0.7 + Math.random() * 0.5,
          color: 0xc3c6ca,
        });
      }
    },
    apply(t: number, eye?: { x: number; z: number }): void {
      const dt = t - was;
      was = t;
      // A replay jumped or went back: start clean.
      if (dt < 0 || dt > 0.5) return puffs.clear();
      if (puffs.count()) puffs.update(dt, eye && { x: eye.x, y: 1.3, z: eye.z });
    },
    clear: () => puffs.clear(),
  };
}
