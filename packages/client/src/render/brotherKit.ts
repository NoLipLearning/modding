import type * as THREE from 'three';
import { PartKit } from './partKit';
import type { SetParams, SetView } from './setKit';

/** What there is to find at 1180 Park Lane. Pieces stand on their base at the origin and face +z. */
const LEATHER = 0x5a4028;
const SOLE = 0x24201c;

export const BROTHER_PIECES: Record<string, (p: SetParams) => THREE.Group | SetView> = {
  /** His work boots, side by side, one of them laced with something orange. */
  workBoots: () => {
    const k = new PartKit();
    for (const [x, turn, lace] of [
      [-0.13, 0.06, 0xd8c79a],
      [0.13, -0.16, 0xf08a24],
    ] as const) {
      k.box(SOLE, [0.13, 0.03, 0.33], [x, 0.015, 0], [0, turn, 0]);
      k.box(LEATHER, [0.12, 0.08, 0.31], [x, 0.07, 0], [0, turn, 0]);
      k.tube(LEATHER, [0.07, 0.07, 0.2], [x, 0.2, -0.08], [0, turn, 0], 12);
      k.tube(SOLE, [0.058, 0.058, 0.01], [x, 0.301, -0.08], [0, 0, 0], 12);
      for (let i = 0; i < 4; i++)
        k.box(lace, [0.07, 0.012, 0.012], [x, 0.125 + i * 0.045, -0.002 - i * 0.004]);
    }
    return k.build('set:workBoots');
  },
  /** A desk stapler, on its side, with a label on the bottom of it. */
  stapler: () =>
    new PartKit()
      .box(0x2f4a63, [0.2, 0.022, 0.05], [0, 0.028, 0.03], [Math.PI / 2, 0, 0])
      .box(0x2f4a63, [0.19, 0.03, 0.045], [0.005, 0.028, -0.015], [Math.PI / 2, 0.12, 0])
      .box(0xb8bec8, [0.17, 0.012, 0.03], [0.005, 0.028, 0.008], [Math.PI / 2, 0.06, 0])
      .box(0xf4f1e8, [0.09, 0.003, 0.028], [-0.02, 0.028, 0.0425], [Math.PI / 2, 0, 0])
      .build('set:stapler'),
  /** Two pots under a window with what is left of his tomatoes in them, tied to sticks. */
  deadTomatoes: () => {
    const k = new PartKit();
    for (const [x, h, lean] of [
      [-0.3, 0.8, 0.1],
      [0.28, 0.62, -0.16],
    ] as const) {
      k.tube(0xa8583a, [0.17, 0.125, 0.27], [x, 0.135, 0], [0, 0, 0], 14);
      k.tube(0x3a2a1e, [0.155, 0.155, 0.01], [x, 0.262, 0], [0, 0, 0], 14);
      k.tube(0xc7a86a, [0.01, 0.01, h], [x, 0.26 + h / 2, 0.02], [0, 0, 0], 6);
      k.tube(0x7a6a3c, [0.008, 0.013, h * 0.9], [x + 0.03, 0.25 + h * 0.45, 0], [0.05, 0, lean], 6);
      for (let i = 0; i < 6; i++) {
        const a = i * 2.4;
        k.box(
          0x8a7440,
          [0.13, 0.008, 0.07],
          [x + Math.cos(a) * 0.09, 0.36 + (i / 6) * h * 0.7, Math.sin(a) * 0.09],
          [0.3, a, -0.7],
        );
      }
      k.tube(0xb8432a, [0.028, 0.024, 0.045], [x + 0.08, 0.29, 0.09], [0.3, 0, 0.2], 10);
    }
    return k.build('set:deadTomatoes');
  },
};
