import * as THREE from 'three';
import { FOOTWELL, underCar } from './footwell';
import type { Kit } from './carKit';

/**
 * The dark patrol SUV (the $80 ticket stop): a rounded modern body on the patrol sedan's footprint.
 * The front seats, dash, wheels and the front door's hinge are the sedan's, so whoever drives it
 * sits and sees as before. Behind the cage it is hollow, with a hard bench, and the right rear door
 * swings. Car frame: +x to the driver's side, +z forward.
 */
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
/** The right rear door's hinge (its front edge). It swings out to +1.15 rad. */
export const SUV_REAR_DOOR = V(-0.93, 0.62, -0.32);
/** Top of the back bench where a prisoner sits, and how far forward of the back it is. */
export const SUV_BENCH = { y: 0.5, z: -1.12 };
export const SUV_ROOF = 1.82;
/** Back end of the rear door. */
const DOOR_Z = -1.32;
const BELT = 0.96;
const TOP = SUV_ROOF - 0.07;
const WHEELS = [1.45, -1.45] as const;
const ease = (t: number) => {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
};
/** How far out the side of the cabin is at a height: it leans in toward the roof. */
const lean = (y: number) => 0.84 - ((y - BELT) / (SUV_ROOF - BELT)) * 0.12;

/** A side profile (z, y) extruded `w` across with rounded edges, its ends drawn in by `ends`. */
function across(s: THREE.Shape, w: number, round: number, ends: number): THREE.BufferGeometry {
  const depth = w - round * 2;
  const g = new THREE.ExtrudeGeometry(s, {
    depth,
    bevelEnabled: true,
    bevelThickness: round,
    bevelSize: round * 0.8,
    bevelOffset: -round * 0.8,
    bevelSegments: 3,
    curveSegments: 6,
  });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-Math.PI / 2);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const z = p.getZ(i);
    p.setX(i, p.getX(i) * (1 - ends * (z > 0 ? 1 : 0.55) * ease((Math.abs(z) - 1.55) / 0.85)));
  }
  g.computeVertexNormals();
  return g;
}

/** The back wheels' arches, and how far forward and back the cabin is hollow. */
const ARCH = { z: -1.45, r: 0.43 };
const HOLLOW = { front: 0.88, back: -1.58 };
const BOTTOM = 0.36;

/** Nose, bonnet and the flat floor back to the bench. */
function frontBody(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const bot = BOTTOM;
  s.moveTo(-1.02, bot);
  s.lineTo(-0.3, bot);
  s.lineTo(0.03, FOOTWELL.under);
  s.lineTo(0.94, FOOTWELL.under);
  s.lineTo(0.97, bot);
  s.lineTo(1.45 - 0.43, bot);
  s.absarc(1.45, bot, 0.43, Math.PI, 0, true);
  s.lineTo(2.26, bot);
  // Nose: a rolled bumper, an upright grille face, a crowned bonnet.
  s.quadraticCurveTo(2.4, 0.4, 2.4, 0.56);
  s.lineTo(2.37, 0.82);
  s.quadraticCurveTo(2.34, 0.98, 2.14, 1.01);
  s.quadraticCurveTo(1.6, 1.06, 1.0, 1.05);
  s.lineTo(0.9, BELT);
  s.lineTo(HOLLOW.front, BELT);
  s.lineTo(HOLLOW.front, FOOTWELL.metal);
  s.lineTo(FOOTWELL.back, FOOTWELL.metal);
  s.lineTo(FOOTWELL.back, 0.4);
  s.lineTo(-1.02, 0.4);
  return across(s, 1.82, 0.06, 0.17);
}

/** Everything behind the bench. */
function backBody(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(-2.3, BOTTOM);
  s.lineTo(ARCH.z - ARCH.r, BOTTOM);
  s.absarc(ARCH.z, BOTTOM, ARCH.r, Math.PI, Math.acos((HOLLOW.back - ARCH.z) / ARCH.r), true);
  s.lineTo(HOLLOW.back, BELT);
  s.lineTo(-2.24, BELT);
  s.quadraticCurveTo(-2.36, 0.94, -2.37, 0.8);
  s.lineTo(-2.38, 0.5);
  s.quadraticCurveTo(-2.38, 0.38, -2.3, BOTTOM);
  return across(s, 1.82, 0.06, 0.17);
}

