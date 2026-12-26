import * as THREE from 'three';
import { FOOTWELL, PEDALS } from './footwell';
import { CAR_SEAT } from '@ci/sim';
import type { Kit } from './carKit';
import { face } from './civilianTrim';

/**
 * The work truck of the $80 ticket stop: an old crew cab pickup (5.9 long, 2.0 wide, 1.95 high) with
 * a tailgate somebody backed into something. Same rules as `carShapes.ts`: parts per material key,
 * +x is the driver's side, +z is ahead, ground at 0, everything in the truck's own space.
 *
 * It is taller than the cars, so its seat is too: whoever drives it sits `TRUCK_SEAT_UP` higher.
 */
export const TRUCK_DOOR = new THREE.Vector3(0.985, 0.62, 1.1);
export const TRUCK_SEAT_UP = 0.2;
export const TRUCK_PLATE = { front: { y: 0.6, z: 3.03 }, rear: { y: 0.6, z: -3.07 } };
/** How far the driver's glass slides down into the door. */
export const TRUCK_GLASS_DROP = 0.72;

const BELT = 1.12;
const ROOF = 1.95;
const BPILLAR = -0.28;
const CAB_BACK = -1.28;
const WF = 1.92;
const WR = -1.92;
const ARCH = 0.5;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const smooth = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
const jit = (a: number, b: number) => {
  const v = Math.sin(a * 91.7 + b * 47.3) * 43758.5453;
  return v - Math.floor(v) - 0.5;
};

/** The lower body: a side profile pulled across, hollow at the cab, open at the bed. */
function lower(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const bot = 0.5;
  // It stops short of the tailgate, which has room to be bent in.
  s.moveTo(-2.58, 0.62);
  s.lineTo(WR - ARCH, 0.56);
  s.absarc(WR, 0.5, ARCH, Math.PI - 0.12, 0, true);
  s.lineTo(-0.3, bot);
  s.lineTo(0.03, 0.45);
  s.lineTo(1.12, 0.45);
  s.lineTo(1.15, bot);
  s.lineTo(WF - ARCH, bot);
  s.absarc(WF, 0.5, ARCH, Math.PI, 0.12, true);
  s.lineTo(2.9, 0.62);
  s.lineTo(2.9, 1.0);
  s.lineTo(2.84, 1.12);
  s.lineTo(2.6, 1.2);
  s.lineTo(1.6, 1.24);
  s.lineTo(1.36, 1.19);
  s.lineTo(1.12, BELT);
  s.lineTo(1.12, 0.5);
  s.lineTo(FOOTWELL.back, 0.5);
  s.lineTo(FOOTWELL.back, 0.62);
  s.lineTo(CAB_BACK + 0.06, 0.62);
  s.lineTo(CAB_BACK + 0.06, BELT);
  s.lineTo(CAB_BACK - 0.05, BELT);
  s.lineTo(CAB_BACK - 0.05, 1.02);
  s.lineTo(-2.58, 1.02);
  s.closePath();
  const depth = 1.88;
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelOffset: -0.03,
    bevelSegments: 1,
    curveSegments: 6,
  });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    const nose = z > 0 ? 0.08 * smooth((z - 2.1) / 0.8) : 0;
    p.setX(i, p.getX(i) * (1 - nose));
  }
  g.computeVertexNormals();
  return g;
}

/**
 * A crumpled sheet facing -z, `w` by `h`: pushed in most towards the passenger's side, where the
 * pole was.
 */
function crumple(w: number, h: number, deep: number, seed: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, 0.06, 9, 5, 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const k = Math.exp(-(((x + w * 0.24) / 0.42) ** 2)) * (0.65 + 0.5 * (y / h + 0.5));
    p.setZ(i, p.getZ(i) + deep * k + jit(Math.round(x * 50) + seed, Math.round(y * 50)) * 0.2 * k);
    p.setY(i, y - 0.1 * k * (y / h + 0.5));
  }
  g.computeVertexNormals();
  return g;
}

