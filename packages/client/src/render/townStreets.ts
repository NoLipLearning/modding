import * as T from 'three';
import type { Batch } from './batch';
import { toon } from './style';
import { addBin, addMailbox } from './streetKit';

// Fixed street details join the existing tiled geometry. No per-frame work.
export function addTownStreets(
  b: Batch,
  plate: (key: string, text: string, bg: string, fg: string, w: number, h: number) => T.Material,
) {
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, c: number, ry = 0) =>
    b.box(toon(c), w, h, d, x, y, z, undefined, ry);
  const label = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    t: string,
    bg: string,
    fg: string,
    ry = Math.PI,
  ) => {
    b.add(plate(t, t, bg, fg, 256, Math.round((256 * h) / w)), new T.PlaneGeometry(w, h), x, y, z, { ry });
  };
  const shrub = (x: number, y: number, z: number, r: number, c: number) =>
    b.add(toon(c), new T.DodecahedronGeometry(r, 0).scale(1, 1, 0.86), x, y, z);
  const tree = (x: number, z: number, k: number) => {
    box(x, 1.4 * k, z, 0.28 * k, 2.8 * k, 0.28 * k, 0x6b4935);
    for (const [dx, dy, c] of [
      [-1, 3, 0x517c35],
      [0.75, 3.25, 0x698e37],
      [0, 4.42, 0x85a449],
    ] as const)
      shrub(x + dx * k, dy * k, z, 1.65 * k, c);
  };
  const white = 0xfff2cd,
    steel = 0x495561,
    wood = 0xb18656,
    amber = 0xffaf25;
  // Main at Cedar. Keep the parking buffer on the curb side.
  for (let z = 69; z < 75; z += 1.1) box(5, 0.022, z, 0.11, 0.012, 0.66, white);
  box(5.38, 0.022, 75, 1.15, 0.012, 0.11, white);
  box(6.48, 1.24, 72, 0.065, 2.48, 0.065, steel);
  label(6.48, 2.28, 71.96, 0.74, 0.47, 'NO PARKING', '#fff9e4', '#ac311f');
  label(6.48, 2.28, 72.04, 0.74, 0.47, 'NO PARKING', '#fff9e4', '#ac311f', 0);
  // Cedar Street front yards.
  tree(14, 70, 0.84);
  tree(40, 70, 0.89);
  tree(55, 71, 1.1);
  for (const x of [17, 33, 49]) {
    addMailbox(b, { x, y: 0, z: 68.7, ry: Math.PI }, x === 17 ? 0x344357 : 0x782f23);
  }
  for (let x = 19.7; x < 21.2; x += 0.43) box(x, 0.48, 69, 0.23, 0.95, 0.1, white);
  for (const y of [0.29, 0.69]) box(20.39, y, 69.02, 1.65, 0.105, 0.1, white);
  for (let i = 0; i < 3; i++) {
    const x = 19.7 + i * 0.58;
    shrub(x, 0.35, 70, 0.57, i % 2 ? 0x49783b : 0x658732);
    shrub(x, 0.4, 68.69, 0.155, i % 3 ? 0xffaa33 : 0xf65450);
  }
  for (let i = 0; i < 3; i++) shrub(14.5 + i * 0.6, 0.34, 72.7, 0.58, 0x618536);
  // North Main turnaround.
  for (const x of [-9, -6.8, -4.8, 4.7, 7.5, 10]) tree(x, 110, 1.1 + ((x * x) % 3) * 0.16);
  for (let i = 0; i < 44; i++)
    shrub(
      -12 + i * 0.55,
      0.48,
      110.25 + Math.cos(i) * 0.5,
      0.51 + (i % 4) * 0.16,
      [0x475f2e, 0x73914b, 0x314c30][i % 3]!,
    );
  for (const x of [-9, 9]) {
    box(x, 0.45, 107.45, 8, 0.18, 0.22, wood);
    for (let j = -3; j <= 3; j += 2) box(x + j, 0.36, 107.45, 0.17, 0.72, 0.18, wood);
  }
  for (const x of [6.2, -6.2]) {
    box(x, 1.28, 105, 0.075, 2.56, 0.075, steel);
    label(x, 2.24, 104.92, 1.45, 0.65, 'ROAD ENDS', '#f7bd35', '#282018');
  }
  for (let i = 0; i < 5; i++) box(4, 0.027, 102 + i * 1.12, 1.42, 0.015, 0.13, amber, -0.52);
  // Mill Lane loading pad, on the verge outside the roadway.
  for (let i = 0; i < 6; i++) {
    const y = 0.1 + i * 0.2;
    for (const j of [-0.51, 0, 0.51]) box(-47 + j, y, -48.67, 0.12, 0.16, 1.12, wood);
    for (let k = 0; k < 6; k++) box(-47, y + 0.084, -49.17 + 0.2 * k, 1.27, 0.048, 0.16, 0xc49a68);
  }
  for (let i = 0; i < 3; i++) addBin(b, { x: -43 + i * 1.15, y: 0, z: -48.7, ry: Math.PI }, 0x345460, true);
  for (let i = 0; i < 11; i++) box(-48 + i * 0.68, 0.027, -49.48, 0.1, 0.015, 0.95, amber, -0.58);
  for (const x of [-48.2, -40.65]) {
    box(x, 0.48, -49.45, 0.16, 0.96, 0.16, amber);
    box(x, 0.78, -49.45, 0.18, 0.13, 0.18, steel);
  }
  box(-43.3, 1.17, -47.86, 0.09, 2.34, 0.09, steel);
  label(-43.3, 2.17, -47.86, 1.83, 0.51, 'LOADING ONLY', '#873621', '#ffebcd', -2.2);
  for (let i = 0; i < 10; i++)
    shrub(-48 + i * 0.69, 0.28, -46.8 + Math.sin(i) * 0.26, 0.35 + (i % 3) * 0.11, 0x4c752e);
  // Main approaches Oak and Alder. Heading +Z, the right lane is at negative X.
  for (const direction of [-1, 1]) {
    const x = -direction * 3;
    box(-direction * 5.63, 0.025, -direction * 11.95, 0.105, 0.014, 6, white);
    box(x, 0.026, -direction * 11.62, 0.22, 0.018, 1.86, white);
    for (const j of [-1, 1])
      box(x + j * 0.256, 0.027, -direction * 11.05, 0.235, 0.02, 0.98, white, -direction * j * 0.64);
  }
}
