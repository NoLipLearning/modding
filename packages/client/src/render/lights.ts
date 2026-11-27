import * as THREE from 'three';

export type FlashLights = {
  /** Muzzle flash at a world position; `which` 0 = officer, 1 = driver. */
  flash(pos: THREE.Vector3Like, which: 0 | 1): void;
  update(dt: number): void;
};

export function createFlashLights(scene: THREE.Scene): FlashLights {
  const lights = [
    new THREE.PointLight(0xffc070, 0, 14, 2),
    new THREE.PointLight(0xffc070, 0, 14, 2),
  ] as const;
  scene.add(...lights);
  return {
    flash(pos, which) {
      lights[which].position.set(pos.x, pos.y, pos.z);
      lights[which].intensity = 25;
    },
    update(dt) {
      for (const l of lights) l.intensity = Math.max(0, l.intensity - dt * 330);
    },
  };
}
