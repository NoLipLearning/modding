import * as THREE from 'three';
import { paint, PartKit } from './partKit';
import type { SetParams, SetView } from './setKit';
import { signMat } from './ticketPlace';

/**
 * The desert petrol station of "Ten Dollars of Regular": a long canopy over rows of pumps, the shop
 * across the lot, a boat somebody is towing. One function per piece, standing on the ground at its
 * middle; sizes match `content/levels/last-chance.json`. Colours are greyer than they should look,
 * because daylight brightens everything here.
 */
type Make = (p: SetParams) => THREE.Group | SetView;
type P3 = readonly [number, number, number];
const H = Math.PI / 2;
const TEAL = 0x1d6a6c;
const MUSTARD = 0xb8862a;
const CREAM = 0xb9b2a0;
const DARK = 0x1c1e22;
const STEEL = 0x8c9198;
const num = (v: unknown, or: number) => (typeof v === 'number' ? v : or);
const str = (v: unknown, or: string) => (typeof v === 'string' ? v : or);

function sign(
  g: THREE.Group,
  text: string,
  w: number,
  h: number,
  at: P3,
  ry: number,
  ink: string,
  board: string,
) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), signMat(text, ink, board, w, h));
  m.position.set(...at);
  m.rotation.y = ry;
  g.add(m);
}

/** One side of a pump: screen, buttons, price, and the nozzle on its hose. `s` is the side (+1 faces +x). */
function pumpFace(k: PartKit, s: number, hung: boolean): void {
  const x = s * 0.46;
  k.box(DARK, [0.05, 1.25, 0.74], [x, 1.28, 0]);
  k.box(0x5f6a6c, [0.03, 0.24, 0.4], [x + s * 0.03, 1.66, -0.1]);
  k.box(0xc9c4b4, [0.03, 0.12, 0.3], [x + s * 0.03, 1.44, -0.1]);
  for (let i = 0; i < 3; i++)
    k.box([0x9a8a22, 0x2a6a46, 0x8a3a2a][i]!, [0.03, 0.12, 0.12], [x + s * 0.03, 1.22, -0.26 + i * 0.16]);
  k.box(0x2c6a3c, [0.09, 0.1, 0.1], [x + s * 0.06, 1.0, 0.26]);
  if (hung) {
    k.box(0x1f7a3a, [0.12, 0.24, 0.07], [x + s * 0.12, 1.08, 0.26], [0, 0, s * 0.3]);
    k.box(STEEL, [0.04, 0.2, 0.04], [x + s * 0.16, 0.9, 0.26], [0, 0, s * 0.5]);
  }
  const hose = new THREE.CatmullRomCurve3([
    new THREE.Vector3(x + s * 0.12, 1.14, 0.26),
    new THREE.Vector3(x + s * 0.3, 0.6, 0.34),
    new THREE.Vector3(x + s * 0.22, 0.34, 0.46),
    new THREE.Vector3(x + s * 0.12, 0.9, 0.52),
    new THREE.Vector3(x, 2.3, 0.44),
  ]);
  k.add(paint(DARK, 0.05), new THREE.TubeGeometry(hose, 16, 0.025, 6), [0, 0, 0]);
}