/** What hangs on a front door, `s` = 1 for the driver's side; `o` is where its hinge is. */
export function truckDoor(k: Kit, s: number, o: THREE.Vector3): void {
  const X = (wx: number) => o.x + s * (wx - TRUCK_DOOR.x);
  const Y = (wy: number) => o.y + wy - TRUCK_DOOR.y;
  const Z = (wz: number) => o.z + wz - TRUCK_DOOR.z;
  const P = (wx: number, wy: number, wz: number) => V(X(wx), Y(wy), Z(wz));
  const len = 1.1 - BPILLAR - 0.02;
  const mid = (1.1 + BPILLAR) / 2;
  k.box('door', 0.055, 0.58, len, X(0.972), Y(0.83), Z(mid));
  k.box('primer', 0.02, 0.055, len, X(1.004), Y(0.72), Z(mid));
  k.box('chrome', 0.035, 0.045, 0.2, X(1.01), Y(1.0), Z(-0.13));
  k.box('trim', 0.03, 0.025, len, X(0.985), Y(1.125), Z(mid));
  k.box('lining', 0.05, 0.5, len - 0.03, X(0.92), Y(0.87), Z(mid));
  k.box('lining', 0.1, 0.06, 0.6, X(0.87), Y(1.0), Z(0.3));
  k.box('chrome', 0.015, 0.03, 0.13, X(0.888), Y(1.07), Z(0.72));
  // The window frame goes with the door, and the black rain visor over it.
  k.strut('door', P(0.95, BELT, 1.06), P(0.79, 1.84, 0.62), 0.05, 0.05);
  k.strut('door', P(0.79, 1.84, 0.62), P(0.79, 1.84, BPILLAR + 0.03), 0.05, 0.05);
  k.strut('door', P(0.95, BELT, BPILLAR + 0.03), P(0.79, 1.84, BPILLAR + 0.03), 0.05, 0.05);
  k.strut('trim', P(0.85, 1.79, 0.7), P(0.84, 1.83, BPILLAR + 0.04), 0.075, 0.02);
  // The big towing mirror.
  k.box('trim', 0.16, 0.05, 0.05, X(1.05), Y(1.22), Z(0.94));
  k.box('trim', 0.2, 0.3, 0.1, X(1.17), Y(1.31), Z(0.95));
  k.box('chrome', 0.16, 0.25, 0.012, X(1.17), Y(1.31), Z(0.894));
  k.quad(
    'glassDoor',
    P(0.945, BELT, 1.02),
    P(0.8, 1.82, 0.6),
    P(0.8, 1.82, BPILLAR + 0.05),
    P(0.945, BELT, BPILLAR + 0.05),
    V(s, 0.2, 0),
  );
}

export function truckParts(k: Kit): void {
  k.put('paint', lower());
  // The dark under it, low where the footwell is.
  k.box('dark', 1.5, 0.22, 2.5, 0, 0.5, -1.25);
  k.box('dark', 1.5, 0.1, 1.12, 0, 0.42, 0.56);
  k.box('dark', 1.5, 0.22, 1.38, 0, 0.5, 1.81);
  cab(k);
  bed(k);
  nose(k);
  inside(k);
  for (const s of [-1, 1]) {
    // Side steps, and the sills over them.
    k.cyl('trim', 0.05, 2.5, 8, s * 1.0, 0.42, -0.05, Math.PI / 2, 0, 0);
    for (const z of [-0.95, 0.85]) k.box('trim', 0.2, 0.04, 0.05, s * 0.9, 0.46, z);
    k.box('sill', 0.05, 0.07, 2.35, s * 0.955, 0.54, -0.06);
    for (const wz of [WF, WR]) {
      k.put(
        'trim',
        new THREE.TorusGeometry(ARCH + 0.01, 0.035, 4, 10, Math.PI),
        new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(s * 0.96, 0.5, wz),
      );
      k.axle({ key: wz === WF ? 'F' : 'B', r: 0.42, z: wz }, () => {
        k.cyl('rubber', 0.42, 0.27, 18, s * 0.86, 0.42, wz);
        k.cyl('dark', 0.29, 0.275, 14, s * 0.862, 0.42, wz);
        k.cyl('rim', 0.09, 0.3, 8, s * 0.862, 0.42, wz);
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3;
          k.box('rim', 0.03, 0.2, 0.09, s * 0.99, 0.42 + Math.cos(a) * 0.17, wz + Math.sin(a) * 0.17, a);
        }
        k.put(
          'rim',
          new THREE.TorusGeometry(0.275, 0.025, 4, 16),
          new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(s * 0.99, 0.42, wz),
        );
      });
    }
  }
}

