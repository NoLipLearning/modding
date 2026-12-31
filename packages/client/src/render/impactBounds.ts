import * as THREE from 'three';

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
  }
>();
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
    for (let start = 0; start < n; start += STEP) {
      const box = new THREE.Box3(),
        end = Math.min(n, start + STEP);
      for (let i = start; i < end; i++) box.expandByPoint(v.fromBufferAttribute(pos, idx ? idx.getX(i) : i));
      boxes.push(box);
    }
    entry = { pos, index: idx, pv: pos.version, iv: idx?.version, boxes };
    ranges.set(g, entry);
  }
  // Preserve pane indices, original hit ordering and shared geometry.
  const saved = g.drawRange;
  try {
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
