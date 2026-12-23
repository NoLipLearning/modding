import * as THREE from 'three';
import { PartKit } from './partKit';
import type { SetParams, SetView } from './setKit';

/** The man by the pond (person in crisis): a park bench at his back, and a closed work box cutter. */
const WOOD = 0x7a5a3a;
const IRON = 0x2a2c30;

/** Lying along +x, shut. */
const cutter = (): PartKit =>
  new PartKit()
    .box(0xc8882a, [0.14, 0.018, 0.03], [0.02, 0.01, 0])
    .box(0x3a3d44, [0.03, 0.02, 0.026], [0.095, 0.01, 0])
    .box(0x3a3d44, [0.03, 0.006, 0.012], [0.03, 0.021, 0]);

export const POND_PIECES: Record<string, (p: SetParams) => THREE.Group | SetView> = {
  parkBench: () => {
    const k = new PartKit();
    for (let i = 0; i < 3; i++) k.box(WOOD, [1.6, 0.035, 0.12], [0, 0.44, -0.14 + i * 0.14]);
    for (let i = 0; i < 2; i++) k.box(WOOD, [1.6, 0.12, 0.03], [0, 0.6 + i * 0.16, -0.25], [-0.14, 0, 0]);
    for (const s of [-1, 1]) {
      k.box(IRON, [0.05, 0.44, 0.05], [s * 0.66, 0.22, 0.12]);
      k.box(IRON, [0.05, 0.84, 0.05], [s * 0.66, 0.42, -0.22], [-0.08, 0, 0]);
      k.box(IRON, [0.05, 0.04, 0.4], [s * 0.66, 0.41, -0.04]);
    }
    return k.build('set:parkBench');
  },
  boxCutterDown: () => cutter().build('set:boxCutterDown'),
};

export const boxCutter = (): THREE.Group => {
  const g = cutter().build('hold:boxCutter');
  // A little over life size: his hands are too.
  g.scale.setScalar(1.7);
  return g;
};
