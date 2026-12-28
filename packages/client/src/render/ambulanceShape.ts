import * as THREE from 'three';
import type { Kit } from './carKit';

/**
 * Medic 7's shape: a van cab with a tall box on its back, hollow, fitted out inside, with two doors that
 * swing. Built from the same bag of parts as the cars (`carKit.ts`), to the same level of detail. Vehicle
 * frame: +x to the driver's side, +z forward; 5.9 m by 2.12 m, the footprint the rules give it
 * (`AMBULANCE_HALF`), with its floor and its seats where the rules put the medics (`emsVan.ts`).
 */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const FRONT = 2.0;
const REAR = -1.72;
const R = 0.4;
const SILL = 0.42;
/** Half the width of the cab, and of the box. */
const CW = 0.98;
const HW = 1.03;
/** The box: its floor, its roof, its two ends. */
export const FLOOR = 0.56;
const TOP = 2.56;
const HEAD = 0.55;
export const TAIL = -2.9;
/** The back doors: where they hinge, how wide and tall they are. */
export const DOOR = { x: 0.99, z: TAIL - 0.02, w: 0.98, lo: 0.6, hi: 2.4 };
/** The cab doors: hinged at the front, `w` long, and where their windows are along them. The rules' `HINGE` agrees. */
export const CAB_DOOR = {
  x: CW,
  z: 1.47,
  w: 0.77,
  lo: 0.64,
  hi: 2.04,
  win: { a: 0.08, b: 0.69, lo: 1.36, hi: 1.98 },
};
const WIN = { x0: 0.2, x1: 0.8, lo: 1.55, hi: 2.15 };

/** A side profile (z, y) pushed out `w` across, about `x`, with rounded edges. */
function across(s: THREE.Shape, w: number, round: number, x = 0): THREE.BufferGeometry {
  const depth = w - round * 2;
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: round,
    bevelSize: round * 0.8,
    bevelOffset: -round * 0.8,
    bevelSegments: 2,
    curveSegments: 8,
  });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-Math.PI / 2);
  g.translate(x, 0, 0);
  return g;
}
const hole = (...p: [number, number][]) => new THREE.Path(p.map(([z, y]) => new THREE.Vector2(z, y)));

/** One side of the cab, with the doorway and the little window ahead of it cut out. */
function cabSide(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(HEAD, SILL);
  s.lineTo(FRONT - 0.48, SILL);
  s.absarc(FRONT, SILL, 0.48, Math.PI, 0, true);
  s.lineTo(2.84, SILL);
  s.quadraticCurveTo(2.9, SILL, 2.9, 0.55);
  s.lineTo(2.9, 1.02);
  s.quadraticCurveTo(2.88, 1.18, 2.7, 1.22);
  s.lineTo(2.08, 1.38);
  s.lineTo(1.62, 2.04);
  s.quadraticCurveTo(1.55, 2.14, 1.4, 2.14);
  s.lineTo(HEAD, 2.14);
  s.closePath();
  const { z, w, lo, hi } = CAB_DOOR;
  s.holes.push(hole([z - w, lo], [z, lo], [z, hi], [z - w, hi]));
  s.holes.push(hole([1.54, 1.36], [1.9, 1.36], [1.54, 1.92]));
  return s;
}
/** The hood and everything under it, as wide as the cab. */
function nose(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(FRONT - 0.04, 0.96);
  s.lineTo(FRONT - 0.04, 1.4);
  s.lineTo(2.1, 1.39);
  s.lineTo(2.7, 1.235);
  s.quadraticCurveTo(2.89, 1.19, 2.905, 1.02);
  s.lineTo(2.905, 0.5);
  s.lineTo(2.84, SILL);
  s.lineTo(FRONT + 0.48, SILL);
  s.absarc(FRONT, SILL, 0.48, 0, Math.PI / 2 + 0.05, false);
  s.closePath();
  return s;
}
/** One long side of the box, cut away over the back wheel. */
function boxSide(): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(TAIL, 0.4);
  s.lineTo(REAR - 0.5, 0.4);
  s.absarc(REAR, 0.4, 0.5, Math.PI, 0, true);
  s.lineTo(HEAD, 0.4);
  s.lineTo(HEAD, TOP);
  s.lineTo(TAIL, TOP);
  s.closePath();
  return s;
}