function cab(k: Kit): void {
  const top = ROOF - 0.05;
  k.box('paint', 1.56, 0.07, 1.86, 0, ROOF - 0.035, -0.28);
  for (const s of [-1, 1]) {
    // The roof's rolled edge, the windscreen pillar, the middle post and the back corner.
    k.strut('paint', V(s * 0.8, ROOF - 0.07, 0.64), V(s * 0.8, ROOF - 0.07, -1.2), 0.1, 0.08);
    k.strut('paint', V(s * 0.93, 1.15, 1.2), V(s * 0.78, top, 0.64), 0.07, 0.07);
    k.strut('trim', V(s * 0.93, 0.62, BPILLAR), V(s * 0.93, BELT, BPILLAR), 0.09, 0.05);
    k.strut('paint', V(s * 0.93, BELT, BPILLAR), V(s * 0.79, top, BPILLAR), 0.1, 0.06);
    k.strut('paint', V(s * 0.92, BELT, CAB_BACK + 0.02), V(s * 0.79, top, -1.17), 0.17, 0.08);
    // The back door: panel, handle, dark glass in a black frame.
    const z = (BPILLAR + CAB_BACK) / 2 - 0.01;
    const len = BPILLAR - CAB_BACK - 0.05;
    k.box('door', 0.055, 0.58, len, s * 0.972, 0.83, z);
    k.box('primer', 0.02, 0.055, len, s * 1.004, 0.72, z);
    k.box('chrome', 0.035, 0.045, 0.2, s * 1.01, 1.0, CAB_BACK + 0.2);
    k.box('lining', 0.04, 0.5, len, s * 0.92, 0.87, z);
    k.box('trim', 0.03, 0.025, len, s * 0.985, 1.125, z);
    k.quad(
      'tint',
      V(s * 0.945, BELT, BPILLAR - 0.06),
      V(s * 0.815, 1.84, BPILLAR - 0.06),
      V(s * 0.815, 1.84, -1.1),
      V(s * 0.945, BELT, -1.18),
      V(s, 0.2, 0),
    );
  }
  k.quad(
    'glass',
    V(-0.9, 1.17, 1.21),
    V(0.9, 1.17, 1.21),
    V(0.76, top, 0.66),
    V(-0.76, top, 0.66),
    V(0, 0.5, 1),
  );
  k.quad(
    'tint',
    V(-0.86, 1.16, -1.29),
    V(0.86, 1.16, -1.29),
    V(0.76, 1.85, -1.2),
    V(-0.76, 1.85, -1.2),
    V(0, 0.2, -1),
  );
  k.box('trim', 1.75, 0.05, 0.1, 0, 1.18, 1.26);
  k.box('tail', 0.4, 0.03, 0.03, 0, ROOF - 0.02, -1.215);
}

function bed(k: Kit): void {
  const z0 = CAB_BACK - 0.08;
  const len = z0 + 2.9;
  k.box('dark', 1.8, 0.04, len, 0, 1.04, (z0 - 2.9) / 2);
  k.box('paint', 1.86, 0.3, 0.06, 0, 1.18, z0 - 0.02);
  // Driver's side whole; the passenger's in grey primer, bent in at the back.
  k.box('paint', 0.11, 0.32, len, 0.915, 1.18, (z0 - 2.9) / 2);
  k.box('trim', 0.14, 0.03, len, 0.91, 1.355, (z0 - 2.9) / 2);
  k.box('primer', 0.11, 0.32, 0.95, -0.915, 1.18, z0 - 0.475);
  k.box('trim', 0.14, 0.03, 0.95, -0.91, 1.355, z0 - 0.475);
  k.strut('primer', V(-0.915, 1.18, z0 - 0.93), V(-0.8, 1.15, -2.82), 0.1, 0.3);
  k.strut('trim', V(-0.91, 1.355, z0 - 0.93), V(-0.76, 1.29, -2.8), 0.13, 0.03);
  k.box('paint', 0.11, 0.42, 0.36, 0.915, 0.82, -2.74);
  k.box('primer', 0.1, 0.42, 0.34, -0.87, 0.8, -2.7, 0.08, 0.32, 0.12);
  k.box('dark', 1.7, 0.03, 0.3, 0, 0.66, -2.72);
  // The tailgate, folded in, held shut with an orange ratchet strap.
  k.put('paint', crumple(1.66, 0.64, 0.34, 3), new THREE.Matrix4().makeTranslation(0, 1.0, -2.92));
  k.put('strap', crumple(1.68, 0.045, 0.12, 3), new THREE.Matrix4().makeTranslation(0, 1.12, -2.97));
  k.box('strap', 0.05, 0.05, 0.3, 0.84, 1.13, -2.84);
  k.box('dark', 0.24, 0.05, 0.03, 0.12, 1.2, -2.98);
  // Bumper: bent down on the same side.
  k.box('chrome', 1.15, 0.2, 0.16, 0.38, 0.62, -2.98);
  k.box('chrome', 0.8, 0.2, 0.15, -0.56, 0.55, -2.93, 0, -0.16, 0.17);
  k.box('trim', 0.4, 0.03, 0.12, 0, 0.73, -2.98);
  // The light that works, and the one this is all about: a hole, a bulb, red tape.
  k.box('tail', 0.12, 0.42, 0.07, 0.895, 1.0, -2.92);
  k.box('clear', 0.122, 0.09, 0.072, 0.895, 0.87, -2.922);
  k.box('dark', 0.13, 0.4, 0.05, -0.86, 0.98, -2.86, 0, 0, 0.1);
  k.box('tape', 0.17, 0.07, 0.012, -0.85, 1.08, -2.9, 0, 0, 0.5);
  k.box('tape', 0.17, 0.07, 0.012, -0.86, 0.95, -2.902, 0, 0, -0.35);
  k.box('tape', 0.05, 0.17, 0.01, -0.83, 0.79, -2.9, 0.1, 0, 0.15);
  // What rides in the back: a spare, a feed bucket, a length of pipe.
  k.cyl('rubber', 0.36, 0.2, 14, -0.35, 1.17, -1.85, 0, 0, 0.12);
  k.cyl('rim', 0.17, 0.21, 10, -0.35, 1.175, -1.85, 0, 0, 0.12);
  k.cyl('primer', 0.14, 0.28, 10, 0.55, 1.2, -1.65, 0, 0, 0);
  k.cyl('primer', 0.03, 1.35, 6, 0.3, 1.1, -2.1, Math.PI / 2, 0.1, 0);
}