/** The metal over one back wheel, beside the bench: whoever sits there is between the two. */
function fender(side: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  const to = HOLLOW.back - 0.07;
  s.moveTo(-1.02, BOTTOM);
  s.lineTo(-1.02, BELT - 0.002);
  s.lineTo(to, BELT - 0.002);
  s.absarc(ARCH.z, BOTTOM, ARCH.r + 0.002, Math.acos((to - ARCH.z) / ARCH.r), 0, true);
  return across(s, 0.25, 0.004, 0).translate(side * 0.783, 0, 0);
}

/** The roof: a thick shell, bowed front to back, hanging over the tailgate. */
function roof(): THREE.BufferGeometry {
  const s = new THREE.Shape();
  s.moveTo(0.66, TOP - 0.02);
  s.quadraticCurveTo(0.3, SUV_ROOF - 0.005, -0.4, SUV_ROOF);
  s.quadraticCurveTo(-1.4, SUV_ROOF, -2.18, SUV_ROOF - 0.05);
  s.lineTo(-2.16, TOP - 0.045);
  s.lineTo(0.66, TOP - 0.045);
  return across(s, 1.56, 0.05, 0.03);
}

/** A flat panel on the cabin's side from (z0 at the belt, z1 at the roof) back to (z2 roof, z3 belt). */
function side(k: Kit, key: string, s: number, z: readonly [number, number, number, number], out = 0): void {
  const y0 = BELT;
  const y1 = TOP - 0.03;
  const x0 = s * (lean(y0) + out);
  const x1 = s * (lean(y1) + out);
  k.quad(key, V(x0, y0, z[0]), V(x1, y1, z[1]), V(x1, y1, z[2]), V(x0, y0, z[3]), V(s, 0.2, 0));
  // The inside face, so it is as solid from the back seat.
  if (key !== 'tint2')
    k.quad(
      'dark',
      V(x0 - s * 0.05, y0, z[0]),
      V(x1 - s * 0.05, y1, z[1]),
      V(x1 - s * 0.05, y1, z[2]),
      V(x0 - s * 0.05, y0, z[3]),
      V(-s, -0.2, 0),
    );
}

/** A rear door about its hinge at `o`, on side `s` (+1 the driver's). */
export function suvRearDoor(k: Kit, s: number, o: THREE.Vector3): void {
  const X = (wx: number) => o.x + s * (wx - 0.93);
  const Y = (wy: number) => o.y + wy - 0.62;
  const Z = (wz: number) => o.z + wz + 0.32;
  const mid = (-0.32 + DOOR_Z) / 2;
  const long = -0.32 - DOOR_Z;
  k.box('door', 0.05, 0.6, long, X(0.925), Y(0.66), Z(mid));
  k.box('dark', 0.07, 0.56, long - 0.03, X(0.87), Y(0.68), Z(mid));
  k.box('dark', 0.03, 0.09, 0.5, X(0.83), Y(0.78), Z(mid));
  k.box('trim', 0.02, 0.035, 0.18, X(0.96), Y(0.86), Z(DOOR_Z + 0.17));
  const at = (y: number, z: number) => V(X(lean(y)), Y(y), Z(z));
  const top = TOP - 0.06;
  // A thick frame, then glass so dark you only just see who is in there.
  k.strut('dark', at(BELT - 0.02, -0.375), at(top, -0.375), 0.1, 0.07);
  k.strut('dark', at(BELT - 0.02, DOOR_Z + 0.05), at(top, DOOR_Z + 0.05), 0.12, 0.07);
  k.strut('dark', at(top, -0.33), at(top, DOOR_Z), 0.07, 0.1);
  k.strut('trim', V(X(0.88), Y(BELT), Z(-0.33)), V(X(0.88), Y(BELT), Z(DOOR_Z)), 0.1, 0.06);
  k.quad(
    'tint2',
    at(BELT, -0.36),
    at(top, -0.36),
    at(top, DOOR_Z + 0.03),
    at(BELT, DOOR_Z + 0.03),
    V(s, 0.2, 0),
  );
  k.quad(
    'tint2',
    at(BELT, -0.36),
    at(top, -0.36),
    at(top, DOOR_Z + 0.03),
    at(BELT, DOOR_Z + 0.03),
    V(-s, -0.2, 0),
  );
}

