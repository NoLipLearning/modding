import * as THREE from 'three';
import type { Vec3 } from '@ci/shared';
import { H, W } from '../render/renderer';
import type { Box, Project } from './outline';

/**
 * Words stay off faces (Eric, Dec 24): the talk list looks for the nearest place where it covers nobody.
 */
/** Beyond this a face is a dot, and whoever it is stands behind the one you are talking to (metres). */
const NEAR = 5;
const _p = new THREE.Vector3();

/** Where the faces of the people near the camera are on the screen, brow to chin and ear to ear. */
export function facesOnScreen(
  people: Iterable<{ root: THREE.Object3D; head: THREE.Mesh } | null | undefined>,
  eye: Vec3,
  project: Project,
): Box[] {
  const out: Box[] = [];
  for (const h of people) {
    if (!h?.root.visible || Math.hypot(h.root.position.x - eye.x, h.root.position.z - eye.z) > NEAR) continue;
    h.head.updateWorldMatrix(true, false);
    const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
    let seen = true;
    for (let i = 0; i < 8 && seen; i++) {
      // The skull in the neck joint's space (HEAD_CENTER_Y in sculpt/anatomy.ts).
      _p.set(i & 1 ? 0.11 : -0.11, i & 2 ? 0.27 : 0.06, i & 4 ? 0.12 : -0.08).applyMatrix4(
        h.head.matrixWorld,
      );
      const s = project(_p);
      if (!s) seen = false;
      else {
        box.x0 = Math.min(box.x0, s.x);
        box.y0 = Math.min(box.y0, s.y);
        box.x1 = Math.max(box.x1, s.x);
        box.y1 = Math.max(box.y1, s.y);
      }
    }
    if (seen && box.x1 > 0 && box.x0 < W && box.y1 > 0 && box.y0 < H) out.push(box);
  }
  return out;
}

const covered = (x: number, y: number, w: number, h: number, faces: readonly Box[]) =>
  faces.reduce(
    (sum, f) =>
      sum +
      Math.max(0, Math.min(x + w, f.x1) - Math.max(x, f.x0)) *
        Math.max(0, Math.min(y + h, f.y1) - Math.max(y, f.y0)),
    0,
  );

/**
 * The first of `spots` (best liked first) where a panel of w x h covers no face, else the one that covers
 * least. `last`: the spot it had; it stays there while that is clear, so a nodding head does not make it jump.
 */
export function clearSpot(
  spots: readonly { x: number; y: number }[],
  w: number,
  h: number,
  faces: readonly Box[],
  last = 0,
): number {
  let best = 0;
  let least = Infinity;
  for (const i of [0, last, ...spots.keys()]) {
    const s = spots[i];
    if (!s) continue;
    // Going back to the first place takes a little more room than staying away from it.
    const air = i === last ? 0 : 14;
    const c = covered(s.x - air, s.y - air, w + 2 * air, h + 2 * air, faces);
    if (c === 0) return i;
    if (c < least) [best, least] = [i, c];
  }
  return best;
}