export const FUEL_PIECES: Record<string, Make> = {
  /** The roof over the pumps: `w` across x, `d` deep, its underside at 4.6 m. `text` on its near edge. */
  fuelCanopy: (p) => {
    const w = num(p.w, 42);
    const d = num(p.d, 14);
    const k = new PartKit();
    k.box(0x9c988c, [w, 0.12, d], [0, 4.66, 0]);
    k.box(CREAM, [w + 0.2, 0.3, d + 0.2], [0, 5.62, 0]);
    k.box(MUSTARD, [w + 0.26, 0.16, d + 0.26], [0, 4.72, 0]);
    k.box(TEAL, [w + 0.2, 0.72, d + 0.2], [0, 5.14, 0]);
    // The panels and lamps underneath.
    for (let x = -w / 2 + 2; x < w / 2; x += 4) {
      k.box(0x6d6a62, [0.05, 0.02, d - 0.4], [x, 4.59, 0]);
      for (const z of [-d / 4, d / 4])
        k.box(0xe8e4d4, [0.7, 0.05, 0.7], [x + 2 > w / 2 ? x : x + 2, 4.58, z]);
    }
    const g = k.build('set:fuelCanopy');
    const text = str(p.text, 'LAST CHANCE FUEL');
    sign(g, text, 7, 0.66, [-w / 2 + 6, 5.14, -d / 2 - 0.12], Math.PI, '#e8dcb8', '#1d6a6c');
    sign(g, text, 7, 0.66, [w / 2 - 6, 5.14, d / 2 + 0.12], 0, '#e8dcb8', '#1d6a6c');
    return g;
  },
  /** One raised island: curb, pump, the canopy's column, a bin, and the round guard at its near end (-z). */
  fuelIsland: (p) => {
    const k = new PartKit();
    const len = num(p.len, 10);
    k.box(MUSTARD, [1.36, 0.14, len], [0, 0.07, 0]);
    k.box(0x9c988c, [1.1, 0.02, len - 0.26], [0, 0.15, 0]);
    // The pump: a tall housing with a cap, a face on each side.
    k.box(0x8d9092, [0.86, 2.7, 1.0], [0, 1.45, -1.1]);
    k.box(CREAM, [1.24, 0.24, 1.3], [0, 2.9, -1.1]);
    const face = new PartKit();
    for (const s of [-1, 1]) pumpFace(face, s, !(p.out === true && s < 0));
    const f = face.build('pump');
    f.position.z = -1.1;
    // The column that holds the roof up.
    k.box(0x6a5a4c, [0.8, 2.5, 0.8], [0, 1.35, 1.5]);
    k.box(TEAL, [0.32, 4.6, 0.32], [0, 2.3, 1.5]);
    // A rubbish bin with the squeegee bucket on it.
    k.box(DARK, [0.6, 0.95, 0.6], [0, 0.62, -2.6]);
    k.box(0x2c2f34, [0.66, 0.1, 0.66], [0, 1.12, -2.6]);
    // The guard: half a drum of concrete, painted.
    const z = -len / 2 - 1;
    k.add(paint(TEAL), new THREE.CylinderGeometry(0.85, 0.85, 0.95, 20, 1, false, H, Math.PI), [
      0,
      0.47,
      z + 0.3,
    ]);
    k.box(TEAL, [1.7, 0.95, 0.05], [0, 0.47, z + 0.3]);
    k.add(paint(0xa8a294), new THREE.CylinderGeometry(0.9, 0.9, 0.07, 20, 1, false, H, Math.PI), [
      0,
      0.97,
      z + 0.3,
    ]);
    const g = k.build('set:fuelIsland');
    g.add(f);
    const n = str(p.text, '7');
    for (const s of [-1, 1]) sign(g, n, 0.5, 0.36, [s * 0.44, 2.36, -1.1], s * H, '#e8dcb8', '#1c1e22');
    return g;
  },
  /** The nozzle lying where it fell, its hose running back to the pump (which stands at +x). */
  nozzleDown: () => {
    const k = new PartKit();
    const hose = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.05, 0.05, 0),
      new THREE.Vector3(0.3, 0.03, 0.2),
      new THREE.Vector3(0.62, 0.05, 0.05),
      new THREE.Vector3(0.95, 0.5, 0.3),
      new THREE.Vector3(1.02, 1.3, 0.4),
    ]);
    k.add(paint(DARK, 0.05), new THREE.TubeGeometry(hose, 18, 0.025, 6), [0, 0, 0]);
    k.box(0x1f7a3a, [0.24, 0.08, 0.11], [-0.05, 0.06, 0], [0, 0.4, 0]);
    k.tube(STEEL, [0.018, 0.018, 0.24], [-0.25, 0.06, 0.06], [0, 0.4, H], 8);
    return k.build('set:nozzleDown');
  },
  /** What was in his pockets: a phone, a wallet, keys. */
  phoneAndWallet: () =>
    new PartKit()
      .box(0x14161a, [0.08, 0.014, 0.16], [0, 0.01, 0], [0, 0.5, 0])
      .box(0x3a4a5a, [0.066, 0.003, 0.14], [0, 0.0185, 0], [0, 0.5, 0])
      .box(0x4a2e1c, [0.12, 0.03, 0.1], [0.3, 0.016, 0.12], [0, -0.4, 0])
      .box(STEEL, [0.05, 0.01, 0.03], [0.12, 0.008, 0.26], [0, 1, 0])
      .build('set:phoneAndWallet'),
  /** A speedboat on its trailer, bow toward +z. */
  boatTrailer: () => {
    const k = new PartKit();
    const hull = new THREE.CylinderGeometry(1.15, 0.45, 5.4, 14, 1, false, 0, Math.PI).rotateZ(H).rotateY(H);
    k.add(paint(0x24304c), hull.rotateX(Math.PI).translate(0, 0, 0), [0, 1.5, 0]);
    k.box(0x24304c, [2.2, 0.75, 4.6], [0, 1.35, -0.4]);
    k.box(CREAM, [2.26, 0.14, 4.7], [0, 1.78, -0.4]);
    k.add(
      paint(0x24304c),
      new THREE.ConeGeometry(1.1, 2.1, 4)
        .rotateY(H / 2)
        .rotateX(H)
        .scale(1, 0.55, 1),
      [0, 1.42, 2.9],
    );
    k.box(0x5a5e66, [1.7, 0.1, 3], [0, 1.88, -0.7]);
    k.box(0x9aa4ac, [1.6, 0.5, 0.05], [0, 2.12, 0.9], [-0.6, 0, 0]);
    for (const x of [-0.8, 0.8])
      for (const z of [-1.6, 0.4]) k.tube(STEEL, [0.025, 0.025, 1.1], [x, 2.4, z], [0, 0, 0], 6);
    k.box(0x2a3a5a, [1.9, 0.06, 2.3], [0, 2.96, -0.6]);
    k.box(DARK, [0.45, 0.9, 0.5], [0, 1.6, -3]);
    for (const x of [-0.6, 0.6]) k.box(0x6a6e74, [0.1, 0.12, 6], [x, 0.66, -0.1]);
    k.box(0x6a6e74, [0.12, 0.12, 2], [0, 0.6, 3.7]);
    for (const x of [-1.15, 1.15])
      for (const z of [-1.2, -0.4]) k.tube(DARK, [0.34, 0.34, 0.24], [x, 0.34, z], [0, 0, H], 16);
    return k.build('set:boatTrailer');
  },
  /** The shop across the lot, its front toward +z: `w` wide. */
  fuelStore: (p) => {
    const w = num(p.w, 26);
    const k = new PartKit();
    k.box(0x9a835e, [w, 5, 12], [0, 2.5, -6]);
    k.box(0x7c6748, [w + 0.4, 0.5, 12.4], [0, 5, -6]);
    k.box(0x8a7452, [8, 6.4, 1.4], [0, 3.2, 0.2]);
    k.box(TEAL, [w + 0.1, 0.5, 0.2], [0, 3.6, 0.08]);
    for (let i = 0; i < 6; i++) {
      const x = -w / 2 + 2 + (i * (w - 4)) / 5;
      if (Math.abs(x) > 4.4) k.box(0x2c3a44, [2.9, 2.2, 0.1], [x, 1.6, 0.04]);
    }
    k.box(0x2c3a44, [3.4, 2.6, 0.1], [0, 1.4, 0.94]);
    k.box(STEEL, [0.08, 2.6, 0.12], [0, 1.4, 0.98]);
    for (const x of [-6, 6.5]) k.box(0xa8b4b8, [1.5, 1.9, 0.8], [x, 0.95, 0.6]);
    const g = k.build('set:fuelStore');
    sign(g, 'LAST CHANCE\nBAIT  ICE  JERKY', 6.4, 2, [0, 4.9, 0.92], 0, '#e8dcb8', '#1d6a6c');
    return g;
  },
  /** A block wall along x, `len` long. */
  blockWall: (p) => {
    const len = num(p.len, 30);
    const k = new PartKit();
    k.box(0x6e5442, [len, 1.8, 0.25], [0, 0.9, 0]);
    k.box(0x5a4434, [len, 0.12, 0.34], [0, 1.84, 0]);
    for (let x = -len / 2; x <= len / 2; x += 6) k.box(0x5a4434, [0.45, 2.05, 0.45], [x, 1.02, 0]);
    return k.build('set:blockWall');
  },
  /** Bare hills on the horizon along x, `len` long. */
  desertHills: (p) => {
    const len = num(p.len, 300);
    const k = new PartKit();
    const n = 14;
    for (const [row, hex] of [
      [0, 0x8b8494],
      [1, 0x93826f],
    ] as const) {
      const s = new THREE.Shape();
      s.moveTo(-len / 2, -2);
      for (let i = 0; i <= n; i++) {
        const v = Math.sin(i * 12.9 + row * 47) * 43758.5;
        s.lineTo(-len / 2 + (i * len) / n, (row ? 3 : 8) + (v - Math.floor(v)) * (row ? 5 : 13));
      }
      s.lineTo(len / 2, -2);
      s.closePath();
      k.add(paint(hex, 0.3), new THREE.ShapeGeometry(s), [0, 0, row * 12]);
    }
    return k.build('set:desertHills', false);
  },
  /** The back of a pickup let down: the gate lying flat and what is in the bed. Set it at the truck's back edge, which faces -z. */
  tailgateDown: () => {
    const k = new PartKit();
    k.box(0x9a9ea4, [1.6, 0.06, 0.56], [0, 0.84, -0.3]);
    k.box(0x2a2c30, [1.5, 0.02, 0.5], [0, 0.875, -0.3]);
    k.box(0x17181b, [1.56, 0.46, 0.02], [0, 1.08, -0.015]);
    // A compressor, a toolbox, a coil of air line.
    k.tube(0x8a3a2a, [0.17, 0.17, 0.62], [-0.36, 1.07, -0.03], [0, 0, H], 14);
    k.box(0x3a4a5a, [0.5, 0.26, 0.06], [0.42, 1.01, -0.04]);
    k.box(STEEL, [0.2, 0.03, 0.05], [0.42, 1.16, -0.06]);
    k.add(paint(MUSTARD), new THREE.TorusGeometry(0.13, 0.025, 6, 16), [0.05, 1.03, -0.05]);
    return k.build('set:tailgateDown');
  },
};

/** Brown strap sandals, on a bare foot (the joint is the ankle). */
export function wornSandal(): THREE.Group {
  const k = new PartKit();
  k.box(0x3a2a1c, [0.25, 0.03, 0.52], [0, -0.279, 0.08]);
  k.box(0x6a4a2c, [0.25, 0.06, 0.07], [0, -0.215, 0.2], [0.25, 0, 0]);
  k.box(0x6a4a2c, [0.22, 0.07, 0.06], [0, -0.16, 0.05], [0.4, 0, 0]);
  return k.build('wear:sandal');
}
