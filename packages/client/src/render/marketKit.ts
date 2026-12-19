import * as THREE from 'three';
import type { Level } from '@ci/shared';
import type { Batch } from './batch';
import { toon } from './style';

/** Footprints come from the town file. Both skyline pieces sit on solid shop roofs. */
export function buildMarket(level: Level, b: Batch): void {
  for (const item of level.landmarks ?? []) {
    if (!item.at || !['marketClock', 'marketCart', 'marketTank', 'laundryDisplay'].includes(item.kind))
      continue;
    const { x, z } = item.at;
    const wood = 0x945738,
      dark = 0x233c43,
      gold = 0xe3a440,
      green = 0x297168,
      light = 0xffeaba;
    const box = (c: number, w: number, h: number, d: number, u: number, y: number, v: number) =>
      b.box(toon(c), w, h, d, x + u, y, z + v);
    const drum = (c: number, top: number, base: number, h: number, y: number) =>
      b.add(toon(c), new THREE.CylinderGeometry(top, base, h, 16), x, y, z);
    if (item.kind === 'laundryDisplay') {
      // Four shallow display washers sit within the two 2.6 m shop window frames.
      for (const center of [-4.8, 4.8])
        for (const k of [-0.59, 0.59]) {
          const u = center + k;
          box(0xdceae3, 1.13, 1.48, 0.075, u, 1.48, -0.122);
          box(dark, 0.96, 0.21, 0.035, u, 2.04, -0.18);
          box(gold, 0.18, 0.09, 0.025, u + 0.33, 2.04, -0.205);
          for (const [r, d, c] of [
            [0.47, 0.19, green],
            [0.38, 0.24, dark],
            [0.29, 0.28, 0x557888],
          ] as const)
            b.add(toon(c), new THREE.CylinderGeometry(r, r, 0.06, 16), x + u, 1.37, z - d, {
              rx: Math.PI / 2,
            });
        }
    } else if (item.kind === 'marketClock') {
      box(0xa54832, 4.4, 7.6, 4.4, 0, 10.7, 0);
      for (const y of [7.2, 9.3, 14.2]) box(light, 4.9, 0.32, 4.9, 0, y, 0);
      for (const side of [-1, 1]) {
        for (const k of [-1, 1]) box(0xe0985e, 0.3, 5, 0.3, k * 2.1, 11.8, side * 2.1);
        for (const axis of [0, 1]) {
          const face = (u: number, y: number, r: number, h: number, c: number, offset: number) => {
            const d = side * offset;
            b.add(
              toon(c),
              new THREE.CylinderGeometry(r, r, h, 24),
              x + (axis ? d : u),
              y,
              z + (axis ? u : d),
              axis ? { rz: Math.PI / 2 } : { rx: Math.PI / 2 },
            );
          };
          face(0, 11.83, 1.9, 0.22, dark, 2.23);
          face(0, 11.83, 1.69, 0.12, light, 2.37);
          for (let i = 0; i < 12; i++) {
            const a = (i * Math.PI) / 6;
            face(Math.sin(a) * 1.44, 11.83 + Math.cos(a) * 1.44, 0.095, 0.05, dark, 2.46);
          }
          box(dark, 0.12, 1.22, 0.12, axis ? side * 2.51 : 0, 12.38, axis ? 0 : side * 2.51);
          box(
            dark,
            axis ? 0.12 : 0.95,
            0.15,
            axis ? 0.95 : 0.12,
            axis ? side * 2.51 : side * 0.45,
            11.83,
            axis ? -side * 0.45 : side * 2.51,
          );
          face(0, 11.83, 0.18, 0.12, gold, 2.58);
        }
      }
      b.add(toon(green), new THREE.ConeGeometry(3.85, 3.6, 4), x, 16.14, z, { ry: Math.PI / 4 });
      drum(gold, 0.12, 0.12, 1.5, 18.35);
      drum(gold, 0.28, 0.28, 0.36, 19);
    } else if (item.kind === 'marketTank') {
      for (const a of [-2, 2]) for (const v of [-2, 2]) box(dark, 0.38, 5, 0.38, a, 7.6, v);
      drum(dark, 3.9, 3.9, 0.45, 10);
      drum(0xbb593b, 3.45, 3.45, 6, 13.1);
      for (const y of [10.45, 12.25, 13.95, 15.85]) drum(light, 3.51, 3.51, 0.19, y);
      drum(green, 0.1, 3.95, 1.75, 16.95);
      drum(gold, 0.22, 0.22, 1, 18);
    } else {
      box(wood, 3.2, 0.86, 1.6, 0, 0.54, 0);
      box(dark, 3.28, 0.13, 1.68, 0, 1, 0);
      for (const u of [-1.45, 1.45]) for (const v of [-0.65, 0.65]) box(dark, 0.09, 2.45, 0.09, u, 1.26, v);
      for (let k = -4; k <= 4; k++) {
        const c = k % 2 ? light : (item.color ?? green);
        for (const s of [-1, 1]) {
          b.add(toon(c), new THREE.BoxGeometry(0.4, 0.09, 1.15), x + 0.4 * k, 2.54, z + 0.52 * s, {
            rx: s * 0.37,
          });
          box(c, 0.4, 0.24, 0.06, 0.4 * k, 2.24, s * 1.05);
        }
      }
      for (let k = -1; k <= 1; k++) {
        box(0xc8884e, 0.91, 0.19, 1.29, k, 1.1, 0);
        for (let i = -1; i <= 1; i++)
          for (let j = -2; j <= 2; j++)
            b.add(
              toon([0xde4f2a, 0x8cb851, 0xffbb35][k + 1]!),
              new THREE.IcosahedronGeometry(0.155, 0),
              x + k + i * 0.265,
              1.22 + ((i + j) % 2) * 0.036,
              z + j * 0.245,
            );
      }
    }
  }
}