function wheels(k: Kit): void {
  for (const s of [-1, 1])
    for (const [wz, wide] of [
      [FRONT, 0.26],
      [REAR, 0.36],
    ] as const) {
      const x = s * (HW - wide / 2);
      const face = s * (HW + 0.005);
      k.axle({ key: wz > 0 ? 'F' : 'B', r: R, z: wz }, () => {
        k.cyl('rubber', R, wide, 20, x, R, wz);
        k.cyl('trim', R - 0.05, wide + 0.02, 20, x, R, wz);
        k.cyl('chrome', 0.25, 0.03, 18, face, R, wz);
        k.cyl('dark', 0.19, 0.035, 18, face, R, wz);
        k.cyl('chrome', 0.1, 0.07, 12, face + s * 0.01, R, wz);
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * Math.PI * 2;
          k.cyl('chrome', 0.018, 0.045, 6, face + s * 0.01, R + Math.cos(a) * 0.15, wz + Math.sin(a) * 0.15);
          k.box('chrome', 0.028, 0.09, 0.05, face, R + Math.cos(a) * 0.205, wz + Math.sin(a) * 0.205, a);
        }
      });
      k.put(
        'trim',
        new THREE.TorusGeometry(wz > 0 ? 0.47 : 0.49, 0.028, 6, 18, Math.PI),
        new THREE.Matrix4()
          .makeRotationY(Math.PI / 2)
          .setPosition(s * (wz > 0 ? CW + 0.005 : HW + 0.002), SILL, wz),
      );
      k.box('rubber', 0.26, 0.28, 0.025, s * (HW - 0.18), 0.3, wz - 0.56);
    }
  for (const wz of [FRONT, REAR]) k.cyl('dark', 0.08, 1.6, 8, 0, R, wz);
  k.box('dark', 1.3, 0.16, 5.4, 0, 0.42, 0);
}

function front(k: Kit): void {
  k.put('white', across(nose(), CW * 2 - 0.02, 0.05));
  // Bumper, a black valance, and the grille: a chrome surround with five bars.
  k.bumper(() => {
    k.box('trim', 2.0, 0.2, 0.14, 0, 0.5, 2.88);
    k.box('chrome', 2.02, 0.06, 0.12, 0, 0.6, 2.9);
  });
  k.box('chrome', 0.98, 0.34, 0.04, 0, 0.86, 2.895);
  k.box('dark', 0.9, 0.27, 0.04, 0, 0.86, 2.91);
  for (let i = 0; i < 5; i++) k.box('chrome', 0.88, 0.022, 0.03, 0, 0.76 + i * 0.05, 2.93);
  for (const s of [-1, 1]) {
    k.box('trim', 0.42, 0.28, 0.05, s * 0.74, 0.88, 2.895);
    k.box('head', 0.3, 0.17, 0.05, s * 0.71, 0.9, 2.907);
    k.box('amber', 0.06, 0.17, 0.05, s * 0.905, 0.9, 2.905);
    // Flashers in the grille.
    k.box(s > 0 ? 'red' : 'white2', 0.16, 0.07, 0.03, s * 0.3, 0.86, 2.945);
    // Mirrors, big ones, on two arms each.
    k.strut('trim', V(s * CW, 1.5, 1.78), V(s * 1.2, 1.52, 1.86), 0.025, 0.025);
    k.strut('trim', V(s * CW, 1.76, 1.68), V(s * 1.2, 1.72, 1.84), 0.025, 0.025);
    k.box('trim', 0.18, 0.32, 0.06, s * 1.22, 1.62, 1.87, 0, s * -0.12);
    k.box('glint', 0.15, 0.28, 0.01, s * 1.215, 1.62, 1.836, 0, s * -0.12);
  }
  // Windscreen: a black frame, see-through glass, a streak of sky on it, two wipers.
  const at = (x: number, y: number, out: number) => V(x, y, 2.09 - ((y - 1.39) / 0.67) * 0.47 + out);
  const strip = (x0: number, x1: number, y0: number, y1: number) =>
    k.quad('trim', at(x0, y0, 0.004), at(x1, y0, 0.004), at(x1, y1, 0.004), at(x0, y1, 0.004), V(0, 0.5, 1));
  strip(-0.96, 0.96, 1.38, 1.43);
  strip(-0.96, 0.96, 2.0, 2.07);
  strip(-0.96, -0.9, 1.38, 2.07);
  strip(0.9, 0.96, 1.38, 2.07);
  k.quad('glass', at(-0.9, 1.43, 0), at(0.9, 1.43, 0), at(0.9, 2.0, 0), at(-0.9, 2.0, 0), V(0, 0.5, 1));
  for (const x of [-0.5, 0.3]) {
    k.strut('dark', at(x - 0.24, 1.42, 0.02), at(x + 0.22, 1.53, 0.02), 0.016, 0.016);
    k.strut('dark', at(x - 0.02, 1.4, 0.02), at(x, 1.475, 0.02), 0.014, 0.014);
  }
}

