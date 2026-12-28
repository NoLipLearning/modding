import * as THREE from 'three';
import type { Kit } from './carKit';

/**
 * Engine 1's shape: a flat-nosed cab, a pump panel, a body of roll-up lockers with the hose bed and
 * ladders on top, a step at the back. Built from the same bag of parts as the cars (`carKit.ts`), to
 * the same level of detail. Vehicle frame: +x to the driver's side, +z forward; 7.2 m by 2.3 m, which
 * is the footprint the rules give it (`ENGINE_HALF`).
 */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const FRONT = 2.2;
const REAR = -1.95;
const R = 0.5;
const SILL = 0.46;
/** Half the width of the cab and the body. */
const HW = 1.08;
export const CAB_TOP = 2.42;
/** Where the cab ends and the pump panel starts, and where that gives way to the lockers. */
const CAB_BACK = 0.62;
const LOCKER = 0.02;
const TAIL = -3.42;
const DECK = 1.92;

/** A side profile (z, y) pushed out `w` across, with rounded edges. */
function across(s: THREE.Shape, w: number, round: number): THREE.BufferGeometry {
  const depth = w - round * 2;
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: round,
    bevelSize: round * 0.8,
    bevelOffset: -round * 0.8,
    bevelSegments: 3,
    curveSegments: 8,
  });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-Math.PI / 2);
  return g;
}

function cab(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(CAB_BACK, SILL);
  s.lineTo(FRONT - 0.6, SILL);
  s.absarc(FRONT, SILL, 0.6, Math.PI, 0, true);
  s.lineTo(3.3, SILL);
  s.quadraticCurveTo(3.42, SILL, 3.42, 0.6);
  s.lineTo(3.42, 1.3);
  // The windscreen leans back a little, under a brow.
  s.lineTo(3.3, 2.2);
  s.quadraticCurveTo(3.27, CAB_TOP, 3.02, CAB_TOP);
  s.lineTo(1.5, CAB_TOP);
  // A raised roof over the crew seats.
  s.quadraticCurveTo(1.38, CAB_TOP + 0.13, 1.2, CAB_TOP + 0.13);
  s.lineTo(CAB_BACK + 0.12, CAB_TOP + 0.13);
  s.quadraticCurveTo(CAB_BACK, CAB_TOP + 0.13, CAB_BACK, CAB_TOP);
  s.closePath();
  return across(s, HW * 2, 0.09);
}

function lockers(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(LOCKER, SILL);
  s.lineTo(REAR + 0.62, SILL);
  s.absarc(REAR, SILL, 0.62, 0, Math.PI, false);
  s.lineTo(TAIL, SILL);
  s.lineTo(TAIL, DECK);
  s.lineTo(LOCKER, DECK);
  s.closePath();
  return across(s, HW * 2, 0.045);
}

function wheels(k: Kit): void {
  for (const s of [-1, 1]) {
    for (const [wz, wide] of [
      [FRONT, 0.32],
      [REAR, 0.5],
    ] as const) {
      const x = s * (HW + 0.03 - wide / 2);
      k.axle({ key: wz > 0 ? 'F' : 'B', r: R, z: wz }, () => {
        k.cyl('rubber', R, wide, 22, x, R, wz);
        // Tread shoulders, a deep bright rim, ten nuts and a hub.
        k.cyl('trim', R - 0.05, wide + 0.02, 22, x, R, wz);
        const face = s * (HW + 0.045);
        k.cyl('chrome', 0.31, 0.03, 20, face, R, wz);
        k.cyl('dark', 0.24, 0.035, 20, face, R, wz);
        k.cyl('chrome', 0.13, 0.09, 12, face + s * 0.01, R, wz);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          k.cyl('chrome', 0.022, 0.05, 6, face + s * 0.012, R + Math.cos(a) * 0.19, wz + Math.sin(a) * 0.19);
        }
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + 0.3;
          k.box('chrome', 0.03, 0.12, 0.07, face, R + Math.cos(a) * 0.245, wz + Math.sin(a) * 0.245, a);
        }
      });
      // A polished lip round the arch, and a mudflap.
      k.put(
        'chrome',
        new THREE.TorusGeometry(0.6, 0.035, 6, 20, Math.PI),
        new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(s * (HW + 0.005), SILL, wz),
      );
      k.box('rubber', 0.32, 0.34, 0.03, s * (HW - 0.2), 0.36, wz - 0.72);
    }
  }
  for (const wz of [FRONT, REAR]) k.cyl('dark', 0.1, 1.7, 8, 0, R, wz);
}