function face(k: Kit): void {
  // Grille and lower intake in one dark mouth, slats, and lamps that wrap round the corners.
  k.box('dark', 1.02, 0.25, 0.05, 0, 0.77, 2.37, -0.1);
  for (const y of [0.7, 0.77, 0.84]) k.box('chrome', 0.98, 0.016, 0.03, 0, y, 2.4 - (y - 0.7) * 0.1);
  k.box('dark', 1.2, 0.12, 0.05, 0, 0.49, 2.385);
  k.box('trim', 1.5, 0.05, 0.1, 0, 0.39, 2.33);
  for (const s of [-1, 1]) {
    k.box('dark', 0.34, 0.17, 0.06, s * 0.64, 0.835, 2.3, -0.12, s * 0.38);
    k.box('head', 0.34, 0.095, 0.06, s * 0.64, 0.875, 2.345, -0.12, s * 0.42);
    k.box('clear', 0.32, 0.025, 0.06, s * 0.64, 0.79, 2.36, -0.12, s * 0.38);
    k.box('amber', 0.14, 0.045, 0.06, s * 0.7, 0.785, 2.3, 0, s * 0.38);
    k.box('clear', 0.11, 0.05, 0.04, s * 0.66, 0.5, 2.335, 0, s * 0.38);
    // Two creases down the bonnet.
    k.strut('paint', V(s * 0.5, 1.048, 1.05), V(s * 0.42, 1.012, 2.1), 0.05, 0.03);
    // Tail lamps, high on the corners.
    k.box('tail', 0.2, 0.24, 0.06, s * 0.73, 0.86, -2.31, 0, s * 0.3);
    k.box('amber', 0.12, 0.05, 0.05, s * 0.72, 0.69, -2.335, 0, s * 0.2);
    k.box('trim', 0.07, 0.1, 2.0, s * 0.9, 0.4, 0);
    for (const wz of WHEELS)
      k.put(
        'trim',
        new THREE.TorusGeometry(0.44, 0.04, 5, 14, Math.PI),
        new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(s * 0.89, 0.36, wz),
      );
  }
  k.bumper(() => k.box('trim', 1.5, 0.16, 0.08, 0, 0.45, -2.36));
  // Twin tailpipes, as far back as the patrol sedan's bumper guard.
  for (const s of [-1, 1]) k.box('chrome', 0.1, 0.06, 0.16, s * 0.5, 0.36, -2.42);
  // Push bar.
  k.bumper(() => {
    for (const s of [-1, 1]) {
      k.box('push', 0.06, 0.52, 0.06, s * 0.36, 0.64, 2.47);
      k.box('push', 0.05, 0.05, 0.12, s * 0.36, 0.5, 2.42);
      k.box(s > 0 ? 'red' : 'blue', 0.2, 0.045, 0.03, s * 0.2, 0.7, 2.47);
    }
    for (const y of [0.46, 0.88]) k.box('push', 0.8, 0.055, 0.055, 0, y, 2.47);
  });
}

function wheels(k: Kit): void {
  // Black steel wheels with a small bright cap.
  for (const s of [-1, 1])
    for (const wz of WHEELS) {
      k.axle({ key: wz > 0 ? 'F' : 'B', r: 0.36, z: wz }, () => {
        k.cyl('rubber', 0.36, 0.24, 18, s * 0.84, 0.36, wz);
        k.cyl('trim', 0.24, 0.25, 14, s * 0.845, 0.36, wz);
        for (let i = 0; i < 5; i++) k.box('dark', 0.02, 0.4, 0.05, s * 0.97, 0.36, wz, (i * Math.PI) / 5);
        k.cyl('rim', 0.07, 0.03, 10, s * 0.975, 0.36, wz);
      });
    }
}

function lightBar(k: Kit): void {
  const y = SUV_ROOF;
  k.box('dark', 1.24, 0.05, 0.3, 0, y + 0.025, -0.2);
  for (const s of [-1, 1])
    for (const x of [0.2, 0.44]) k.box(s > 0 ? 'red' : 'blue', 0.22, 0.09, 0.25, s * x, y + 0.09, -0.2);
  k.box('clear', 0.16, 0.09, 0.25, 0, y + 0.09, -0.2);
  k.box('dark', 1.2, 0.015, 0.26, 0, y + 0.142, -0.2);
  k.cyl('trim', 0.012, 0.5, 5, 0.5, y + 0.2, -1.8, 0, 0, 0);
}