function nose(k: Kit): void {
  k.box('dark', 1.15, 0.3, 0.05, 0, 0.96, 2.92);
  for (const y of [0.87, 0.96, 1.05]) k.box('trim', 1.1, 0.03, 0.03, 0, y, 2.955);
  k.box('paint', 1.18, 0.06, 0.05, 0, 1.13, 2.9);
  k.box('chrome', 1.86, 0.22, 0.17, 0, 0.62, 2.92);
  k.box('dark', 0.9, 0.09, 0.02, 0, 0.62, 3.01);
  k.box('paint', 0.9, 0.035, 0.9, 0, 1.24, 2.05);
  for (const s of [-1, 1]) {
    k.box('head', 0.29, 0.2, 0.06, s * 0.73, 1.0, 2.905);
    k.box('amber', 0.29, 0.06, 0.06, s * 0.73, 0.86, 2.905);
    // Brush guard: two hoops and three bars.
    k.box('push', 0.05, 0.62, 0.06, s * 0.36, 0.88, 3.06);
    k.box('push', 0.05, 0.05, 0.16, s * 0.36, 0.62, 3.0);
    for (const y of [0.84, 1.1]) k.box('push', 0.045, 0.045, 0.3, s * 0.86, y, 2.97, 0, s * 0.2);
    k.box('push', 0.045, 0.3, 0.045, s * 0.86, 0.97, 3.05);
  }
  for (const y of [0.84, 1.1]) k.box('push', 1.72, 0.05, 0.05, 0, y, 3.07);
}

