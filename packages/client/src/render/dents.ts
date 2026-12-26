import * as THREE from 'three';

/** Where a car was hit, in its own space (left, front), and how deep (0 to 1). */
export type Dent = { x: number; z: number; deep: number };

const v = new THREE.Vector3();
const FRONT = 2.4;

/** The same wobble for the same spot, so the metal creases instead of bulging. */
const crease = (y: number, x: number, z: number) =>
  0.72 + 0.28 * Math.sin(y * 23 + x * 9) * Math.sin(x * 17 + z * 21 + 1.3);

/**
 * Pushes a car's panels in where it was hit. A hit on either end crumples that whole end, deepest at
 * the spot, and shoves the bonnet up; one on a side leaves a bowl. Every mesh keeps its own copy of
 * its shape, so other cars built from the same parts stay straight.
 */
export function dentCar(car: THREE.Object3D, dents: readonly Dent[]): void {
  car.updateMatrixWorld(true);
  const inv = car.matrixWorld.clone().invert();
  car.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh || m.userData.noDent) return;
    const to = inv.clone().multiply(m.matrixWorld);
    const back = to.clone().invert();
    const was = m.geometry;
    const src = was.getAttribute('position');
    if (!src) return;
    let geo: THREE.BufferGeometry | null = null;
    for (let i = 0; i < src.count; i++) {
      v.fromBufferAttribute(src as THREE.BufferAttribute, i).applyMatrix4(to);
      const [x0, y0, z0] = [v.x, v.y, v.z];
      for (const d of dents) {
        const end = Math.abs(d.z) > FRONT - 0.5 ? Math.sign(d.z) : 0;
        if (end) {
          // How far into the crumple zone (0 at its edge, 1 at the bumper).
          const k = Math.max(0, Math.min(1, (v.z * end - 1.25) / 1.1));
          if (!k) continue;
          const mid = 1 - 0.45 * Math.min(1, Math.abs(v.x - d.x) / 1.1);
          v.z -= end * k * k * 0.52 * d.deep * mid * crease(y0, x0, z0);
          // The lid buckles upward, the bumper is pushed down a little.
          v.y += k * (1 - k) * (y0 > 0.75 ? 0.75 : -0.08) * d.deep * mid;
        } else {
          const r = Math.hypot(v.x - d.x, (v.y - 0.75) * 0.9, v.z - d.z) / 0.75;
          if (r < 1) v.x -= Math.sign(d.x) * (1 - r * r) * 0.2 * d.deep * crease(y0, x0, z0);
        }
      }
      if (v.x === x0 && v.y === y0 && v.z === z0) continue;
      geo ??= was.clone();
      v.applyMatrix4(back);
      geo.getAttribute('position').setXYZ(i, v.x, v.y, v.z);
    }
    if (!geo) return;
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    m.geometry = geo;
  });
}
