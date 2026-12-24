import type * as THREE from 'three';
import type { Frame } from '@ci/sim';

/** How wide a racing drone sees (degrees, up and down), and a little wider the faster it goes. */
export const FPV_FOV = 88;

/** Puts the camera in the drone. The motors shake it a little, `shake` 0 to 1 is the player's own setting. */
export function fpvCamera(
  cam: THREE.PerspectiveCamera,
  f: NonNullable<Frame['fpv']>,
  t: number,
  shake: number,
): void {
  const buzz = (0.0012 + f.throttle * 0.0022 + f.snow * 0.012) * shake;
  cam.position.set(f.pos.x, f.pos.y + 0.05, f.pos.z);
  cam.rotation.set(
    f.pitch + Math.sin(t * 97) * buzz,
    f.yaw + Math.sin(t * 83 + 1) * buzz,
    f.roll + Math.sin(t * 71 + 2) * buzz * 1.4,
    'YXZ',
  );
  const fov = FPV_FOV + Math.min(12, f.speed * 0.6);
  if (Math.abs(cam.fov - fov) > 0.05) {
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }
}