function inside(k: Kit): void {
  const up = TRUCK_SEAT_UP;
  k.box('lining', 1.8, 0.03, 1.28, 0, 0.65, -0.58);
  k.box('lining', 1.8, 0.14, 0.02, 0, 0.59, FOOTWELL.back + 0.01);
  k.box('lining', 1.8, 0.025, 1.04, 0, FOOTWELL.top - 0.0125 + up, 0.58);
  k.box('lining', 1.8, 0.64, 0.05, 0, 0.83, 1.1);
  for (const s of [-1, 1]) k.box('lining', 0.02, 0.2, 1.04, s * 0.9, 0.62, 0.58);
  for (const p of PEDALS) k.box('lining', 0.1, 0.13, 0.025, 0.42 + p.x, p.y + up, 0.15 + p.z, p.tilt);
  k.box('dark', 1.6, 0.02, 1.8, 0, 1.905, -0.28);
  // Dash: long flat top, hood over the dials, vents and radio.
  k.box('lining', 1.74, 0.3, 0.32, 0, 1.05, 0.96);
  k.box('primer', 1.7, 0.03, 0.025, 0, 1.03, 0.795);
  k.box('lining', 0.46, 0.13, 0.2, 0.42, 1.25, 0.9);
  face(k, new THREE.PlaneGeometry(0.38, 0.12), 0.42, 1.25, 0.795, Math.PI, 0, 170, 256, 132);
  face(k, new THREE.PlaneGeometry(0.28, 0.12), 0, 1.12, 0.795, Math.PI, 256, 170, 256, 132);
  face(k, new THREE.PlaneGeometry(0.24, 0.07), 0, 0.98, 0.795, Math.PI, 256, 302, 256, 95);
  for (const x of [-0.65, -0.25, 0.77])
    face(k, new THREE.PlaneGeometry(0.15, 0.08), x, 1.12, 0.795, Math.PI, 0, 302, 256, 95);
  // Steering wheel and column.
  k.put(
    'lining',
    new THREE.TorusGeometry(0.17, 0.018, 6, 18),
    new THREE.Matrix4().makeRotationX(0.42).setPosition(0.42, 1.09, 0.46),
  );
  k.box('lining', 0.32, 0.03, 0.028, 0.42, 1.09, 0.46, 0.42);
  k.box('lining', 0.13, 0.11, 0.07, 0.42, 1.08, 0.46, 0.42);
  k.box('lining', 0.07, 0.07, 0.4, 0.42, 1.0, 0.67, 0.42);
  k.box('chrome', 0.16, 0.014, 0.014, 0.53, 1.06, 0.56, 0, 0.3);
  // Two seats, with the seat's top at the height the driver sits.
  for (const s of [-1, 1]) {
    const x = s * 0.42;
    k.box('lining', 0.54, 0.06, 0.56, x, CAR_SEAT - 0.04 + up, 0.15);
    k.box('lining', 0.46, 0.16, 0.4, x, 0.38 + up, 0.05);
    k.box('fabric', 0.4, 0.03, 0.48, x, CAR_SEAT - 0.012 + up, 0.17);
    k.box('lining', 0.54, 0.76, 0.14, x, 0.84 + up, -0.18, -0.12);
    k.box('fabric', 0.38, 0.64, 0.04, x, 0.84 + up, -0.1, -0.12);
    k.box('lining', 0.28, 0.16, 0.12, x, 1.3 + up, -0.25);
    k.box('buckle', 0.045, 0.07, 0.06, s * 0.15, CAR_SEAT + 0.04 + up, 0.0);
    k.box('fabric', 0.44, 0.02, 0.18, x, 1.83, 0.52);
    k.box('lining', 0.26, 0.14, 0.1, s * 0.48, 1.5, -1.11);
  }
  // The console, open, and what the licence is under: months of it.
  k.box('lining', 0.26, 0.42, 0.78, 0, 0.86, 0.2);
  k.box('dark', 0.21, 0.02, 0.5, 0, 1.075, 0.14);
  for (let i = 0; i < 13; i++)
    k.box(
      i % 4 === 1 ? 'tape' : i % 5 === 3 ? 'strap' : 'paper',
      0.13 + 0.05 * jit(i, 1),
      0.006,
      0.2 + 0.06 * jit(i, 2),
      0.1 * jit(i, 3),
      1.09 + i * 0.008,
      0.14 + 0.36 * jit(i, 4),
      0.3 * jit(i, 5),
      3 * jit(i, 6),
      0.5 * jit(i, 7),
    );
  k.cyl('paper', 0.042, 0.15, 10, 0, 1.13, 0.5, 0, 0, 0);
  k.box('paper', 0.24, 0.006, 0.17, -0.5, 1.21, 0.95, 0, 0.3);
  k.box('strap', 0.2, 0.006, 0.12, -0.3, 1.215, 0.98, 0, -0.2);
  k.box('lining', 0.05, 0.22, 0.04, 0, 1.18, 0.68, -0.3);
  k.box('lining', 0.26, 0.08, 0.035, 0, 1.72, 0.76);
  k.box('chrome', 0.23, 0.06, 0.007, 0, 1.72, 0.74);
  // Back seat, and a feed sack on it.
  k.box('lining', 1.6, 0.3, 0.46, 0, 0.72 + up, -0.92);
  k.box('fabric', 1.56, 0.03, 0.42, 0, 0.88 + up, -0.9);
  k.box('fabric', 1.58, 0.44, 0.1, 0, 1.12 + up, -1.14, -0.1);
  k.box('paper', 0.42, 0.2, 0.3, -0.42, 1.18, -0.86, 0.1, 0.3, 0.1);
}
