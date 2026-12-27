import * as THREE from 'three';

/**
 * The 3D reconstruction's cutaway: any piece of the level between the orbiting camera and the
 * people it is showing (a wall, a house, a roof) is hidden for that frame, so the action is never
 * blocked. Rays run both ways, camera to person and person to camera, so a wall the camera has
 * swung inside is caught too (its faces only show from outside).
 */
/** Seconds between recasting the cutaway's rays while the camera orbits. */
export const CUTAWAY_EVERY = 0.12;

/** A big shape in pieces of this many corners, each with its own box, so a sight line skips nearly all of it. */
const PIECE = 192;
const pieces = new WeakMap<THREE.BufferGeometry, { of: string; all: THREE.Box3[] }>();
function piecesOf(g: THREE.BufferGeometry): THREE.Box3[] {
  const { position } = g.attributes;
  const of = `${(position as THREE.BufferAttribute).version},${g.index?.version}`;
  const known = pieces.get(g);
  if (known?.of === of) return known.all;
  const all: THREE.Box3[] = [];
  pieces.set(g, { of, all });
  const n = g.index?.count ?? position!.count;
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    if (i % PIECE === 0) all.push(new THREE.Box3());
    all.at(-1)!.expandByPoint(v.fromBufferAttribute(position!, g.index ? g.index.getX(i) : i));
  }
  return all;
}

const back = new THREE.Matrix4();
const local = new THREE.Ray();
/** Does the sight line meet the mesh? The same answer as `m.raycast`, sooner for the big ones. */
function meets(m: THREE.Mesh, ray: THREE.Raycaster, hits: THREE.Intersection[]): boolean {
  hits.length = 0;
  const g = m.geometry;
  const { drawRange } = g;
  const n = g.index?.count ?? g.attributes.position?.count ?? 0;
  const whole = drawRange.start === 0 && drawRange.count === Infinity;
  if (
    n <= PIECE * 4 ||
    !whole ||
    (m as THREE.InstancedMesh).isInstancedMesh ||
    (m as THREE.SkinnedMesh).isSkinnedMesh
  ) {
    m.raycast(ray, hits);
    return hits.length > 0;
  }
  local.copy(ray.ray).applyMatrix4(back.copy(m.matrixWorld).invert());
  const all = piecesOf(g);
  for (let i = 0; i < all.length && !hits.length; i++) {
    if (!local.intersectsBox(all[i]!)) continue;
    g.setDrawRange(i * PIECE, PIECE);
    m.raycast(ray, hits);
  }
  g.setDrawRange(0, Infinity);
  return hits.length > 0;
}

export function createCutaway(level: THREE.Object3D) {
  const ray = new THREE.Raycaster();
  const hidden: THREE.Object3D[] = [];
  const last: THREE.Object3D[] = [];
  const dir = new THREE.Vector3();
  const hits: THREE.Intersection[] = [];
  const box = new THREE.Box3();
  /** What may still be hidden in this picture. */
  const tall: THREE.Mesh[] = [];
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
    // Only what could be hidden is asked, and nothing twice: every triangle of the town, for every
    // sight line, stopped the picture for a fifth of a second.
    let n = 0;
    for (const m of tall) {
      if (meets(m, ray, hits)) {
        m.visible = false;
        hidden.push(m);
      } else tall[n++] = m;
    }
    tall.length = n;
  };

  return {
    /** Hides what stands between `cam` and each of `targets` (world points), until `restore`. */
    clear(cam: THREE.Vector3, targets: readonly THREE.Vector3[]): void {
      level.updateMatrixWorld();
      tall.length = 0;
      level.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.visible && blocks(m)) tall.push(m);
      });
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
