import type * as THREE from 'three';
import { fpvPilot, type Frame } from '@ci/sim';

/** How wide a racing drone sees (degrees, up and down), and a little wider the faster it goes. */
export const FPV_FOV = 88;

type Spot = { x: number; y: number; z: number };

/** Where everybody who flies one stands. */
export const crewSpots = (f: Frame): Spot[] =>
  [f.officer, ...(f.others ?? [])].filter((_, i) => i === 0 || fpvPilot(f.fpv, i)).map((o) => o.pos);

/** The opening is seen from in front of him: the call comes in, goggles on, and the drone goes up behind his back. */
function opening(cam: THREE.PerspectiveCamera, crew: readonly Spot[], t: number): void {
  // They stand in a row beside the car: from the middle of it, and far enough back for everybody.
  const at = { ...crew[0]! };
  at.z = crew.reduce((sum, o) => sum + o.z, 0) / crew.length;
  const wide = Math.max(...crew.map((o) => Math.abs(o.z - at.z)));
  const k = Math.min(1, t / 12);
  const up = Math.max(0, Math.min(1, (t - 8.8) / 1.6));
  const s = up * up * (3 - 2 * up);
  cam.position.set(at.x + 2.6 + wide * 1.05 - 0.35 * k, at.y + 1.3 - 0.12 * s, at.z - 0.62 + 0.1 * k);
  cam.lookAt(at.x, at.y + 1.1 + 0.3 * s, at.z - 0.02);
  if (cam.fov === 52) return;
  cam.fov = 52;
  cam.updateProjectionMatrix();
}

/** Puts the camera in the drone. The motors shake it a little, `shake` 0 to 1 is the player's own setting. `crew`: where the pilots stand. */
export function fpvCamera(
  cam: THREE.PerspectiveCamera,
  f: NonNullable<Frame['fpv']>,
  t: number,
  shake: number,
  crew: readonly Spot[],
): void {
  if (f.phase === 'open') return opening(cam, crew, t - f.at);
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
