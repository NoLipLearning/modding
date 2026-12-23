import * as THREE from 'three';
import { smokeReach, type Frame } from '@ci/sim';

/** What the bodycam pass needs to fill the picture with smoke. */
export type SmokeLook = {
  /** Each fire's smoke: x, z, how far it reaches, how thick it is (0 to 1). */
  banks: THREE.Vector4[];
  /** Where the camera is, and how wide it sees (tangents of half its angles). */
  eye: THREE.Matrix4;
  lens: THREE.Vector2;
};
const look: SmokeLook = {
  banks: Array.from({ length: 4 }, () => new THREE.Vector4()),
  eye: new THREE.Matrix4(),
  lens: new THREE.Vector2(),
};

/** The smoke in a frame as `cam` sees it, or null when the air is clear (which then costs nothing). */
export function smokeSeen(f: Frame | null | undefined, cam: THREE.PerspectiveCamera): SmokeLook | null {
  // The four that reach furthest: with more alight than that, the rest are inside those.
  const worst = (f?.fires ?? [])
    .map((x) => ({ x, r: smokeReach(x.size, x.age, x.out) }))
    .sort((a, b) => b.r - a.r);
  // Several fires share one cloud, or nobody would see the fight inside it.
  const share = 1 / Math.sqrt(Math.max(1, worst.filter((o) => o.r > 0.5).length));
  let any = false;
  look.banks.forEach((b, i) => {
    const { x, r } = worst[i] ?? { x: undefined, r: 0 };
    if (!x || r < 0.5) return void b.set(0, 0, 0, 0);
    any = true;
    // Water on it makes it worse, and it is thickest once they have drowned it.
    b.set(x.x, x.z, r * 1.15, share * (x.out === undefined ? 0.35 + 0.3 * Math.min(1, x.steam) : 0.8));
  });
  if (!any) return null;
  cam.updateMatrixWorld();
  look.eye.copy(cam.matrixWorld);
  const t = Math.tan((cam.fov * Math.PI) / 360) / cam.zoom;
  look.lens.set(t * cam.aspect, t);
  return look;
}