function nose(k: Kit): void {
  // The bumper sticks out with a tray of hose in it, polished, on black steel.
  k.bumper(() => {
    k.box('chrome', 2.24, 0.26, 0.12, 0, 0.6, 3.54);
    for (const s of [-1, 1]) k.box('chrome', 0.12, 0.26, 0.22, s * 1.06, 0.6, 3.44, 0, s * 0.35);
    k.box('dark', 2.0, 0.1, 0.2, 0, 0.72, 3.45);
    k.box('plate', 2.1, 0.025, 0.24, 0, 0.745, 3.46);
    for (let i = 0; i < 5; i++)
      k.box('hose', 0.6, 0.035, 0.05, -0.1 + (i % 2) * 0.03, 0.775, 3.37 + i * 0.045);
    // Tow eyes.
    for (const s of [-1, 1])
      k.put(
        'chrome',
        new THREE.TorusGeometry(0.05, 0.018, 6, 12),
        new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(s * 0.6, 0.43, 3.56),
      );
  });
  // Grille: a chrome surround, black behind, eight bright bars.
  k.box('chrome', 1.06, 0.56, 0.05, 0, 1.06, 3.42);
  k.box('dark', 0.96, 0.46, 0.05, 0, 1.06, 3.435);
  for (let i = 0; i < 8; i++) k.box('chrome', 0.94, 0.02, 0.03, 0, 0.87 + i * 0.054, 3.465);
  k.box('chrome', 0.03, 0.46, 0.035, 0, 1.06, 3.47);
  for (const s of [-1, 1]) {
    // Twin lamps in a polished box, an indicator over them, a red flasher under.
    k.box('chrome', 0.42, 0.24, 0.06, s * 0.78, 1.0, 3.42);
    for (const x of [0.68, 0.88]) {
      k.cyl('dark', 0.092, 0.05, 16, s * x, 1.0, 3.44, Math.PI / 2, 0, 0);
      k.cyl('head', 0.076, 0.06, 16, s * x, 1.0, 3.445, Math.PI / 2, 0, 0);
    }
    k.box('chrome', 0.42, 0.14, 0.05, s * 0.78, 1.21, 3.42);
    k.box('amber', 0.15, 0.08, 0.04, s * 0.88, 1.21, 3.445);
    k.box('red', 0.15, 0.08, 0.04, s * 0.68, 1.21, 3.445);
  }
  // The old mechanical siren, and a bell somebody still polishes.
  k.cyl('chrome', 0.13, 0.2, 18, -0.62, 0.89, 3.47, Math.PI / 2, 0, 0);
  k.cyl('dark', 0.1, 0.21, 18, -0.62, 0.89, 3.475, Math.PI / 2, 0, 0);
  for (let i = 0; i < 6; i++) k.box('chrome', 0.21, 0.014, 0.02, -0.62, 0.89, 3.585, 0, 0, (i * Math.PI) / 6);
  k.put(
    'gold',
    new THREE.LatheGeometry(
      [
        [0.13, 0],
        [0.115, 0.03],
        [0.085, 0.1],
        [0.075, 0.16],
        [0.04, 0.2],
        [0, 0.21],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      16,
    ),
    new THREE.Matrix4().setPosition(0.62, 0.8, 3.48),
  );
  k.strut('chrome', V(0.62, 0.74, 3.36), V(0.62, 1.04, 3.42), 0.03, 0.03);
  // Windscreen in two panes, its frame, and three wipers of which two are the right way up.
  const lo = 1.42;
  const hi = 2.18;
  const z = (y: number) => 3.42 - ((y - 1.3) / 0.9) * 0.12;
  const pane = (x0: number, x1: number) =>
    k.quad(
      'tint',
      V(x0, lo, z(lo) + 0.012),
      V(x1, lo, z(lo) + 0.012),
      V(x1, hi, z(hi) + 0.012),
      V(x0, hi, z(hi) + 0.012),
      V(0, 0.1, 1),
    );
  k.quad(
    'trim',
    V(-1.0, lo - 0.05, z(lo - 0.05) + 0.006),
    V(1.0, lo - 0.05, z(lo - 0.05) + 0.006),
    V(1.0, hi + 0.04, z(hi + 0.04) + 0.006),
    V(-1.0, hi + 0.04, z(hi + 0.04) + 0.006),
    V(0, 0.1, 1),
  );
  pane(-0.96, -0.025);
  pane(0.025, 0.96);
  k.quad(
    'glint',
    V(-0.86, lo + 0.1, z(lo) + 0.014),
    V(-0.7, lo + 0.1, z(lo) + 0.014),
    V(-0.36, hi - 0.08, z(hi) + 0.02),
    V(-0.52, hi - 0.08, z(hi) + 0.02),
    V(0, 0.1, 1),
  );
  for (const [x, a] of [
    [-0.55, 0.9],
    [0.4, 0.9],
  ] as const) {
    k.box('dark', 0.5, 0.018, 0.018, x, lo + 0.12, z(lo) + 0.03, 0, 0, a * 0.35);
    k.cyl('dark', 0.025, 0.03, 8, x - 0.24, lo + 0.03, z(lo) + 0.03, Math.PI / 2, 0, 0);
  }
  k.box('paint', 2.0, 0.07, 0.16, 0, 2.27, 3.36);
}

/** One cab door on side `s`, from z0 (front) to z1: seams, window, handle, grab rail, step. */
function cabDoor(k: Kit, s: number, z0: number, z1: number, low: number): void {
  const x = s * (HW + 0.004);
  const mid = (z0 + z1) / 2;
  const w = z0 - z1;
  for (const z of [z0, z1]) k.box('dark', 0.012, 2.2 - low, 0.016, x, (2.2 + low) / 2, z);
  k.box('dark', 0.012, 0.016, w, x, low, mid);
  k.box('dark', 0.012, 0.016, w, x, 2.2, mid);
  k.box('trim', 0.02, 0.66, w - 0.12, x, 1.8, mid);
  k.box('tint', 0.026, 0.58, w - 0.2, x, 1.8, mid);
  k.quad(
    'glint',
    V(x + s * 0.015, 1.54, mid + 0.14),
    V(x + s * 0.015, 1.54, mid + 0.04),
    V(x + s * 0.015, 2.06, mid - 0.16),
    V(x + s * 0.015, 2.06, mid - 0.06),
    V(s, 0, 0),
  );
  k.box('chrome', 0.05, 0.05, 0.16, x + s * 0.015, 1.36, z1 + 0.15);
  k.box('dark', 0.02, 0.09, 0.2, x, 1.36, z1 + 0.15);
  // Grab rail behind the door, on two feet.
  k.cyl('chrome', 0.018, 0.8, 8, x + s * 0.06, 1.55, z1 - 0.055, 0, 0, 0);
  for (const y of [1.18, 1.92]) k.box('chrome', 0.07, 0.03, 0.03, x + s * 0.03, y, z1 - 0.055);
}

function cabSides(k: Kit): void {
  for (const s of [-1, 1]) {
    cabDoor(k, s, 3.2, 2.18, 1.12);
    cabDoor(k, s, 1.5, 0.78, 0.62);
    // Steps under both doors, tread plate on top.
    k.box('chrome', 0.18, 0.05, 0.56, s * (HW - 0.02), 0.36, 1.14);
    k.box('plate', 0.2, 0.02, 0.56, s * (HW - 0.02), 0.39, 1.14);
    // Two big mirrors on arms.
    k.strut('chrome', V(s * 1.06, 2.1, 3.2), V(s * 1.3, 2.05, 3.36), 0.025, 0.025);
    k.strut('chrome', V(s * 1.06, 1.6, 3.24), V(s * 1.3, 1.7, 3.36), 0.025, 0.025);
    k.box('trim', 0.2, 0.42, 0.07, s * 1.33, 1.88, 3.36, 0, s * -0.12);
    k.box('glint', 0.17, 0.38, 0.01, s * 1.325, 1.88, 3.322, 0, s * -0.12);
    // Exhaust stack behind the cab on one side, a spotlight on the other.
    k.box('gold', 0.012, 0.025, 2.5, s * (HW + 0.004), 1.245, 2.1);
    k.box('white', 0.012, 0.13, 2.56, s * (HW + 0.002), 1.17, 2.02);
  }
  k.cyl('chrome', 0.055, 1.0, 12, -0.98, 2.3, 0.52, 0, 0, 0);
  k.cyl('dark', 0.045, 1.02, 12, -0.98, 2.3, 0.52, 0, 0, 0);
}

function lightBars(k: Kit): void {
  const y = CAB_TOP;
  const z = 2.75;
  k.box('dark', 1.9, 0.06, 0.36, 0, y + 0.05, z);
  for (const s of [-1, 1]) {
    for (const [x, key] of [
      [0.22, 'white2'],
      [0.5, 'red'],
      [0.78, 'red'],
    ] as const)
      k.box(key, 0.25, 0.13, 0.3, s * x, y + 0.145, z);
    k.box('trim', 0.02, 0.15, 0.32, s * 0.925, y + 0.145, z);
    // Horns on the roof.
    k.cyl('chrome', 0.045, 0.5, 12, s * 0.36, y + 0.09, 2.2, Math.PI / 2, 0, 0);
    k.put(
      'chrome',
      new THREE.CylinderGeometry(0.1, 0.045, 0.14, 14, 1, true),
      new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(s * 0.36, y + 0.09, 2.5),
    );
    // Beacons high on the back corners.
    k.box('dark', 0.24, 0.05, 0.2, s * 0.9, DECK + 0.3, TAIL + 0.12);
    k.cyl('red', 0.09, 0.14, 14, s * 0.9, DECK + 0.39, TAIL + 0.12, 0, 0, 0);
    k.cyl('dark', 0.095, 0.02, 14, s * 0.9, DECK + 0.47, TAIL + 0.12, 0, 0, 0);
    // Small ones down the sides.
    for (const lz of [-0.55, -3.1]) {
      k.box('chrome', 0.02, 0.13, 0.24, s * (HW + 0.006), 1.8, lz);
      k.box(lz > -1 ? 'red' : 'white2', 0.03, 0.085, 0.19, s * (HW + 0.012), 1.8, lz);
    }
  }
  k.box('dark', 1.9, 0.016, 0.3, 0, y + 0.22, z);
}

/** The pump: gauges, levers and outlets, on both sides. */
function pump(k: Kit): void {
  const mid = (CAB_BACK + LOCKER) / 2;
  const w = CAB_BACK - LOCKER;
  k.box('dark', 1.9, 1.3, w, 0, 1.12, mid);
  k.box('chrome', 2.06, 0.05, w, 0, 1.8, mid);
  k.box('plate', 2.0, 0.03, w, 0, 1.84, mid);
  for (const s of [-1, 1]) {
    const x = s * 1.0;
    k.box('chrome', 0.05, 1.26, w - 0.06, x, 1.12, mid);
    const g = (key: string, r: number, y: number, z: number, out: number) =>
      k.cyl(key, r, 0.03, 16, x + s * (0.03 + out), y, z);
    // Two big gauges, four small.
    for (const dz of [-0.13, 0.13]) {
      g('trim', 0.1, 1.6, mid + dz, 0);
      g('white', 0.082, 1.6, mid + dz, 0.006);
      k.box('red2', 0.012, 0.07, 0.012, x + s * 0.054, 1.62, mid + dz + 0.012, s * 0.5);
    }
    for (let i = 0; i < 4; i++) {
      const dz = -0.195 + i * 0.13;
      g('trim', 0.05, 1.4, mid + dz, 0);
      g('white', 0.038, 1.4, mid + dz, 0.006);
      // A row of pull handles with coloured ends.
      k.cyl('chrome', 0.012, 0.12, 6, x + s * 0.07, 1.24, mid + dz);
      k.cyl((['red2', 'gold', 'white', 'hose'] as const)[i]!, 0.028, 0.05, 10, x + s * 0.13, 1.24, mid + dz);
    }
    // Two outlets with caps on chains, and the big suction.
    for (const dz of [-0.14, 0.14]) {
      k.cyl('chrome', 0.07, 0.14, 14, x + s * 0.06, 1.02, mid + dz, 0, 0, Math.PI / 2 - s * 0.35);
      k.cyl('trim', 0.055, 0.15, 14, x + s * 0.07, 1.02, mid + dz, 0, 0, Math.PI / 2 - s * 0.35);
      k.cyl('chrome', 0.018, 0.09, 6, x + s * 0.06, 1.12, mid + dz, 0, 0, 0);
    }
    k.cyl('chrome', 0.15, 0.16, 20, x + s * 0.07, 0.72, mid);
    k.cyl('trim', 0.12, 0.17, 20, x + s * 0.075, 0.72, mid);
    for (let i = 0; i < 3; i++) k.box('chrome', 0.03, 0.3, 0.03, x + s * 0.155, 0.72, mid, (i * Math.PI) / 3);
  }
}

function body(k: Kit): void {
  k.put('paint', lockers());
  const shutter = (s: number, z0: number, z1: number, y0: number, y1: number) => {
    const x = s * (HW + 0.002);
    const mid = (z0 + z1) / 2;
    const w = z0 - z1;
    k.box('chrome', 0.03, y1 - y0 + 0.06, w + 0.06, x, (y0 + y1) / 2, mid);
    const n = Math.round((y1 - y0) / 0.075);
    for (let i = 0; i < n; i++)
      k.box('slat', 0.03, 0.062, w - 0.02, x + s * 0.008, y0 + ((i + 0.5) * (y1 - y0)) / n, mid);
    k.box('trim', 0.05, 0.05, 0.2, x + s * 0.012, y0 + 0.07, mid);
  };
  for (const s of [-1, 1]) {
    shutter(s, -0.08, -1.18, 0.56, 1.62);
    shutter(s, -1.36, -2.54, 1.2, 1.62);
    shutter(s, -2.7, -3.34, 0.56, 1.62);
    // Rub rail and running-board lights.
    k.box('chrome', 0.05, 0.05, 1.2, s * (HW + 0.01), 0.45, -0.62);
    k.box('chrome', 0.05, 0.05, 0.7, s * (HW + 0.01), 0.45, -3.04);
    k.box('white', 0.012, 0.13, 3.42, s * (HW + 0.002), 1.74, -1.7);
    k.box('gold', 0.012, 0.025, 3.42, s * (HW + 0.004), 1.655, -1.7);
    // Deck rails on posts.
    k.cyl('chrome', 0.022, 3.3, 8, s * 1.0, DECK + 0.26, -1.7, Math.PI / 2, 0, 0);
    for (let i = 0; i < 6; i++)
      k.cyl('chrome', 0.018, 0.26, 6, s * 1.0, DECK + 0.13, -0.1 - i * 0.64, 0, 0, 0);
  }
  k.box('dark', 1.6, 0.3, 6.6, 0, 0.42, 0);
  // The hose bed: a black tray, and the hose folded in it back and forth, every layer a bit off.
  k.box('trim', 1.3, 0.3, 3.1, 0.2, DECK + 0.1, -1.75);
  k.box('dark', 1.2, 0.02, 3.0, 0.2, DECK + 0.255, -1.75);
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 7; i++)
      k.box(
        i > 3 ? 'hose2' : 'hose',
        0.1,
        0.07,
        2.86 - ((i * 7 + j * 3) % 5) * 0.05,
        -0.3 + i * 0.165,
        DECK + 0.29 + j * 0.075,
        -1.72 - ((i * 3 + j * 5) % 4) * 0.03,
      );
  for (let i = 0; i < 7; i++)
    k.put(
      i > 3 ? 'hose2' : 'hose',
      new THREE.TorusGeometry(0.075, 0.036, 6, 8, Math.PI),
      new THREE.Matrix4()
        .makeRotationY(Math.PI / 2)
        .multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2))
        .setPosition(-0.3 + i * 0.165, DECK + 0.365, -3.14),
    );
}

