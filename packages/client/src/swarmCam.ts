import * as THREE from 'three';
import { SWARM_STRIDE, type Frame } from '@ci/sim';

/** Where the camera is and what it looks at on the way in: the lot, the front, the tanks, then the officer's own eyes. */
const FROM = [
  [44, -10.6, 72],
  [27, -8.5, 55],
  [4, -1, 45],
  [-12, 9, 30],
  [-8, 12, 21],
] as const;
const AT = [
  [2, -6.5, 22],
  [-1, -6, 22],
  [-7, 0, 14],
  [-23, 7, -14],
  [-23, 8.4, -15],
] as const;
const v3 = (p: readonly [number, number, number]) => new THREE.Vector3(...p);
const m = new THREE.Matrix4();
const ease = (k: number) => k * k * (3 - 2 * k);

/** Flies in from the parking lot. `k` 0 to 1; at 1 the camera is where the officer has it. */
export function swarmOpen(cam: THREE.PerspectiveCamera, k: number): void {
  const own = cam.position.clone();
  const look = own.clone().add(new THREE.Vector3(0, 0, -6).applyQuaternion(cam.quaternion));
  const pos = new THREE.CatmullRomCurve3([...FROM.map(v3), own], false, 'centripetal');
  const at = new THREE.CatmullRomCurve3([...AT.map(v3), look], false, 'centripetal');
  const u = Math.min(1, 0.35 * k + 0.65 * ease(k));
  pos.getPoint(u, cam.position);
  const to = at.getPoint(u);
  m.lookAt(cam.position, to, cam.up);
  cam.quaternion.setFromRotationMatrix(m);
}

/** How long the picture is pulled in on the first ones, and by how much. */
const ZOOM_IN = 0.5;
export const ZOOM_S = 5.6;
export const ZOOM_FOV = 27;

/**
 * The slow zoom on the first wave: `k` is how far in (0 to 1), and `yaw`, `pitch` where to look, while there is
 * something out there to look at.
 */
export function swarmZoom(f: Frame, eye: { x: number; y: number; z: number }) {
  const s = f.swarm;
  if (!s || s.n !== 1 || s.phase !== 'wave') return undefined;
  const t = f.t - s.at - ZOOM_IN;
  if (t < 0 || t > ZOOM_S) return undefined;
  let [x, y, z, n] = [0, 0, 0, 0];
  for (let i = 0; i < s.list.length; i += SWARM_STRIDE) {
    if (s.list[i + 8] !== 0) continue;
    x += s.list[i + 2]!;
    y += s.list[i + 3]!;
    z += s.list[i + 4]!;
    n++;
  }
  if (!n) return undefined;
  const [dx, dy, dz] = [x / n - eye.x, y / n - eye.y, z / n - eye.z];
  return {
    k: ease(Math.min(1, t / 3.4)) * ease(Math.min(1, (ZOOM_S - t) / 0.7)),
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
  };
}
