import * as THREE from 'three';
import { paint, PartKit } from './partKit';

/** What the two in the drone call took, and the bag it is falling out of. Each stands or lies on the ground at 0. */
const PINK = 0xd98a9c;
const TEAL = 0x4fa3a5;
const CREAM = 0xefe6d2;

/** A towel rolled up, end on: a spiral you can see, with a paper band. */
const towelRoll = (): THREE.Group => {
  const k = new PartKit();
  k.tube(TEAL, [0.075, 0.075, 0.34], [0, 0.076, 0], [0, 0.3, Math.PI / 2], 14);
  k.tube(CREAM, [0.0765, 0.0765, 0.09], [0, 0.076, 0], [0, 0.3, Math.PI / 2], 14);
  for (const s of [-1, 1])
    for (const r of [0.052, 0.03])
      k.add(
        paint(r > 0.04 ? 0x3d8385 : 0x6fbcbe),
        new THREE.TorusGeometry(r, 0.006, 5, 14),
        [s * 0.171 * Math.cos(0.3), 0.076, -s * 0.171 * Math.sin(0.3)],
        [0, 0.3 + Math.PI / 2, 0],
      );
  return k.build('hold:towelRoll');
};

export const PLAZA_HOLDS: Record<string, () => THREE.Group> = {
  towelRoll,
  /** A big bottle on its side, pump and all, and what came out of it. */
  shampoo: () =>
    new PartKit()
      .add(
        paint(PINK, 0.3),
        new THREE.CircleGeometry(0.11, 14).scale(1.3, 0.8, 1),
        [0.24, 0.012, 0.04],
        [-Math.PI / 2, 0, 0],
      ) // prettier-ignore
      .tube(0x8a4fa0, [0.05, 0.05, 0.2], [0, 0.052, 0], [0, 0, Math.PI / 2], 12)
      .tube(CREAM, [0.051, 0.051, 0.09], [-0.02, 0.052, 0], [0, 0, Math.PI / 2], 12)
      .tube(0xf4f4f0, [0.02, 0.026, 0.04], [0.12, 0.052, 0], [0, 0, -Math.PI / 2], 8)
      .box(0xf4f4f0, [0.05, 0.016, 0.05], [0.155, 0.056, 0.02])
      .build('hold:shampoo'),
  candleJar: () =>
    new PartKit()
      .tube(0xe8d9a8, [0.05, 0.05, 0.085], [0, 0.044, 0], [0, 0, 0], 14)
      .tube(0x9aa4a8, [0.053, 0.053, 0.022], [0, 0.097, 0], [0, 0, 0], 14)
      .box(0x6b7f4a, [0.06, 0.05, 0.004], [0, 0.044, 0.05])
      .build('hold:candleJar'),
  slipperPair: () => {
    const k = new PartKit();
    for (const [x, ry] of [[-0.07, 0.25], [0.09, -0.4]] as const) // prettier-ignore
      k.add(paint(CREAM), new THREE.CylinderGeometry(0.05, 0.05, 0.022, 14).scale(1, 1, 2.5), [x, 0.012, 0], [0, ry, 0]) // prettier-ignore
        .add(paint(PINK, 0.3), new THREE.SphereGeometry(0.055, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.9, 1.1), [x + Math.sin(ry) * 0.05, 0.02, Math.cos(ry) * 0.05], [0, ry, 0]); // prettier-ignore
    return k.build('hold:slipperPair');
  },
  /** A net that missed, or that somebody got out of: a heap of cord with its four weights. */
  droneNet: () => {
    const k = new PartKit();
    for (let i = 0; i < 14; i++)
      k.add(paint(0xcfc8ae, 0.3), new THREE.TorusGeometry(0.07 + (i % 4) * 0.045, 0.006, 4, 14).scale(1, 0.6 + (i % 3) * 0.3, 1), [Math.sin(i * 2.4) * 0.18, 0.012 + i * 0.006, Math.cos(i * 2.4) * 0.18], [Math.PI / 2 + Math.sin(i * 5) * 0.12, 0, i]); // prettier-ignore
    for (const [x, z] of [
      [-0.32, 0.2],
      [0.27, 0.22],
      [0.2, -0.3],
      [-0.16, -0.29],
    ] as const)
      // prettier-ignore
      k.tube(0xc23a34, [0.022, 0.022, 0.05], [x, 0.022, z], [Math.PI / 2, 0, x * 4], 8);
    return k.build('hold:droneNet');
  },
  /** A white shop bag stuffed far too full, held by its two loops (at 0.345, like the paper bag). */
  lootBag: () => {
    const k = new PartKit();
    const sack = new THREE.SphereGeometry(0.15, 12, 9).scale(0.95, 0.95, 0.72);
    const p = sack.getAttribute('position');
    // Bulges where the corners of things press out.
    for (let i = 0; i < p.count; i++) {
      const s = 1 + 0.09 * Math.sin(p.getX(i) * 41 + p.getY(i) * 23) * Math.cos(p.getZ(i) * 37);
      p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s);
    }
    sack.computeVertexNormals();
    k.add(paint(0xeef0ee, 0.3), sack, [0, 0.145, 0]);
    k.box(0xc23a34, [0.12, 0.07, 0.004], [0, 0.15, 0.112]);
    k.tube(TEAL, [0.045, 0.045, 0.2], [-0.05, 0.27, 0.01], [0.2, 0, 0.35], 10);
    k.tube(PINK, [0.04, 0.04, 0.18], [0.06, 0.265, -0.015], [-0.2, 0, -0.4], 10);
    for (const z of [-0.035, 0.035])
      k.add(paint(0xe2e5e3, 0.3), new THREE.TorusGeometry(0.075, 0.009, 5, 12, Math.PI), [0, 0.27, z * 0.6]);
    return k.build('hold:lootBag');
  },
};