function cab(k: Kit): void {
  for (const s of [-1, 1]) {
    k.put('white', across(cabSide(), 0.06, 0.012, s * (CW - 0.03)));
    const x = s * (CW + 0.002);
    // The little window ahead of the door, and the rubber round it. (The door itself: `cabDoor`.)
    k.quad('tint2', V(s * (CW - 0.03), 1.36, 1.54), V(s * (CW - 0.03), 1.36, 1.9), V(s * (CW - 0.03), 1.9, 1.56), V(s * (CW - 0.03), 1.92, 1.54), V(s, 0, 0)); // prettier-ignore
    k.box('trim', 0.03, 0.03, 0.38, x - s * 0.01, 1.35, 1.72);
    // Round the doorway: a dark rubber, so an open door has a frame behind it.
    for (const z of [CAB_DOOR.z - 0.01, CAB_DOOR.z - CAB_DOOR.w + 0.01])
      k.box('dark', 0.05, CAB_DOOR.hi - CAB_DOOR.lo, 0.02, s * (CW - 0.03), 1.34, z);
    for (const y of [CAB_DOOR.lo + 0.01, CAB_DOOR.hi - 0.01])
      k.box('dark', 0.05, 0.02, CAB_DOOR.w, s * (CW - 0.03), y, CAB_DOOR.z - CAB_DOOR.w / 2);
    k.box('plate', 0.2, 0.04, 0.72, s * (CW - 0.04), 0.4, 1.1);
    // Its two seats, high ones.
    const sx = s * 0.46;
    k.box('dark', 0.46, 0.34, 0.44, sx, 0.68, 1.12);
    k.box('seat', 0.5, 0.12, 0.5, sx, 0.85, 1.2);
    k.box('seat', 0.48, 0.66, 0.11, sx, 1.22, 0.95, -0.1);
    k.box('seat', 0.28, 0.18, 0.09, sx, 1.66, 0.9, -0.1);
  }
  // Roof, floor, and the wall behind with the way through to the back.
  k.box('white', CW * 2 - 0.04, 0.06, 1.12, 0, 2.125, 1.08);
  k.box('dark', CW * 2 - 0.1, 0.05, 1.5, 0, 0.5, 1.28);
  k.box('trim', 1.84, 0.26, 0.3, 0, 1.22, 1.86);
  k.box('dark', 1.8, 0.05, 0.24, 0, 1.36, 1.9);
  k.box('dark', 1.8, 0.7, 0.06, 0, 0.85, 1.94);
  // The wheel, dials, a radio, a screen, and yesterday's coffee.
  k.put(
    'dark',
    new THREE.TorusGeometry(0.17, 0.018, 6, 18),
    new THREE.Matrix4().makeRotationX(0.42).setPosition(0.46, 1.31, 1.51),
  );
  k.strut('dark', V(0.46, 1.31, 1.52), V(0.46, 1.19, 1.77), 0.05, 0.05);
  k.box('dark', 0.36, 0.03, 0.03, 0.46, 1.31, 1.52, 0.42);
  k.box('clear', 0.26, 0.07, 0.01, 0.46, 1.27, 1.705);
  k.box('dark', 0.26, 0.4, 0.4, 0, 1.0, 1.62);
  k.box('screen', 0.2, 0.13, 0.012, 0, 1.33, 1.7, -0.3);
  for (let i = 0; i < 4; i++)
    k.box(i % 2 ? 'amber' : 'screen', 0.03, 0.02, 0.01, -0.075 + i * 0.05, 1.2, 1.705);
  k.cyl('white', 0.036, 0.11, 10, 0.06, 1.25, 1.5, 0, 0, 0);
  k.cyl('stripe', 0.038, 0.03, 10, 0.06, 1.25, 1.5, 0, 0, 0);
}

