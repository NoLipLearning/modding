import * as THREE from 'three';
import { hitPass, hits as host } from './hitPass';

// Only inspect runs of triangles that overlap the short impact segment.
// Hold bounds weakly so unloading the building releases its index.
const STEP = 96 * 3;
const ranges = new WeakMap<
  THREE.BufferGeometry,
  {
    pos: THREE.BufferAttribute;
    index: THREE.BufferAttribute | null;
    pv: number;
    iv: number | undefined;
    boxes: THREE.Box3[];
    /** In the Unity version C# has the boxes (HitHost.cs), under this number. */
    id: number;
  }
>();
const gone = host && new FinalizationRegistry<number>((id) => host!.Forget(id));
/** The most runs C# hands back. */
const RUNS = 32;
const listed = (a: ArrayLike<number> | undefined) =>
  !a || a instanceof Uint16Array || a instanceof Uint32Array;
const inv = new THREE.Matrix4(),
  a = new THREE.Vector3(),
  b = new THREE.Vector3(),
  v = new THREE.Vector3();
const segment = new THREE.Box3();
function cast(m: THREE.Mesh, ray: THREE.Raycaster, out: THREE.Intersection[]) {
  if (!m.layers.test(ray.layers)) return;
  const g = m.geometry,
    pos = g.attributes.position,
    idx = g.index;
  const n = idx?.count ?? pos?.count ?? 0;
  if (
    !Number.isFinite(ray.far) ||
    Array.isArray(m.material) ||
    n < STEP * 8 ||
    m.raycast !== THREE.Mesh.prototype.raycast ||
    !(pos instanceof THREE.BufferAttribute) ||
    g.morphAttributes.position?.length ||
    g.drawRange.start !== 0 ||
    g.drawRange.count < n ||
    n % 3 ||
    pos.usage !== THREE.StaticDrawUsage ||
    (idx && idx.usage !== THREE.StaticDrawUsage)
  ) {
    m.raycast(ray, out);
    return;
  }
  inv.copy(m.matrixWorld).invert();
  if (inv.elements[15] === 0) {
    m.raycast(ray, out);
    return;
  }
  ray.ray.at(ray.near, a).applyMatrix4(inv);
  ray.ray.at(ray.far, b).applyMatrix4(inv);
  segment.makeEmpty().expandByPoint(a).expandByPoint(b).expandByScalar(1e-6);
  let entry = ranges.get(g);
  if (
    !entry ||
    entry.pos !== pos ||
    entry.index !== idx ||
    entry.pv !== pos.version ||
    entry.iv !== idx?.version
  ) {
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (g.boundingSphere && !segment.intersectsSphere(g.boundingSphere)) return;
    if (g.boundingBox && !segment.intersectsBox(g.boundingBox)) return;
    const boxes: THREE.Box3[] = [];
    const id =
      host && pos.array instanceof Float32Array && pos.itemSize === 3 && listed(idx?.array)
        ? host.Boxes(pos.array, (idx?.array as Uint16Array | undefined) ?? null)
        : 0;
    for (let start = 0; !id && start < n; start += STEP) {
      const box = new THREE.Box3(),
        end = Math.min(n, start + STEP);
      for (let i = start; i < end; i++) box.expandByPoint(v.fromBufferAttribute(pos, idx ? idx.getX(i) : i));
      boxes.push(box);
    }
    entry = { pos, index: idx, pv: pos.version, iv: idx?.version, boxes, id };
    ranges.set(g, entry);
    if (id) gone!.register(entry, id);
  }
  // Preserve pane indices, original hit ordering and shared geometry.
  const saved = g.drawRange;
  try {
    if (entry.id) {
      const d = hitPass!.data;
      const { min, max } = segment;
      [d[0], d[1], d[2], d[3], d[4], d[5], d[6]] = [entry.id, min.x, min.y, min.z, max.x, max.y, max.z];
      const many = hitPass!.run(9, 7, 1 + RUNS * 2)[0]!;
      // More than it hands back never happens with a segment this short; then all of it is looked at.
      if (many > RUNS) return void m.raycast(ray, out);
      const ways = d.slice(1, 1 + many * 2);
      for (let i = 0; i < ways.length; i += 2) {
        const start = ways[i]! * STEP;
        g.drawRange = { start, count: Math.min(n, ways[i + 1]! * STEP) - start };
        m.raycast(ray, out);
      }
      return;
    }
    const boxes = entry.boxes;
    for (let i = 0; i < boxes.length;) {
      if (!segment.intersectsBox(boxes[i]!)) {
        i++;
        continue;
      }
      const start = i++ * STEP;
      while (i < boxes.length && segment.intersectsBox(boxes[i]!)) i++;
      g.drawRange = { start, count: Math.min(n, i * STEP) - start };
      m.raycast(ray, out);
    }
  } finally {
    g.drawRange = saved;
  }
}
export function impactHits(meshes: THREE.Mesh[], ray: THREE.Raycaster) {
  const hits: THREE.Intersection[] = [];
  for (const m of meshes) cast(m, ray, hits);
  return hits.sort((a, b) => a.distance - b.distance);
}
