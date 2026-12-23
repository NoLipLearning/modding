import * as THREE from 'three';
import { buildCar, type CarView } from './car';
import { paint, PartKit } from './partKit';
import type { SetView } from './setKit';
import { toonUnique } from './style';

/**
 * The rail crossing: the pickup that comes down a closed line on its own little rail wheels, the
 * barrier it leaves open behind it, and rails nobody has used for years.
 */
/** Its tyres ride on top of the rails. */
export const RAIL_TOP = 0.3;

export function buildRailTruck(root: THREE.Group): CarView & { beacon: THREE.MeshToonMaterial } {
  const view = buildCar(
    { x: 0, y: 0, z: 0 },
    { color: 0xe07818, police: false, headOn: true, plate: 'MOW-117', type: 'pickup' },
    root,
  );
  const k = new PartKit();
  const steel = 0x6d7278;
  for (const z of [2.62, -2.62]) {
    k.box(steel, [1.3, 0.09, 0.09], [0, 0.28, z]);
    for (const x of [-0.72, 0.72]) {
      k.tube(0x9aa0a8, [0.17, 0.17, 0.09], [x, 0.17, z], [0, 0, Math.PI / 2], 14);
      k.tube(steel, [0.22, 0.22, 0.03], [x * 0.92, 0.17, z], [0, 0, Math.PI / 2], 14);
      k.box(steel, [0.08, 0.36, 0.08], [x * 0.75, 0.42, z * 0.97], [z > 0 ? -0.3 : 0.3, 0, 0]);
    }
  }
  // A bar over the cab for the beacon, and a couple of cones in the back.
  k.box(0x26282c, [1.2, 0.05, 0.12], [0, 1.63, -0.1]);
  for (const x of [-0.45, 0, 0.45]) {
    k.box(0xe8641c, [0.32, 0.03, 0.32], [x, 1.06, -1.9]);
    k.tube(0xe8641c, [0.03, 0.12, 0.5], [x, 1.32, -1.9]);
    k.tube(0xf4f1ea, [0.065, 0.085, 0.1], [x, 1.36, -1.9]);
  }
  const lamp = toonUnique({ color: 0xff9a20, emissive: 0xff8a10, emissiveIntensity: 0 });
  k.add(lamp, new THREE.CylinderGeometry(0.1, 0.12, 0.17, 12), [0, 1.74, -0.1]);
  view.group.add(k.build('railTruck'));
  return { ...view, beacon: lamp };
}

const UP = 1.42;
export const RAIL_PIECES: Record<string, () => THREE.Group | SetView> = {
  /** The barrier across the lane, from its hinge along +x. `up`: it goes up, and shakes at the top. */
  crossingArm: () => {
    const group = new THREE.Group();
    group.name = 'set:crossingArm';
    const bar = new PartKit();
    for (let i = 0; i < 10; i++)
      bar.box(i % 2 ? 0xf4f1ea : 0xc8352a, [0.37, 0.12, 0.1], [0.185 + i * 0.37, 0, 0]);
    const arm = bar.build('set:crossingArm:bar');
    const hinge = new THREE.Group();
    hinge.position.y = 1.05;
    hinge.add(arm);
    const foot = new PartKit()
      .box(0x3a3d42, [0.3, 1.2, 0.3], [-0.05, 0.6, 0])
      .box(0x6d7278, [0.36, 0.36, 0.36], [-0.05, 1.05, 0])
      .build('set:crossingArm:foot');
    group.add(hinge, foot);
    return {
      group,
      update: (set, since) => {
        if (set !== 'up') {
          hinge.rotation.z = 0;
          return;
        }
        // It sticks, jerks free, and swings up.
        const go = Math.max(0, since - 0.9) / 2.6;
        const k = go >= 1 ? 1 : go * go * (3 - 2 * go);
        const stick = since < 0.9 ? 0.03 * Math.abs(Math.sin(since * 16)) : 0;
        const wobble = go > 1 ? 0.06 * Math.exp(-(go - 1) * 4) * Math.sin((go - 1) * 28) : 0;
        hinge.rotation.z = stick + UP * k + wobble;
      },
    };
  },
  /** Sixty metres of rust and weeds over a pair of rails that run along x, clear of the road. */
  weedyRails: () => {
    const k = new PartKit();
    const rnd = (i: number, n: number) => {
      const v = Math.sin(i * 91.7 + n * 47.3) * 43758.5453;
      return v - Math.floor(v);
    };
    for (const s of [-1, 1])
      for (const z of [-0.72, 0.72]) k.box(0x7a4a2c, [26, 0.116, 0.12], [s * 18, 0.27, z]);
    const green = [paint(0x5f7a36), paint(0x86803c), paint(0x48662f)];
    for (let i = 0; i < 150; i++) {
      const x = (rnd(i, 1) < 0.5 ? -1 : 1) * (5.2 + rnd(i, 2) * 25);
      const z = (rnd(i, 3) - 0.5) * 3;
      const h = 0.16 + rnd(i, 4) * 0.42;
      for (let j = 0; j < 3; j++)
        k.add(
          green[i % 3]!,
          new THREE.ConeGeometry(0.03, h * (1 - j * 0.2), 3),
          [x + (rnd(i, 5 + j) - 0.5) * 0.18, 0.16 + h / 2 - j * 0.04, z + (rnd(i, 8 + j) - 0.5) * 0.18],
          [(rnd(i, 11 + j) - 0.5) * 0.7, 0, (rnd(i, 14 + j) - 0.5) * 0.7],
        );
    }
    return k.build('set:weedyRails', false);
  },
};