/** The box, hollow: walls with a white face both ways. */
function shell(k: Kit): void {
  for (const s of [-1, 1]) k.put('white', across(boxSide(), 0.06, 0.02, s * (HW - 0.03)));
  k.box('white', HW * 2 - 0.02, 0.06, HEAD - TAIL, 0, TOP - 0.03, (HEAD + TAIL) / 2);
  k.box('plate', HW * 2 - 0.1, 0.05, HEAD - TAIL - 0.04, 0, FLOOR - 0.025, (HEAD + TAIL) / 2);
  // The front wall, round the way through.
  k.box('white', HW * 2 - 0.02, TOP - 2.1, 0.06, 0, (TOP + 2.1) / 2, HEAD - 0.03);
  for (const s of [-1, 1]) k.box('white', 0.7, 1.6, 0.06, s * 0.67, 1.32, HEAD - 0.03);
  // The frame the back doors shut into.
  k.box('white', HW * 2, TOP - DOOR.hi, 0.07, 0, (TOP + DOOR.hi) / 2, TAIL + 0.03);
  for (const s of [-1, 1]) {
    k.box('chrome', 0.05, DOOR.hi - DOOR.lo, 0.05, s * (HW - 0.03), (DOOR.hi + DOOR.lo) / 2, TAIL + 0.02);
    const x = s * (HW + 0.002);
    // Corner beading, a rub rail, lockers low down with their latches, vents up high.
    for (const z of [HEAD - 0.02, TAIL + 0.02])
      k.box('chrome', 0.03, TOP - 0.44, 0.03, s * (HW - 0.008), (TOP + 0.4) / 2, z);
    k.box('chrome', 0.03, 0.04, HEAD - TAIL, s * (HW - 0.005), TOP - 0.02, (HEAD + TAIL) / 2);
    k.box('trim', 0.05, 0.06, 0.92, s * (HW + 0.003), 0.43, 0.06);
    const locker = (z0: number, z1: number, y0: number, y1: number) => {
      const [m, w] = [(z0 + z1) / 2, z0 - z1];
      for (const z of [z0, z1]) k.box('seam', 0.01, y1 - y0, 0.014, x, (y0 + y1) / 2, z);
      for (const y of [y0, y1]) k.box('seam', 0.01, 0.014, w, x, y, m);
      k.box('chrome', 0.03, 0.06, 0.12, x + s * 0.006, (y0 + y1) / 2 + 0.06, z1 + 0.14);
    };
    locker(0.46, -0.3, 0.52, 0.98);
    locker(-0.36, -1.14, 0.52, 0.98);
    locker(-2.3, -2.82, 0.52, 0.98);
    for (let i = 0; i < 4; i++) k.box('seam', 0.014, 0.012, 0.3, x, 2.2 + i * 0.035, 0.24);
  }
  // Somebody's side door, on the curb side.
  const x = -HW - 0.002;
  for (const z of [0.42, -0.36]) k.box('seam', 0.01, 1.36, 0.014, x, 1.72, z);
  k.box('seam', 0.01, 0.014, 0.78, x, 2.4, 0.03);
  k.box('chrome', 0.04, 0.05, 0.16, x - 0.01, 1.07, -0.2);
}

