import * as THREE from 'three';
import type { SimEvent } from '@ci/shared';
import { elsewhere } from './elsewhere';

type Shot = Pick<Extract<SimEvent, { type: 'shot' }>, 'dir' | 'gun' | 't'>;

/** A beanbag round leaves the shotgun with the shotgun's flame. */
export const bagShot = ({ a, b, t }: Extract<SimEvent, { type: 'beanbag' }>): Shot => ({
  dir: { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z },
  gun: 'shotgun',
  t,
});

export type FlashLights = {
  /** Muzzle flash at a world position; `which` 0 = officer, 1 = driver. `shot`: the round that was fired, for its flame. */
  flash(pos: THREE.Vector3Like, which: 0 | 1, shot?: Shot): void;
  update(dt: number): void;
};

export function createFlashLights(scene: THREE.Scene): FlashLights {
  const lights = [
    new THREE.PointLight(0xffc070, 0, 14, 2),
    new THREE.PointLight(0xffc070, 0, 14, 2),
  ] as const;
  scene.add(...lights);
  const flame = elsewhere.muzzle?.();
  if (flame) scene.add(flame.mesh);
  return {
    flash(pos, which, shot) {
      if (shot) flame?.shot(pos, shot);
      lights[which].position.set(pos.x, pos.y, pos.z);
      lights[which].intensity = 25;
    },
    update(dt) {
      flame?.update(dt);
      for (const l of lights) l.intensity = Math.max(0, l.intensity - dt * 330);
    },
  };
}
