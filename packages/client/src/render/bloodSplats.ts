import { viewPass } from './viewPass';
const ground = viewPass('ground', 4801);
import * as THREE from 'three';
import { groundY, layOnHill } from './terrain';

/**
 * The blood splashed on the ground round whoever was hit. Each splash used to be a mesh of its own
 * (with two more on top in the comic look), so every splash was another draw call: a horde round
 * piled up hundreds of them and got laggier wave after wave (Eric, Dec 19). Now each shape is one
 * instanced mesh, so the whole floor of splashes costs a handful of draw calls however red it gets.
 * The oldest splash is reused once `max` are down, as before.
 */
export type BloodSplats = {
  /** A splash `s` metres across. `turn` and `stretch` make a streak pointing the way it flew. */
  add(x: number, z: number, s: number, turn?: number, stretch?: number): void;
  reset(): void;
  /** Splashes on show. */
  count(): number;
  /** Draw calls the splashes cost (tests). */
  meshes(): readonly THREE.InstancedMesh[];
};

const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);

export function createBloodSplats(
  scene: THREE.Scene,
  opts: {
    max: number;
    /** Round splash shapes (one is picked at random) and the streak. */
    blobs: readonly THREE.BufferGeometry[];
    streak: THREE.BufferGeometry;
    blood: THREE.Material;
    /** The comic look: a dark ink rim under each splash and a little shine on top. */
    comic?: { ink: THREE.Material; shine: THREE.Material; disc: THREE.BufferGeometry };
  },
): BloodSplats {
  const { max } = opts;
  const shapes = [...opts.blobs, opts.streak];
  const make = (geo: THREE.BufferGeometry, mat: THREE.Material) => {
    const m = new THREE.InstancedMesh(geo, mat, max);
    for (let i = 0; i < max; i++) m.setMatrixAt(i, HIDDEN);
    // Only slots in use are drawn: with no blood down, a splash shape costs nothing at all (all the
    // hidden ones together were about 25,000 triangles in every view of a clean town).
    m.count = 0;
    m.frustumCulled = false;
    m.receiveShadow = true;
    scene.add(m);
    return m;
  };
  const blood = shapes.map((g) => make(g, opts.blood));
  const ink = opts.comic ? shapes.map((g) => make(g, opts.comic!.ink)) : [];
  const shine = opts.comic ? make(opts.comic.disc, opts.comic.shine) : null;
  // Children used to sit under each splash mesh: the ink rim a touch bigger and below, the shine
  // small and off to one side, above.
  const inkLocal = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 0, -0.002),
    new THREE.Quaternion(),
    new THREE.Vector3(1.22, 1.22, 1.22),
  );
  const shineLocal = new THREE.Matrix4().compose(
    new THREE.Vector3(-0.2, 0.25, 0.002),
    new THREE.Quaternion(),
    new THREE.Vector3(0.16, 0.1, 1),
  );
  /** Which shape each slot is drawn with (-1: empty). */
  const shapeOf = new Int8Array(max).fill(-1);
  let head = 0;
  let used = 0;
  const m = new THREE.Matrix4();
  const child = new THREE.Matrix4();
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const sc = new THREE.Vector3();
  const touched = new Set<THREE.InstancedMesh>();
  const put = (mesh: THREE.InstancedMesh, i: number, mat: THREE.Matrix4) => {
    mesh.setMatrixAt(i, mat);
    if (mat !== HIDDEN) mesh.count = Math.max(mesh.count, i + 1);
    touched.add(mesh);
  };
  const flush = () => {
    for (const mesh of touched) mesh.instanceMatrix.needsUpdate = true;
    touched.clear();
  };
  return {
    add(x, z, s, turn, stretch = 1) {
      const i = head++ % max;
      used = Math.min(max, used + 1);
      if (ground) {
        ground.data.set([x, z, head, opts.blobs.length]);
        ground.run(3, 4, 4);
      }
      const shape =
        turn === undefined
          ? (ground?.data[0] ?? Math.floor(Math.random() * opts.blobs.length))
          : shapes.length - 1;
      const old = shapeOf[i]!;
      if (old >= 0 && old !== shape) {
        put(blood[old]!, i, HIDDEN);
        if (ink[old]) put(ink[old]!, i, HIDDEN);
      }
      shapeOf[i] = shape;
      e.set(-Math.PI / 2, 0, turn ?? ground?.data[1] ?? Math.random() * Math.PI * 2);
      m.compose(
        p.set(x, groundY(x, z) + (ground?.data[2] ?? 0.008 + Math.random() * 0.003), z),
        layOnHill(q.setFromEuler(e), x, z),
        sc.set(s * (turn === undefined ? (ground?.data[3] ?? 1 + Math.random() * 0.6) : stretch), s, 1),
      );
      put(blood[shape]!, i, m);
      if (ink[shape]) put(ink[shape]!, i, child.multiplyMatrices(m, inkLocal));
      if (shine) put(shine, i, child.multiplyMatrices(m, shineLocal));
      flush();
    },
    reset() {
      for (let i = 0; i < max; i++) {
        const k = shapeOf[i]!;
        if (k < 0) continue;
        put(blood[k]!, i, HIDDEN);
        if (ink[k]) put(ink[k]!, i, HIDDEN);
        if (shine) put(shine, i, HIDDEN);
      }
      flush();
      for (const mesh of [...blood, ...ink, ...(shine ? [shine] : [])]) mesh.count = 0;
      shapeOf.fill(-1);
      head = 0;
      used = 0;
    },
    count: () => used,
    meshes: () => [...blood, ...ink, ...(shine ? [shine] : [])],
  };
}
