import { shopWindows } from '@ci/shared';
import * as THREE from 'three';
import type { Batch, Frame } from './batch';
import { toon } from './style';

const names = new Set([
  'TOWN HALL',
  'MAIN ST CLINIC',
  'CEDAR SCHOOL',
  'POST OFFICE',
  'PUBLIC LIBRARY',
  'FIRE & EMS',
  'PUBLIC WORKS',
]);
type Board = (
  text: string,
  color: number,
  w: number,
  h: number,
  f: Frame,
  x: number,
  y: number,
  z: number,
) => void;

/** Thin facade parts stay on the outer walls. Only the overhead canopies reach out over the walk. */
export function civicFront(
  b: Batch,
  f: Frame,
  w: number,
  h: number,
  name: string | undefined,
  sub: string | undefined,
  trim: THREE.Material,
  glow: number,
  glass: THREE.Material,
  board: Board,
  door: number,
): boolean {
  if (!name || !names.has(name)) return false;
  const ivory = toon(0xf4e3bf),
    black = toon(0x142533),
    steel = toon(0x92a0a8),
    yellow = toon(0xefad41),
    red = toon(0xbf442f);
  const block = (
    m: THREE.Material,
    x: number,
    y: number,
    z: number,
    depth: number,
    height: number,
    width: number,
  ) => b.box(m, depth, height, width, x, y, z, f);
  const windowAt = (z: number, y: number, width: number, height: number) => {
    block(trim, 0.04, y, z, 0.11, height + 0.16, width + 0.14);
    const dim = (name === 'CEDAR SCHOOL' && (y > 4 || z < 0 || z > 5)) || (y > 4 && z < 0);
    block(dim ? toon(0x314250) : glass, 0.102, y, z, 0.03, height, width);
    block(trim, 0.13, y + height * 0.24, z, 0.045, 0.055, width);
    block(trim, 0.13, y, z, 0.04, height, 0.06);
    block(ivory, 0.115, y - height / 2 - 0.08, z, 0.18, 0.1, width + 0.28);
  };
  const entrance = (z: number, width = 1.8) => {
    // The hinged door and clear glazing come from the playable interior.
    block(trim, 0.47, 2.59, z, 1.19, 0.14, width + 0.95);
    block(ivory, 0.98, 2.506, z, 0.1, 0.03, width + 0.75);
  };
  const garage = name === 'FIRE & EMS' || name === 'PUBLIC WORKS';
  if (garage) {
    const fire = name === 'FIRE & EMS';
    const span = w * 0.298;
    for (const j of [-1, 1]) {
      block(black, 0.18, 3.81, j * (w / 2 - 0.29), 0.18, 0.4, 0.34);
      block(ivory, 0.278, 3.81, j * (w / 2 - 0.29), 0.025, 0.28, 0.228);
    }

    for (const [i, z] of [-w * 0.277, w * 0.064].entries()) {
      block(black, 0.05, 1.88, z, 0.12, 3.76, span + 0.23);
      block(fire ? red : steel, 0.126, 1.83, z, 0.05, 3.65, span);
      for (let row = 1; row < 8; row++) block(trim, 0.162, row * 0.46, z, 0.02, 0.026, span);
      for (const j of [-1, 0, 1]) block(black, 0.181, 2.07, z + j * span * 0.31, 0.04, 0.375, span * 0.285);
      for (const side of [-1, 1]) block(yellow, 0.19, 0.46, z + side * (span / 2 + 0.11), 0.18, 0.91, 0.115);
      for (const side of [-1, 1]) block(yellow, 1.32, 0.014, z + side * span * 0.48, 2.29, 0.007, 0.088);
      board(
        fire ? ['ENGINE 1', 'MEDIC 1'][i]! : ['FLEET', 'SERVICE'][i]!,
        0xffefbb,
        span * 0.78,
        0.39,
        f,
        0.13,
        3.28,
        z,
      );
    }
    entrance(door, 1.22);
    board(name, glow, w * 0.77, 0.96, f, 0.15, 4.98, 0);
    board(sub ?? 'SERVICE', 0xffefcc, w * 0.46, 0.44, f, 0.15, 4.19, 0);
    block(ivory, 0.08, 5.91, 0, 0.23, 0.135, w + 0.16);
    if (fire) {
      const z = w * 0.33;
      block(trim, -1.35, h + 0.79, z, 2.9, 2.5, 2.56);
      block(ivory, -1.35, h + 2.1, z, 3.19, 0.22, 2.87);
      for (let i = 0; i < 4; i++) block(black, 0.126, h + 0.61 + i * 0.31, z, 0.12, 0.18, 2.1);
    } else {
      for (const side of [-1, 1]) block(yellow, 0.145, 4.19, side * w * 0.37, 0.08, 0.15, w * 0.18);
    }
    return true;
  }
  if (name === 'POST OFFICE') {
    entrance(door, 1.04);
    for (let j = 0; j < 3; j++) {
      block(j === 1 ? red : ivory, 0.147, 1.44, -1.28 + j * 0.544, 0.108, 0.306, 0.47);
      block(trim, 0.205, 1.44, -1.28 + j * 0.544, 0.02, 0.3, 0.065);
    }
    block(red, 0.09, 2.924, 0, 0.22, 0.135, w);
    board(name, glow, w - 0.19, 0.81, f, 0.15, 3.52, 0);
    for (const z of [-1.02, 1.02]) windowAt(z, 5.29, 1.14, 1.54);
    block(steel, 0.18, 0.21, -0.76, 0.15, 0.42, 0.82);
    block(trim, 0.185, 0.78, -0.76, 0.16, 0.72, 1.04);
    block(steel, 0.28, 1.05, -0.76, 0.055, 0.08, 0.86);
    block(black, 0.29, 0.967, -0.76, 0.055, 0.071, 0.81);
    board('LETTERS', 0xf9e8bd, 0.84, 0.221, f, 0.237, 0.714, -0.76);
    return true;
  }
  const hall = name === 'TOWN HALL',
    school = name === 'CEDAR SCHOOL',
    clinic = name === 'MAIN ST CLINIC';
  entrance(door, school ? 2.7 : 2.0);
  for (const z of shopWindows(w, door)) block(trim, 0.08, 0.64, z, 0.16, 0.1, 2.74);
  const count = school ? 3 : 2;
  for (const side of [-1, 1]) {
    const span = (w / 2 - 2.1) / count;
    for (let j = 0; j < count; j++) {
      const z = side * (1.86 + (j + 0.5) * span);

      if (school || hall) windowAt(z, 5.75, span - 0.55, 1.56);
      if (name === 'PUBLIC LIBRARY') {
        for (let r = 0; r < 2; r++) {
          block(trim, 0.152, 0.79 + 0.5 * r, z, 0.122, 0.054, span - 0.48);
          for (let i = 0; i < 8; i++) {
            const bh = 0.254 + 0.063 * ((i + j + r) % 3);
            block(
              [red, trim, yellow, black][(i + j + r) % 4]!,
              0.159,
              0.828 + 0.5 * r + bh / 2,
              z + (i - 3.5) * 0.177,
              0.069,
              bh,
              0.145,
            );
          }
        }
      }
    }
    block(ivory, 0.087, h / 2, side * (w / 2 - 0.18), 0.22, h, 0.27);
  }
  block(trim, 0.074, 2.77, 0, 0.23, 0.135, w);
  board(name, glow, Math.min(8.7, w * 0.65), 0.858, f, hall ? 0.418 : 0.185, 3.94, 0);
  board(sub ?? 'INFORMATION', 0xffedc2, Math.min(7.9, w * 0.615), 0.445, f, hall ? 0.418 : 0.185, 3.205, 0);
  if (hall || school) {
    block(trim, 0.061, 4.56, 0, 0.22, 0.15, w);
    if (hall) {
      for (const side of [-1, 1]) {
        block(ivory, 0.16, 3.42, 1.55 * side, 0.31, 6.84, 0.36);
        block(trim, 0.17, 6.83, 1.55 * side, 0.38, 0.17, 0.56);
      }
      block(ivory, 0.115, 7.1, 0, 0.47, 0.27, 4.22);
      block(trim, 0.166, 5.68, 0, 0.16, 1.47, 1.47);
      for (let i = -1; i <= 1; i++) block(ivory, 0.27, 5.69, i * 0.36, 0.075, 1.06, 0.16);
    } else {
      for (let j = 0; j < 12; j++) {
        const a = (j * Math.PI) / 6;
        block(black, 0.237, 5.79 + 0.674 * Math.cos(a), 0.674 * Math.sin(a), 0.034, 0.058, 0.058);
      }
      const dial = new THREE.CylinderGeometry(0.8, 0.8, 0.12, 16);
      b.add(ivory, dial, 0.158, 5.79, 0, { frame: f, rz: Math.PI / 2 });
      block(black, 0.24, 6.05, 0, 0.055, 0.58, 0.069);
      b.add(black, new THREE.BoxGeometry(0.056, 0.095, 0.48), 0.239, 5.688, 0.196, { frame: f, rx: 0.5 });
    }
  } else if (clinic) {
    const green = toon(0x12855f);
    for (const side of [-1, 1]) {
      block(ivory, 0.152, 1.38, side * 4.08, 0.06, 0.488, 4.12);
      block(green, 0.194, 1.18, side * 4.08, 0.03, 0.054, 4.12);
    }
    board('RX', 0x94ffac, 0.84, 0.49, f, 0.244, 1.41, 2.63);

    for (const side of [-1, 1]) {
      block(ivory, 0.122, 3.73, side * 5.24, 0.174, 1.37, 1.37);
      block(green, 0.22, 3.73, side * 5.24, 0.04, 1.1, 0.37);
      block(green, 0.222, 3.73, side * 5.24, 0.04, 0.37, 1.1);
    }
  } else {
    board('BOOK RETURN', glow, 1.37, 0.31, f, 0.178, 1.19, 1.86);
    block(black, 0.178, 0.884, 1.86, 0.14, 0.173, 1.08);
  }
  return true;
}