/** What is in the back: a bench, cupboards, oxygen, a heart monitor, a light. */
function inside(k: Kit): void {
  const back = TAIL + 0.45;
  // The bench over one wheel, with belts nobody has done up.
  k.box('white', 0.5, 0.38, 2.4, -0.74, FLOOR + 0.19, -1.3);
  k.box('pad', 0.5, 0.1, 2.36, -0.74, 0.99, -1.3);
  k.box('pad', 0.07, 0.4, 2.36, -0.95, 1.36, -1.3);
  for (const z of [-0.7, -1.9]) k.box('amber2', 0.5, 0.012, 0.06, -0.74, 1.045, z);
  // Cupboards down the other side: a counter, drawers, then glass doors up top.
  k.box('white', 0.4, 0.68, 2.5, 0.78, FLOOR + 0.34, -0.95);
  k.box('counter', 0.44, 0.04, 2.5, 0.77, 1.26, -0.95);
  for (let i = 0; i < 4; i++) {
    const z = 0.0 - i * 0.6;
    for (const y of [0.76, 1.08]) {
      k.box('seam', 0.01, 0.26, 0.54, 0.577, y, z);
      k.box('white', 0.012, 0.245, 0.525, 0.573, y, z);
      k.box('chrome', 0.02, 0.02, 0.14, 0.562, y + 0.07, z);
    }
    k.box('trim', 0.01, 0.4, 0.55, 0.655, 2.12, z);
    k.box('tint', 0.012, 0.34, 0.49, 0.65, 2.12, z);
    for (let j = 0; j < 4; j++) k.box((['stripe', 'pad', 'amber2', 'white'] as const)[(i + j) % 4]!, 0.012, 0.12 + ((i * 3 + j) % 3) * 0.03, 0.08, 0.642, 2.02, z - 0.17 + j * 0.115); // prettier-ignore
  }
  k.box('white', 0.32, 0.48, 2.5, 0.82, 2.12, -0.95);
  // The monitor, a line still going across it.
  k.box('amber2', 0.2, 0.26, 0.34, 0.8, 1.42, -1.1);
  k.box('screen', 0.012, 0.15, 0.24, 0.694, 1.45, -1.1);
  for (let i = 0; i < 5; i++)
    k.box('trace', 0.012, i === 2 ? 0.09 : 0.012, i === 2 ? 0.012 : 0.05, 0.688, 1.45, -1.2 + i * 0.05);
  // Oxygen, a sharps bin, gloves, a roll of paper.
  for (const z of [back - 0.06, back + 0.14]) {
    k.cyl('oxygen', 0.075, 0.72, 14, 0.82, 0.95, z - 0.2, 0, 0, 0);
    k.cyl('chrome', 0.03, 0.1, 8, 0.82, 1.35, z - 0.2, 0, 0, 0);
  }
  k.box('stripe', 0.16, 0.2, 0.16, 0.78, 1.38, -0.3);
  k.box('white', 0.17, 0.03, 0.17, 0.78, 1.49, -0.3);
  k.box('pad', 0.12, 0.08, 0.22, 0.8, 1.32, 0.05);
  // Overhead: two strips of light, a yellow rail to hang on to, hooks for the drip.
  for (const x of [-0.35, 0.35]) k.box('lamp', 0.16, 0.02, 2.4, x, TOP - 0.07, -1.2);
  k.cyl('amber2', 0.02, 2.8, 8, 0, TOP - 0.16, -1.2, Math.PI / 2, 0, 0);
  for (const z of [0, -2.4]) k.cyl('chrome', 0.014, 0.12, 6, 0, TOP - 0.1, z, 0, 0, 0);
  // The track the stretcher rolls in on.
  for (const x of [-0.24, 0.24]) k.box('chrome', 0.04, 0.012, 2.4, x, FLOOR + 0.006, -1.6);
}

