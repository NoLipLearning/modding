import * as THREE from 'three';

/**
 * The 3D reconstruction's cutaway: any piece of the level between the orbiting camera and the
 * people it is showing (a wall, a house, a roof) is hidden for that frame, so the action is never
 * blocked. Rays run both ways, camera to person and person to camera, so a wall the camera has
 * swung inside is caught too (its faces only show from outside).
 */
/** Seconds between recasting the cutaway's rays while the camera orbits. */
export const CUTAWAY_EVERY = 0.12;

export function createCutaway(level: THREE.Object3D) {
  const ray = new THREE.Raycaster();
  const hidden: THREE.Object3D[] = [];
  const last: THREE.Object3D[] = [];
  const dir = new THREE.Vector3();
  const hits: THREE.Intersection[] = [];
  const box = new THREE.Box3();
  /**
   * Walls, buildings, trees and roofs: taller than a person, or up overhead. Cars, furniture and
   * the ground stay, so the scene still reads (a hidden car would leave its driver floating).
   */
  const blocks = (m: THREE.Mesh): boolean => {
    const g = m.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    box.copy(g.boundingBox!).applyMatrix4(m.matrixWorld);
    return box.max.y - box.min.y > 1.9 || box.min.y > 1.9;
  };

  const cast = (from: THREE.Vector3, to: THREE.Vector3) => {
    dir.subVectors(to, from);
    const len = dir.length();
    if (len < 0.01) return;
    ray.set(from, dir.divideScalar(len));
    ray.far = len;
    hits.length = 0;
    ray.intersectObject(level, true, hits);
    for (const h of hits) {
      const o = h.object;
      if (!(o as THREE.Mesh).isMesh || !o.visible || !blocks(o as THREE.Mesh)) continue;
      o.visible = false;
      hidden.push(o);
    }
  };

  return {
    /** Hides what stands between `cam` and each of `targets` (world points), until `restore`. */
    clear(cam: THREE.Vector3, targets: readonly THREE.Vector3[]): void {
      level.updateMatrixWorld();
      for (const t of targets) {
        cast(cam, t);
        cast(t, cam);
      }
    },
    /**
     * Hides again what the last `clear` hid, without casting a single ray. Casting against the
     * whole town for every body point was what made the spin stutter, and the camera moves only a
     * little between frames, so the rays are recast a few times a second (`CUTAWAY_EVERY`).
     */
    again(): void {
      for (const o of last) {
        if (!o.visible) continue;
        o.visible = false;
        hidden.push(o);
      }
    },
    /** Shows everything `clear` or `again` hid (and remembers it for `again`). */
    restore(): void {
      for (const o of hidden) o.visible = true;
      last.length = 0;
      last.push(...hidden);
      hidden.length = 0;
    },
  };
}
