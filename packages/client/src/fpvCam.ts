import type * as THREE from 'three';
import type { Frame } from '@ci/sim';

/** How wide a racing drone sees (degrees, up and down), and a little wider the faster it goes. */
export const FPV_FOV = 88;

/** The opening is seen from in front of him: the call comes in, goggles on, and the drone goes up behind his back. */
function opening(cam: THREE.PerspectiveCamera, at: { x: number; y: number; z: number }, t: number): void {
  const k = Math.min(1, t / 12);
  const up = Math.max(0, Math.min(1, (t - 8.8) / 1.6));
  const s = up * up * (3 - 2 * up);
  cam.position.set(at.x + 2.6 - 0.35 * k, at.y + 1.3 - 0.12 * s, at.z - 0.62 + 0.1 * k);
  cam.lookAt(at.x, at.y + 1.1 + 0.3 * s, at.z - 0.02);
  if (cam.fov === 52) return;
  cam.fov = 52;
  cam.updateProjectionMatrix();
}

/** Puts the camera in the drone. The motors shake it a little, `shake` 0 to 1 is the player's own setting. `pilot`: where he stands. */
export function fpvCamera(
  cam: THREE.PerspectiveCamera,
  f: NonNullable<Frame['fpv']>,
  t: number,
  shake: number,
  pilot: { x: number; y: number; z: number },
): void {
  if (f.phase === 'open') return opening(cam, pilot, t - f.at);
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
