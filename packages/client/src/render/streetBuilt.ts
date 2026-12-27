import * as THREE from 'three';
import { Truck, v, WORK_TRUCKS } from './workTrucks';

/**
 * Street props built here because the Blender ones did not hold together: a slide with floating rungs, a gas
 * cage without gas, a bathtub without a hollow, a stop sign without the word. Same sizes, same way round.
 */
const BLUE = 0x2467c4;
const YELLOW = 0xf0b81c;
const STEEL = 0xb9c0c8;
const DARK = 0x3a3f4a;
const WHITE = 0xf2efe6;

function slide(): THREE.Group {
  const t = new Truck();
  // A deck on four legs that reach it, with rails.
  t.box(YELLOW, 0.62, 0.06, 0.6, -0.95, 1.5, 0);
  for (const s of [-1, 1]) {
    for (const x of [-1.22, -0.68])
      t.span(BLUE, [x - 0.03, x + 0.03], [0, x < -1 ? 2.05 : 1.95], [s * 0.27 - 0.03, s * 0.27 + 0.03]);
    t.bar(BLUE, v(-1.22, 2.03, s * 0.27), v(-0.68, 1.93, s * 0.27), 0.05);
    t.bar(BLUE, v(-1.22, 1.78, s * 0.27), v(-0.68, 1.76, s * 0.27), 0.035);
    // The ladder leans on the deck.
    t.bar(BLUE, v(-1.5, 0, s * 0.22), v(-1.25, 1.52, s * 0.22), 0.05);
    // Sides of the chute, with the flat bit at the end that never helps.
    t.bar(YELLOW, v(-0.66, 1.57, s * 0.25), v(0.72, 0.36, s * 0.25), 0.04, 0.16);
    t.bar(YELLOW, v(0.7, 0.37, s * 0.25), v(1.05, 0.3, s * 0.25), 0.04, 0.16);
    t.bar(BLUE, v(0.7, 0, s * 0.2), v(0.7, 0.3, s * 0.2), 0.05);
  }
  for (let i = 1; i < 6; i++) t.box(BLUE, 0.05, 0.04, 0.44, -1.5 + (0.25 * i * 0.26) / 1.52, i * 0.26, 0);
  t.bar(YELLOW, v(-0.68, 1.51, 0), v(0.72, 0.3, 0), 0.5, 0.04);
  t.bar(YELLOW, v(0.7, 0.3, 0), v(1.05, 0.24, 0), 0.5, 0.04);
  return t.build('prop:slide');
}

function propaneCage(): THREE.Group {
  const t = new Truck();
  t.box(DARK, 1.2, 0.06, 0.7, 0, 0.05, 0);
  t.box(DARK, 1.2, 0.04, 0.66, 0, 0.7, 0);
  t.box(DARK, 1.22, 0.06, 0.72, 0, 1.37, 0);
  t.box(DARK, 1.2, 1.34, 0.04, 0, 0.7, -0.33);
  for (const x of [-0.58, 0, 0.58]) t.box(DARK, 0.05, 1.34, 0.05, x, 0.7, 0.33);
  // Wire on the front and the sides, tanks behind it on two shelves.
  for (let i = 1; i < 12; i++) if (i !== 6) t.box(STEEL, 0.012, 1.3, 0.012, -0.6 + i * 0.1, 0.7, 0.335);
  for (const y of [0.25, 0.47, 0.92, 1.15]) t.box(STEEL, 1.16, 0.012, 0.012, 0, y, 0.335);
  for (const s of [-1, 1]) {
    for (let i = 1; i < 6; i++) t.box(STEEL, 0.012, 1.3, 0.012, s * 0.59, 0.7, -0.33 + i * 0.11);
    for (const y of [0.25, 0.47, 0.92, 1.15]) t.box(STEEL, 0.012, 0.012, 0.64, s * 0.59, y, 0);
  }
  for (const x of [-0.38, 0, 0.38])
    for (const y of [0.08, 0.72]) {
      if (x === 0.38 && y > 0.5) continue; // Somebody is grilling.
      t.rod(WHITE, 0.16, 0.32, x, y + 0.18, 0, 0, 0, 12);
      t.shape(WHITE, new THREE.CylinderGeometry(0.08, 0.16, 0.07, 12), x, y + 0.375, 0);
      t.rod(STEEL, 0.085, 0.08, x, y + 0.45, 0, 0, 0, 10);
    }
  t.box(YELLOW, 0.05, 0.12, 0.04, 0.06, 0.72, 0.37);
  t.box(0xc81e1e, 0.5, 0.2, 0.02, -0.29, 1.22, 0.35);
  t.sign('PROPANE', WHITE, 0.46, 0.15, -0.29, 1.22, 0.365, 1);
  return t.build('prop:propane_cage');
}

