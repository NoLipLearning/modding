import * as THREE from 'three';

/**
 * The town's fixed cameras for the incident video (plan V6): the security cameras of the shops
 * (Quik Fuel, the donut shop, the Alibi Inn) and the fall cam, a bodycam lying on its side.
 */

/** The shop a call happened at, as its security camera's tag ("QUIK FUEL"); null where there is no camera. */
export function securityTag(
  site: { id: string; address?: string } | null | undefined,
  levelId: string,
): string | null {
  const s = `${levelId} ${site?.id ?? ''} ${site?.address ?? ''}`.toLowerCase();
  if (s.includes('quik') || s.includes('gas-station')) return 'QUIK FUEL';
  if (s.includes('donut')) return 'PROBABLE CAUSE DONUTS';
  if (s.includes('alibi') || s.includes('motel')) return 'ALIBI INN OFFICE';
  return null;
}

export type FixedShot = { pos: THREE.Vector3; look: THREE.Vector3 };

/** Directions tried around the action (radians), the mounting heights and distances (metres). */
const AROUND = [0.6, 2.2, 3.9, 5.4, 1.4, 3.0, 4.7, 0];
const HEIGHT = 3.1;
const DIST = [7, 5, 3.6];

/**
 * Where a camera bolted under the eaves would see all of `targets` (people's chests and heads) with
 * nothing in the way: tried around their middle, near walls first (that is where shops mount them).
 * Null when no spot sees everyone, so the video stays on the bodycam instead of showing a wall.
 */
export function placeSecurityCam(level: THREE.Object3D, targets: readonly THREE.Vector3[]): FixedShot | null {
  if (!targets.length) return null;
  const mid = new THREE.Vector3();
  for (const t of targets) mid.add(t);
  mid.divideScalar(targets.length);
  const look = new THREE.Vector3(mid.x, 1.0, mid.z);
  level.updateMatrixWorld();
  const ray = new THREE.Raycaster();
  const dir = new THREE.Vector3();
  const clear = (from: THREE.Vector3) =>
    targets.every((t) => {
      dir.subVectors(t, from);
      const len = dir.length();
      ray.set(from, dir.divideScalar(len));
      ray.far = len - 0.3;
      return !ray
        .intersectObject(level, true)
        .some((h) => h.object.visible && (h.object as THREE.Mesh).isMesh);
    });
  for (const d of DIST)
    for (const a of AROUND) {
      const pos = new THREE.Vector3(mid.x + Math.sin(a) * d, HEIGHT, mid.z + Math.cos(a) * d);
      if (clear(pos)) return { pos, look };
    }
  return null;
}

/** The fall cam: where the bodycam came to rest when its officer went down (on its side, facing the way they fell). */
export function fallShot(
  pos: { x: number; z: number },
  yaw: number,
): { pos: THREE.Vector3; rot: THREE.Euler } {
  return {
    pos: new THREE.Vector3(pos.x - Math.sin(yaw) * 0.3, 0.22, pos.z - Math.cos(yaw) * 0.3),
    rot: new THREE.Euler(0.05, yaw, Math.PI / 2 - 0.12, 'YXZ'),
  };
}