function outside(k: Kit): void {
  const lamp = (key: string, w: number, x: number, y: number, z: number) => {
    k.box('trim', w + 0.04, 0.17, 0.06, x, y, z);
    k.box(key, w, 0.13, 0.09, x, y, z);
  };
  for (const s of [-1, 1]) {
    // Along the front of the box over the cab, and over the back doors.
    lamp('red', 0.36, s * 0.76, TOP - 0.12, HEAD + 0.02);
    lamp('white2', 0.28, s * 0.36, TOP - 0.12, HEAD + 0.02);
    lamp('red', 0.3, s * 0.8, TOP - 0.08, TAIL - 0.02);
    lamp('white2', 0.24, s * 0.42, TOP - 0.08, TAIL - 0.02);
    for (const z of [0.3, -2.68]) {
      k.box('trim', 0.03, 0.17, 0.3, s * (HW + 0.004), TOP - 0.14, z);
      k.box('red', 0.05, 0.13, 0.25, s * (HW + 0.006), TOP - 0.14, z);
    }
    k.box('clear', 0.03, 0.09, 0.2, s * (HW + 0.004), TOP - 0.13, -1.2);
    // Tail lamps, in a stack beside the doors.
    k.box('chrome', 0.05, 0.42, 0.05, s * 1.02, 0.86, TAIL - 0.015);
    k.box('tail', 0.24, 0.1, 0.05, s * 0.84, 0.48, TAIL - 0.02);
    k.box('amber', 0.1, 0.1, 0.05, s * 0.64, 0.48, TAIL - 0.02);
  }
  lamp('amber', 0.24, 0, TOP - 0.08, TAIL - 0.02);
  // The step at the back, and what is on the roof.
  k.bumper(() => {
    k.box('chrome', 2.0, 0.06, 0.2, 0, 0.36, TAIL + 0.03);
    k.box('plate', 1.9, 0.02, 0.2, 0, 0.395, TAIL + 0.03);
  });
  k.box('chrome', 0.32, 0.12, 0.02, 0, 0.48, TAIL - 0.04);
  k.box('white', 0.7, 0.14, 0.8, 0, TOP + 0.05, -0.8);
  for (let i = 0; i < 5; i++) k.box('seam', 0.6, 0.012, 0.03, 0, TOP + 0.122, -0.5 - i * 0.14);
  k.cyl('dark', 0.008, 0.6, 5, 0.6, TOP + 0.3, -0.1, 0, 0, 0);
  k.cyl('dark', 0.008, 0.45, 5, -0.6, TOP + 0.22, -2.2, 0, 0, 0);
  // The siren's two horns on the cab roof.
  for (const s of [-1, 1])
    k.put('chrome', new THREE.CylinderGeometry(0.09, 0.04, 0.2, 14), new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(s * 0.62, 2.23, 1.3)); // prettier-ignore
}

export function ambulanceParts(k: Kit): void {
  wheels(k);
  front(k);
  cab(k);
  shell(k);
  inside(k);
  outside(k);
}