/** A ladder of length `l` lying flat along z from its middle, rungs across. */
function ladder(
  k: Kit,
  key: string,
  x: number,
  y: number,
  z: number,
  l: number,
  w: number,
  tilt: number,
): void {
  const s = Math.sin(tilt);
  const c = Math.cos(tilt);
  const at = (side: number, d: number) => V(x + (side * w) / 2, y - s * d, z + c * d);
  for (const side of [-1, 1]) k.strut(key, at(side, -l / 2), at(side, l / 2), 0.045, 0.085);
  const n = Math.floor(l / 0.3);
  for (let i = 0; i < n; i++) {
    const p = at(0, -l / 2 + 0.15 + (i * (l - 0.3)) / (n - 1));
    k.cyl(key, 0.018, w, 6, p.x, p.y, p.z);
  }
}

function topside(k: Kit): void {
  // The big ladder on the curb side, up on brackets with its tip over the cab, and a wooden one inside it.
  ladder(k, 'chrome', -0.76, DECK + 0.42, -1.45, 3.7, 0.42, 0);
  ladder(k, 'wood', -0.76, DECK + 0.52, -1.75, 3.0, 0.34, 0);
  for (const z of [-0.3, -2.7]) {
    k.box('trim', 0.52, 0.05, 0.08, -0.76, DECK + 0.36, z);
    for (const s of [-1, 1]) k.box('trim', 0.05, 0.4, 0.08, -0.76 + s * 0.25, DECK + 0.2, z);
  }
  // The deck gun over the pump.
  k.cyl('trim', 0.13, 0.12, 14, 0.25, 1.92, 0.32, 0, 0, 0);
  k.cyl('chrome', 0.07, 0.3, 12, 0.25, 2.08, 0.32, 0, 0, 0);
  k.strut('chrome', V(0.25, 2.2, 0.25), V(0.25, 2.62, 0.62), 0.12, 0.12);
  k.strut('gold', V(0.25, 2.6, 0.6), V(0.25, 2.74, 0.72), 0.15, 0.15);
  k.put(
    'red2',
    new THREE.TorusGeometry(0.11, 0.018, 6, 16),
    new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(0.4, 2.2, 0.3),
  );
  // Buckets hung off the back rail: they have been told about these.
  for (const x of [0.15, 0.42]) bucket(k, x, DECK + 0.42, TAIL - 0.02);
}