function back(k: Kit): void {
  k.box('dark', 1.7, 0.02, 0.36, 0, 0.415, -0.85);
  for (const s of [-1, 1]) k.box('chrome', 0.1, 0.02, 0.36, s * 0.87, 0.43, -0.85);
  // The bench: one moulded shell, dished for two.
  k.box('trim', 1.32, 0.03, 0.62, 0, 0.44, -1.31);
  for (const s of [-1, 1]) {
    k.box('seat', 0.6, 0.05, 0.44, s * 0.33, SUV_BENCH.y - 0.025, -1.23, 0.06);
    k.box('seat', 0.6, 0.98, 0.09, s * 0.33, 0.98, -1.5, -0.1);
    k.box('seat', 0.3, 0.14, 0.08, s * 0.38, 1.54, -1.55);
    k.strut('dark', V(s * 0.7, 1.5, -1.46), V(s * 0.16, 0.54, -1.4), 0.045, 0.012);
    k.box('chrome', 0.05, 0.03, 0.07, s * 0.16, 0.54, -1.38);
  }
  // The cage: a solid plate from floor to belt, clear above it, and a solid header up to the roof.
  k.box('dark', 1.62, 0.58, 0.04, 0, 0.7, -0.69);
  k.box('dark', 1.46, 0.2, 0.04, 0, TOP - 0.13, -0.67);
  k.box('dark', 0.1, 0.72, 0.05, 0, 1.3, -0.68);
  // Behind the bench: closed from the seat back to the roof, so no daylight comes through.
  k.box('dark', 1.56, 0.02, 0.66, 0, BELT + 0.012, -1.9);
}

/** Everything but the two front doors and the right rear one. */
export function suvParts(k: Kit): void {
  k.put('paint', frontBody());
  k.put('paint', backBody());
  for (const s of [-1, 1]) k.put('paint', fender(s));
  underCar(k);
  k.put('paint', roof());
  k.box('dark', 1.4, 0.03, 2.5, 0, TOP - 0.09, -0.72);
  for (const s of [-1, 1]) {
    // Windscreen pillar, the wide post between the doors, and a solid rear quarter.
    k.strut('paint', V(s * 0.83, BELT, 0.98), V(s * 0.735, TOP - 0.02, 0.6), 0.07, 0.08);
    k.strut('paint', V(s * 0.8, 1.03, 1.4), V(s * 0.72, TOP - 0.02, 0.6), 0.07, 0.08);
    // The gap between them, filled on both faces.
    for (const out of [s, -s])
      k.quad(
        'dark',
        V(s * 0.83, BELT, 0.98),
        V(s * 0.8, BELT, 1.4),
        V(s * 0.735, TOP - 0.02, 0.6),
        V(s * 0.735, TOP - 0.03, 0.6),
        V(out, 0.2, 0),
      );
    side(k, 'trim', s, [-0.24, -0.24, -0.36, -0.36], 0.005);
    side(k, 'paint', s, [DOOR_Z + 0.04, DOOR_Z + 0.04, -1.54, -1.54], 0.01);
    side(k, 'tint', s, [-1.52, -1.52, -1.92, -2.02]);
    side(k, 'paint', s, [-2.0, -1.9, -2.14, -2.27], 0.01);
    k.box('trim', 0.035, 0.04, 1.9, s * 0.66, SUV_ROOF + 0.02, -0.95);
    for (const z of [0.85, -0.3, DOOR_Z]) k.box('trim', 0.014, 0.56, 0.014, s * 0.952, 0.66, z);
  }
  suvRearDoor(k, 1, V(0.93, 0.62, -0.32));
  // Windscreen, and a tailgate with a dark window and a lip over it.
  const x0 = 0.81;
  const x1 = 0.71;
  k.quad(
    'glass',
    V(-x0, 1.03, 1.4),
    V(x0, 1.03, 1.4),
    V(x1, TOP - 0.05, 0.6),
    V(-x1, TOP - 0.05, 0.6),
    V(0, 0.5, 1),
  );
  k.quad(
    'tint',
    V(-x0, BELT, -2.27),
    V(x0, BELT, -2.27),
    V(x1, TOP - 0.04, -2.12),
    V(-x1, TOP - 0.04, -2.12),
    V(0, 0.3, -1),
  );
  k.quad(
    'tint',
    V(-x0, BELT, -2.25),
    V(x0, BELT, -2.25),
    V(x1, TOP - 0.04, -2.1),
    V(-x1, TOP - 0.04, -2.1),
    V(0, -0.3, 1),
  );
  k.box('trim', 1.5, 0.03, 0.12, 0, 1.045, 1.42);
  k.box('paint', 1.36, 0.035, 0.2, 0, SUV_ROOF - 0.045, -2.24);
  k.box('tail', 0.36, 0.025, 0.02, 0, SUV_ROOF - 0.05, -2.345);
  face(k);
  wheels(k);
  lightBar(k);
  back(k);
}