/** One cab door, hung from its front edge at the origin and running back from it; `s` is the side it is on. */
export function cabDoor(k: Kit, s: 1 | -1): void {
  const { w, lo, hi, win } = CAB_DOOR;
  const shape = new THREE.Shape();
  const gap = 0.008;
  shape.moveTo(-w + gap, lo + gap);
  shape.lineTo(-gap, lo + gap);
  shape.lineTo(-gap, hi - gap);
  shape.lineTo(-w + gap, hi - gap);
  shape.closePath();
  shape.holes.push(hole([-win.b, win.lo], [-win.a, win.lo], [-win.a, win.hi], [-win.b, win.hi]));
  k.put('white', across(shape, 0.055, 0.012, -s * 0.029));
  const mid = -(win.a + win.b) / 2;
  const long = win.b - win.a;
  const x = -s * 0.03;
  k.quad('tint2', V(x, win.lo, -win.b), V(x, win.lo, -win.a), V(x, win.hi, -win.a), V(x, win.hi, -win.b), V(s, 0, 0)); // prettier-ignore
  for (const y of [win.lo, win.hi]) k.box('trim', 0.066, 0.026, long + 0.03, x, y, mid);
  for (const z of [-win.a, -win.b]) k.box('trim', 0.066, win.hi - win.lo, 0.026, x, (win.lo + win.hi) / 2, z);
  // Outside a handle; inside a dark card, an armrest, a pocket with a clipboard in it.
  k.box('chrome', 0.035, 0.04, 0.16, s * 0.014, 1.24, -0.61);
  k.box('dark', 0.012, 0.62, w - 0.1, -s * 0.062, 1.0, -w / 2);
  k.box('trim', 0.07, 0.05, 0.4, -s * 0.095, 1.16, -0.4);
  k.box('trim', 0.05, 0.16, 0.46, -s * 0.085, 0.79, -0.4);
  k.box('white', 0.012, 0.18, 0.14, -s * 0.085, 0.9, -0.32);
}

/** One back door, hung from its hinge at the origin; `s` is the side it hangs on. It runs toward -s. */
export function backDoor(k: Kit, s: 1 | -1): void {
  const g = (x: number) => -s * x;
  const h = DOOR.hi - DOOR.lo;
  const piece = (x0: number, x1: number, y0: number, y1: number) =>
    k.box('white', x1 - x0, y1 - y0, 0.05, g((x0 + x1) / 2), (y0 + y1) / 2, 0);
  piece(0.01, WIN.x0, DOOR.lo, DOOR.hi);
  piece(WIN.x1, DOOR.w, DOOR.lo, DOOR.hi);
  piece(WIN.x0, WIN.x1, DOOR.lo, WIN.lo);
  piece(WIN.x0, WIN.x1, WIN.hi, DOOR.hi);
  const [cx, cy] = [(WIN.x0 + WIN.x1) / 2, (WIN.lo + WIN.hi) / 2];
  k.box('glass', WIN.x1 - WIN.x0, WIN.hi - WIN.lo, 0.012, g(cx), cy, 0);
  for (const y of [WIN.lo, WIN.hi]) k.box('trim', WIN.x1 - WIN.x0 + 0.05, 0.035, 0.065, g(cx), y, 0);
  for (const x of [WIN.x0, WIN.x1]) k.box('trim', 0.035, WIN.hi - WIN.lo, 0.065, g(x), cy, 0);
  // The edge they meet at, a long bright handle, hinges, and a grey panel and a grab bar inside.
  k.box('trim', 0.02, h, 0.055, g(DOOR.w - 0.006), DOOR.lo + h / 2, 0);
  k.box('chrome', 0.05, 0.32, 0.05, g(DOOR.w - 0.1), 1.42, -0.045);
  for (const y of [0.8, 1.5, 2.2]) k.cyl('chrome', 0.022, 0.14, 8, g(0.005), y, -0.028, 0, 0, 0);
  k.box('counter', DOOR.w - 0.2, 0.8, 0.012, g(DOOR.w / 2), 1.08, 0.03);
  k.box('amber2', 0.6, 0.035, 0.05, g(DOOR.w / 2), 1.36, 0.055);
}

/** Where the lettering goes. */
export const AMBULANCE_SIGNS = { x: HW + 0.008, door: { y: 1.06, w: DOOR.w - 0.06, h: 0.86, z: -0.03 } };