/** A steel bucket hanging by its handle. */
function bucket(k: Kit, x: number, y: number, z: number): void {
  k.put(
    'slat',
    new THREE.CylinderGeometry(0.12, 0.09, 0.2, 14, 1, true),
    new THREE.Matrix4().setPosition(x, y - 0.28, z - 0.12),
  );
  k.cyl('trim', 0.09, 0.01, 14, x, y - 0.375, z - 0.12, 0, 0, 0);
  k.put(
    'trim',
    new THREE.TorusGeometry(0.12, 0.008, 5, 12, Math.PI),
    new THREE.Matrix4().setPosition(x, y - 0.18, z - 0.12),
  );
  k.cyl('trim', 0.015, 0.14, 6, x, y - 0.06, z - 0.07, Math.PI / 2, 0, 0);
}

function rear(k: Kit): void {
  const z = TAIL - 0.04;
  // Tailboard, tread plate, two grab rails, lamp stacks.
  k.bumper(() => {
    k.box('chrome', 2.2, 0.09, 0.34, 0, 0.44, TAIL - 0.02);
    k.box('plate', 2.16, 0.02, 0.32, 0, 0.495, TAIL - 0.02);
  });
  for (const s of [-1, 1]) {
    k.cyl('chrome', 0.02, 1.1, 8, s * 0.72, 1.3, z - 0.08, 0, 0, 0);
    for (const y of [0.8, 1.8]) k.box('chrome', 0.03, 0.03, 0.09, s * 0.72, y, z - 0.04);
    k.box('chrome', 0.22, 0.5, 0.04, s * 0.92, 0.86, z);
    k.box('tail', 0.17, 0.13, 0.05, s * 0.92, 1.02, z - 0.005);
    k.box('amber', 0.17, 0.13, 0.05, s * 0.92, 0.865, z - 0.005);
    k.box('clear', 0.17, 0.11, 0.05, s * 0.92, 0.715, z - 0.005);
    k.box('dark', 0.5, 0.12, 0.05, s * 0.5, 0.33, z);
  }
  k.box('chrome', 0.34, 0.18, 0.02, 0, 0.6, z - 0.005);
}

/** Everything that is not lettering. */
export function engineParts(k: Kit): void {
  k.put('paint', cab());
  k.box('white', 2.0, 0.03, 1.5, 0, CAB_TOP + 0.006, 2.35);
  nose(k);
  cabSides(k);
  lightBars(k);
  pump(k);
  body(k);
  topside(k);
  rear(k);
  wheels(k);
}
/** Where the lettering goes: the cab doors, the lockers' top band and the back. */
export const ENGINE_SIGNS = { x: HW + 0.018, back: TAIL - 0.055 };