function bathtub(): THREE.Group {
  const t = new Truck();
  const [hx, hz, top] = [0.8, 0.375, 0.55];
  const wall = 0.07;
  t.span(WHITE, [-hx + 0.08, hx - 0.08], [0.02, 0.14], [-hz + 0.05, hz - 0.05]);
  for (const s of [-1, 1]) {
    t.box(WHITE, hx * 2 - 0.04, top - 0.08, wall, 0, 0.3, s * (hz - 0.07), s * 0.08);
    t.box(WHITE, wall, top - 0.08, hz * 2 - 0.1, s * (hx - 0.07), 0.3, 0, 0, 0, -s * 0.12);
    // The rolled edge.
    t.box(WHITE, hx * 2, 0.05, 0.1, 0, top - 0.01, s * (hz - 0.05));
    t.box(WHITE, 0.1, 0.05, hz * 2 - 0.2, s * (hx - 0.05), top - 0.01, 0);
    for (const x of [-0.6, 0.6]) t.box(STEEL, 0.08, 0.08, 0.08, x, 0.04, s * 0.26);
  }
  t.box(0x63b4d8, hx * 2 - 0.2, 0.02, hz * 2 - 0.18, 0, 0.42, 0);
  // Tap and two handles, on the edge.
  t.box(STEEL, 0.05, 0.16, 0.05, 0.74, 0.62, 0);
  t.box(STEEL, 0.18, 0.045, 0.05, 0.67, 0.69, 0);
  for (const s of [-1, 1]) t.box(STEEL, 0.05, 0.07, 0.07, 0.74, 0.58, s * 0.13);
  return t.build('prop:bathtub');
}

function stopSign(): THREE.Group {
  const t = new Truck();
  const eighth = Math.PI / 8;
  const quarter = Math.PI / 2;
  t.rod(STEEL, 0.04, 2.3, 0, 1.15, 0);
  t.shape(WHITE, new THREE.CylinderGeometry(0.4, 0.4, 0.03, 8, 1, false, eighth), 0, 2.3, 0.05, quarter);
  t.shape(0xc01818, new THREE.CylinderGeometry(0.37, 0.37, 0.03, 8, 1, false, eighth), 0, 2.3, 0.06, quarter);
  t.shape(STEEL, new THREE.CylinderGeometry(0.39, 0.39, 0.01, 8, 1, false, eighth), 0, 2.3, 0.032, quarter);
  t.sign('STOP', WHITE, 0.62, 0.3, 0, 2.3, 0.082, 1);
  return t.build('prop:stop_sign');
}

/** Whole props built in code, by the name the level files call them. */
export const BUILT: Readonly<Record<string, () => THREE.Group>> = {
  ...WORK_TRUCKS,
  slide,
  propane_cage: propaneCage,
  bathtub,
  stop_sign: stopSign,
};
/** What a Blender prop was missing. */
export const EXTRAS: Readonly<Record<string, () => THREE.Group>> = {
  shopping_cart: () => {
    const t = new Truck();
    for (const s of [-1, 1]) t.bar(STEEL, v(s * 0.28, 0.93, -0.4), v(s * 0.28, 1.06, -0.55), 0.03);
    return t.build('cartArms');
  },
};
