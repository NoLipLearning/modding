import * as THREE from 'three';
import { GLAZING, PANES, type BodyType, type PaneName } from '@ci/sim';

/** Whether a car part is a window (each has its own copy of its shape, so it can be taken out). */
export const isGlass = (part: string | undefined): boolean =>
  part === 'glass' || part === 'glassDoor' || part === 'tint' || part === 'tint2';

/** The middle of each window the rules know of, in the car's own frame. */
export function paneMiddles(type: BodyType): Map<PaneName, THREE.Vector3> {
  const g = GLAZING[type];
  const mid = new Map<PaneName, THREE.Vector3>();
  const wide = (y: number) =>
    g.sill[1] + ((y - g.sill[0]) / (g.eave[0] - g.sill[0])) * (g.eave[1] - g.sill[1]);
  const sideways = (name: PaneName, side: typeof g.door | undefined, s: number) => {
    if (!side) return;
    const m = new THREE.Vector3();
    for (const [z, y] of side) m.add(new THREE.Vector3(s * wide(y), y, z));
    mid.set(name, m.multiplyScalar(1 / side.length));
  };
  sideways('driver', g.door, 1);
  sideways('passenger', g.door, -1);
  sideways('rearLeft', g.rear, 1);
  sideways('rearRight', g.rear, -1);
  for (const [name, e] of [
    ['front', g.front],
    ['back', g.back],
  ] as const)
    // prettier-ignore
    if (e) mid.set(name, new THREE.Vector3(0, (e.lo[1] + e.hi[1]) / 2, (e.lo[0] + e.hi[0]) / 2));
  return mid;
}

type Quad = { mesh: THREE.Mesh; base: number; whole: Float32Array };

/** Finds the drawn window (one or two faces of it) that is each window of the rules. */
export function findPanes(group: THREE.Object3D, type: BodyType): Map<PaneName, Quad[]> {
  const out = new Map<PaneName, Quad[]>();
  const mids = paneMiddles(type);
  group.updateMatrixWorld(true);
  const inv = group.matrixWorld.clone().invert();
  const m = new THREE.Matrix4();
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !isGlass(mesh.userData.part as string | undefined)) return;
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
    // Where it hangs when it is shut and wound up.
    const at = mesh.position.clone();
    mesh.position.set(0, 0, 0);
    mesh.updateMatrixWorld(true);
    m.multiplyMatrices(inv, mesh.matrixWorld);
    for (let base = 0; base + 6 <= pos.count; base += 6) {
      const lo = new THREE.Vector3(Infinity, Infinity, Infinity);
      const hi = lo.clone().negate();
      const corners = new Map<string, THREE.Vector3>();
      for (let i = 0; i < 6; i++) {
        const v = new THREE.Vector3().fromBufferAttribute(pos, base + i).applyMatrix4(m);
        corners.set(`${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`, v);
        lo.min(v);
        hi.max(v);
      }
      const mid = new THREE.Vector3();
      for (const v of corners.values()) mid.add(v);
      mid.multiplyScalar(1 / corners.size);
      for (const [name, c] of mids) {
        if (mid.distanceTo(c) > 0.09) continue;
        const whole = new Float32Array(pos.array.slice(base * 3, base * 3 + 18));
        out.set(name, [...(out.get(name) ?? []), { mesh, base, whole }]);
      }
    }
    mesh.position.copy(at);
    mesh.updateMatrixWorld(true);
  });
  return out;
}

/** Takes the broken windows out of a drawn car, and puts them back when the picture goes back in time. */
export function paneSetter(group: THREE.Object3D, type: BodyType): (broken: number) => void {
  let shown = 0;
  // Now, while its doors are shut: later one may be swinging, and its window is not where it was.
  const panes = findPanes(group, type);
  // The light on the windscreen goes with it.
  const glints: THREE.Object3D[] = [];
  group.traverse((o) => void (o.userData.part === 'glint' && glints.push(o)));
  return (broken) => {
    if (broken === shown) return;
    PANES.forEach((name, k) => {
      const out = (broken >> k) & 1;
      if (out === ((shown >> k) & 1)) return;
      for (const { mesh, base, whole } of panes.get(name) ?? []) {
        const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < 6; i++)
          if (out) pos.setXYZ(base + i, whole[0]!, whole[1]!, whole[2]!);
          else pos.setXYZ(base + i, whole[i * 3]!, whole[i * 3 + 1]!, whole[i * 3 + 2]!);
        pos.needsUpdate = true;
      }
    });
    shown = broken;
    for (const o of glints) o.visible = !((broken >> PANES.indexOf('front')) & 1);
  };
}
