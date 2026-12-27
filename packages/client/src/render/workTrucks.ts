import * as THREE from 'three';
import { Kit } from './carKit';
import { paintTexture } from './signKit';
import { toon, toonUnique } from './style';

/**
 * The working vehicles parked around town: food truck, ice cream truck, garbage truck, tow truck, school bus,
 * golf cart and motorbike. They came out of Blender as a handful of blocks each, toys next to the cars, so
 * they are built here the way the cars are: a cab you can look into, lamps, plates, mirrors, real wheels.
 * The front is at +x, the serving side at +z, the ground at 0. They never move: `glueProps` merges them.
 */
const BLACK = 0x23262e;
const TIRE = 0x1b1d23;
const STEEL = 0xb9c0c8;
const GREY = 0x767d88;
const CREAM = 0xeee6cf;
const WHITE = 0xf2efe6;
const GLASS = 'glass';
const LAMP = 0xfff0c0;
const RED = 0xc81e1e;
const AMBER = 0xf0a020;
const SEAT = 0x8a5a34;
export const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export class Truck {
  private readonly k = new Kit();
  private readonly signs: THREE.Mesh[] = [];
  /** From one corner to the other: x, then y, then z. */
  span(c: number, x: [number, number], y: [number, number], z: [number, number]): void {
    const size = [x, y, z].map(([a, b]) => b - a) as [number, number, number];
    this.k.box(`${c}`, ...size, (x[0] + x[1]) / 2, (y[0] + y[1]) / 2, (z[0] + z[1]) / 2);
  }
  box(c: number, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    this.k.box(`${c}`, w, h, d, x, y, z, rx, ry, rz);
  }
  /** The same on both sides. */
  pair(c: number, w: number, h: number, d: number, x: number, y: number, z: number) {
    for (const s of [-1, 1]) this.box(c, w, h, d, x, y, s * z);
  }
  /** A cylinder standing up; `rx` a quarter turn lays it across, `rz` along the truck. */
  rod(c: number, r: number, h: number, x: number, y: number, z: number, rx = 0, rz = 0, seg = 10) {
    this.k.cyl(`${c}`, r, h, seg, x, y, z, rx, 0, rz);
  }
  bar(c: number, a: THREE.Vector3, b: THREE.Vector3, w: number, d = w) {
    this.k.strut(`${c}`, a, b, w, d);
  }
  shape(c: number, g: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    this.k.put(`${c}`, g, this.k.xf(x, y, z, rx, ry, rz));
  }
  pane(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, out: THREE.Vector3) {
    this.k.quad(GLASS, a, b, c, d, out);
  }
  wheel(x: number, z: number, r: number, w = 0.26) {
    const q = Math.PI / 2;
    this.rod(TIRE, r, w, x, r, z, q, 0, 18);
    this.rod(STEEL, r * 0.62, w + 0.02, x, r, z, q, 0, 18);
    this.rod(BLACK, r * 0.52, w + 0.035, x, r, z, q, 0, 18);
    for (let i = 0; i < 3; i++) this.box(STEEL, r * 1.1, 0.06, w + 0.05, x, r, z, 0, 0, (i * Math.PI) / 3);
    this.rod(STEEL, r * 0.17, w + 0.08, x, r, z, q, 0, 10);
  }
  /** A pair of wheels, each under a dark arch in the side of the body (`half` its half width). */
  axle(x: number, half: number, r: number, w = 0.26) {
    for (const s of [-1, 1]) {
      const arch = new THREE.CylinderGeometry(r + 0.1, r + 0.1, 0.06, 14, 1, false, Math.PI / 2, Math.PI);
      this.shape(BLACK, arch, x, r, s * (half - 0.015), Math.PI / 2);
      this.wheel(x, s * (half - w / 2 + 0.05), r, w);
    }
  }
  /** Lamps, bumper and plate on the front (`way` 1) or the back (-1) at `x`. */
  face(x: number, way: 1 | -1, half: number, y: number) {
    const f = way > 0;
    this.box(BLACK, 0.16, 0.24, half * 2 + 0.06, x + way * 0.05, y - 0.32, 0);
    this.box(CREAM, 0.02, 0.15, 0.42, x + way * 0.14, y - 0.32, 0);
    for (const s of [-1, 1]) {
      this.box(BLACK, 0.05, 0.3, 0.34, x + way * 0.01, y, s * (half - 0.27));
      this.box(f ? LAMP : RED, 0.05, 0.2, 0.22, x + way * 0.03, y, s * (half - 0.25));
      this.box(AMBER, 0.05, 0.1, 0.07, x + way * 0.03, y, s * (half - 0.06));
    }
  }
  /** A cab with seats, a wheel and glass all round, from its back wall `x0` to the foot of its windscreen `x1`. */
  cab(c: number, x0: number, x1: number, y0: number, belt: number, top: number, half: number, rake = 0.3) {
    this.span(c, [x0, x1], [y0, belt], [-half, half]);
    const xt = x1 - rake;
    this.span(c, [x0, xt + 0.06], [top - 0.1, top], [-half, half]);
    this.span(c, [x0, x0 + 0.08], [belt, top - 0.1], [-half, half]);
    const [lo, hi, z] = [belt - 0.02, top - 0.06, half - 0.05];
    for (const s of [-1, 1]) {
      this.bar(c, v(x1 - 0.05, lo, s * z), v(xt, hi, s * z), 0.1);
      this.pane(
        v(x0 + 0.08, lo, s * z),
        v(x1 - 0.05, lo, s * z),
        v(xt, hi, s * z),
        v(x0 + 0.08, hi, s * z),
        v(0, 0, s),
      );
      // The door: its gaps, handle and mirror.
      for (const x of [x0 + 0.14, x1 - 0.14])
        this.box(BLACK, 0.025, belt - y0 - 0.2, 0.01, x, (belt + y0) / 2, s * (half + 0.002));
      this.box(STEEL, 0.18, 0.05, 0.04, x0 + 0.32, belt - 0.14, s * (half + 0.015));
      this.bar(BLACK, v(x1 - 0.15, belt + 0.12, s * half), v(x1 - 0.1, belt + 0.3, s * (half + 0.16)), 0.03);
      this.box(BLACK, 0.07, 0.34, 0.18, x1 - 0.1, belt + 0.36, s * (half + 0.18));
      this.box(SEAT, 0.14, 0.62, 0.5, x0 + 0.28, belt + 0.24, s * half * 0.48, 0, 0, 0.12);
      this.box(BLACK, 0.12, 0.2, 0.28, x0 + 0.23, belt + 0.64, s * half * 0.48, 0, 0, 0.12);
      this.box(BLACK, 0.02, 0.03, 0.5, x1 - 0.01, belt + 0.05, s * half * 0.4, 0, 0, 0);
    }
    this.pane(
      v(x1 - 0.03, lo, -z),
      v(x1 - 0.03, lo, z),
      v(xt + 0.03, hi, z),
      v(xt + 0.03, hi, -z),
      v(1, 0.3, 0),
    );
    this.box(BLACK, 0.34, 0.12, half * 2 - 0.16, x1 - 0.24, belt + 0.05, 0);
    this.shape(
      BLACK,
      new THREE.TorusGeometry(0.19, 0.025, 6, 14),
      x1 - 0.5,
      belt + 0.18,
      -half * 0.48,
      0,
      Math.PI / 2,
      0,
    );
  }
  /** Words on the side (`side` 1 or -1), or on the back (0). */
  sign(text: string, ink: number, w: number, h: number, x: number, y: number, z: number, side: 1 | -1 | 0) {
    if (typeof document === 'undefined') return;
    const map = paintTexture(text, ink, w / h);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshLambertMaterial({ map, transparent: true, depthWrite: false }),
    );
    m.position.set(x, y, z);
    m.rotation.y = side === 0 ? -Math.PI / 2 : side < 0 ? Math.PI : 0;
    this.signs.push(m);
  }
  build(name: string): THREE.Group {
    const g = new THREE.Group();
    g.name = name;
    for (const [key, geo] of Object.entries(this.k.build())) {
      const m = new THREE.Mesh(geo, key === GLASS ? glass() : toon(Number(key)));
      m.castShadow = m.receiveShadow = key !== GLASS;
      g.add(m);
    }
    g.add(...this.signs);
    return g;
  }
}
let pane: THREE.Material | undefined;
const glass = () =>
  (pane ??= toonUnique({ color: 0x9cc4d4, transparent: true, opacity: 0.35, depthWrite: false }));

/** A hollow back with a counter to serve from on its +z side. `x`: where it begins and ends; `hatch`: the opening. */
function kitchen(
  t: Truck,
  c: number,
  x: [number, number],
  y: [number, number],
  half: number,
  hatch: [number, number],
) {
  const [x0, x1] = x;
  const [y0, y1] = y;
  const [sill, head] = [1.45, 2.4];
  const T = 0.08;
  t.span(c, x, [y0, y0 + 0.45], [-half, half]);
  t.span(c, x, [y1 - T, y1], [-half, half]);
  t.span(c, x, [y0, y1], [-half, -half + T]);
  for (const [a, b] of [
    [x0, x0 + T],
    [x1 - T, x1],
  ] as const)
    t.span(c, [a, b], [y0, y1], [-half, half]);
  const z: [number, number] = [half - T, half];
  t.span(c, x, [y0, sill], z);
  t.span(c, x, [head, y1], z);
  t.span(c, [x0, hatch[0]], [sill, head], z);
  t.span(c, [hatch[1], x1], [sill, head], z);
  const [mid, wide] = [(hatch[0] + hatch[1]) / 2, hatch[1] - hatch[0]];
  // The frame, the counter out over the pavement and what stands inside.
  for (const e of hatch) t.box(WHITE, 0.07, head - sill, 0.05, e, (sill + head) / 2, half + 0.01);
  t.box(STEEL, wide + 0.2, 0.06, 0.36, mid, sill, half + 0.12);
  t.span(0x3a4048, [x0 + T, x1 - T], [y0 + 0.4, y1 - T], [-half + T, -half + T + 0.03]);
  t.box(STEEL, wide, 0.9, 0.5, mid, 1.2, -half + 0.4);
  t.box(BLACK, wide * 0.4, 0.3, 0.4, mid - wide * 0.22, 1.8, -half + 0.4);
  t.box(SEAT, wide * 0.9, 0.05, 0.26, mid, 2.2, -half + 0.24);
  for (let i = 0; i < 6; i++)
    t.rod([RED, CREAM, AMBER][i % 3]!, 0.06, 0.2, mid - wide * 0.36 + i * wide * 0.14, 2.33, -half + 0.26);
  return { mid, wide, sill, head };
}
/** A striped awning over the hatch, on two stays. */
function awning(t: Truck, a: number, b: number, mid: number, wide: number, y: number, z: number, out = 0.7) {
  const n = 8;
  const w = (wide + 0.3) / n;
  for (let i = 0; i < n; i++) {
    const x = mid - (wide + 0.3) / 2 + (i + 0.5) * w;
    t.box(i % 2 ? b : a, w, 0.05, out, x, y - 0.12, z + out / 2 - 0.02, 0.36);
    t.box(i % 2 ? b : a, w, 0.14, 0.03, x, y - 0.31, z + out - 0.06);
  }
  for (const s of [-1, 1])
    t.bar(
      STEEL,
      v(mid + (s * wide) / 2, y - 0.75, z),
      v(mid + (s * wide) / 2, y - 0.25, z + out - 0.12),
      0.025,
    );
}
/** Two doors in the back wall at `x`. */
function backDoors(t: Truck, c: number, x: number, y: [number, number], half: number) {
  const h = y[1] - y[0];
  t.box(BLACK, 0.02, h, half * 1.5, x - 0.005, y[0] + h / 2, 0);
  for (const s of [-1, 1]) {
    t.box(c, 0.03, h - 0.05, half * 0.72, x - 0.015, y[0] + h / 2, s * half * 0.37);
    t.box(BLACK, 0.02, 0.4, half * 0.42, x - 0.035, y[1] - 0.4, s * half * 0.37);
    t.box(STEEL, 0.05, 0.24, 0.04, x - 0.045, y[0] + h * 0.45, s * 0.08);
  }
}

function foodTruck(): THREE.Group {
  const t = new Truck();
  const c = 0xe2701c;
  const h = 1.08;
  const { mid, wide, head } = kitchen(t, c, [-2.55, 1.25], [0.5, 2.85], h, [-1.75, 0.35]);
  t.cab(c, 1.25, 2.55, 0.5, 1.45, 2.55, h);
  t.face(2.55, 1, h, 0.95);
  t.box(BLACK, 0.04, 0.24, 1.0, 2.56, 0.95, 0);
  for (const y of [0.88, 0.95, 1.02]) t.box(STEEL, 0.06, 0.02, 0.96, 2.56, y, 0);
  t.face(-2.55, -1, h, 1.0);
  backDoors(t, c, -2.55, [0.75, 2.5], h);
  t.pair(CREAM, 3.8, 0.16, 0.02, -0.65, 0.78, h);
  awning(t, RED, CREAM, mid, wide, head + 0.18, h);
  // The menu, a vent and a hatch on the roof, the gas bottle behind.
  t.box(BLACK, 0.5, 0.8, 0.03, 0.85, 1.75, h + 0.01);
  for (let i = 0; i < 5; i++)
    t.box(i % 2 ? AMBER : WHITE, 0.34, 0.04, 0.02, 0.83, 2.03 - i * 0.13, h + 0.025);
  t.rod(STEEL, 0.17, 0.3, -1.6, 2.98, -0.3);
  t.rod(STEEL, 0.25, 0.06, -1.6, 3.15, -0.3);
  t.box(GREY, 0.9, 0.18, 0.8, 0.1, 2.93, 0);
  t.axle(1.75, h, 0.44);
  t.axle(-1.6, h, 0.44);
  t.box(0xb8231c, 2.9, 0.5, 0.08, mid, 3.1, h - 0.1);
  t.sign('PROBABLE QUESO', CREAM, 2.8, 0.46, mid, 3.1, h - 0.055, 1);
  t.sign('PROBABLE QUESO', CREAM, 3.2, 0.7, -0.65, 1.9, -h - 0.012, -1);
  return t.build('prop:food_truck');
}

function iceCreamTruck(): THREE.Group {
  const t = new Truck();
  const h = 1.04;
  const PINK = 0xf27aa8;
  const { mid, wide, head } = kitchen(t, WHITE, [-2.45, 1.15], [0.5, 2.7], h, [-1.5, 0.3]);
  t.cab(WHITE, 1.15, 2.5, 0.5, 1.4, 2.45, h);
  t.face(2.5, 1, h, 0.92);
  t.box(BLACK, 0.04, 0.22, 0.9, 2.51, 0.92, 0);
  t.face(-2.45, -1, h, 1.0);
  backDoors(t, WHITE, -2.45, [0.75, 2.4], h);
  t.pair(PINK, 4.95, 0.3, 0.02, 0.025, 1.0, h);
  t.pair(0x6fc7d8, 4.95, 0.08, 0.025, 0.025, 1.2, h);
  awning(t, PINK, WHITE, mid, wide, head + 0.16, h, 0.55);
  // Pictures of what there is, and the biggest cone in town on the roof.
  for (const [i, c] of [0xf27aa8, 0x7a4a2a, 0x8ad0a0].entries()) {
    t.box(WHITE, 0.22, 0.4, 0.02, 0.5 + i * 0.24 - 0.02, 1.8, h + 0.008);
    t.box(0xd9a35a, 0.06, 0.16, 0.02, 0.48 + i * 0.24, 1.72, h + 0.022);
    t.box(c, 0.13, 0.13, 0.02, 0.48 + i * 0.24, 1.88, h + 0.024, 0, 0, 0.78);
  }
  t.box(PINK, 0.7, 0.08, 0.7, -0.6, 2.73, 0);
  t.shape(0xd9a35a, new THREE.CylinderGeometry(0.36, 0.1, 0.5, 10), -0.6, 3.0, 0);
  t.shape(0xc08a44, new THREE.CylinderGeometry(0.4, 0.38, 0.09, 10), -0.6, 3.25, 0);
  t.shape(PINK, new THREE.IcosahedronGeometry(0.4, 1), -0.6, 3.45, 0);
  t.shape(RED, new THREE.IcosahedronGeometry(0.1, 1), -0.56, 3.88, 0);
  for (const s of [-1, 1])
    t.shape(
      STEEL,
      new THREE.CylinderGeometry(0.16, 0.05, 0.26, 10, 1),
      1.0,
      2.86,
      s * 0.5,
      0,
      0,
      -Math.PI / 2,
    );
  t.axle(1.65, h, 0.42);
  t.axle(-1.55, h, 0.42);
  t.sign('COLD CASE ICE CREAM', 0xd8407a, 3.0, 0.62, -0.65, 1.85, -h - 0.012, -1);
  return t.build('prop:ice_cream_truck');
}

function garbageTruck(): THREE.Group {
  const t = new Truck();
  const c = 0x2f8f4a;
  const h = 1.12;
  t.cab(WHITE, 1.6, 3.12, 0.6, 1.5, 2.45, h, 0.16);
  t.face(3.12, 1, h, 1.02);
  t.box(BLACK, 0.05, 0.36, 1.0, 3.13, 1.06, 0);
  for (const y of [0.95, 1.06, 1.17]) t.box(STEEL, 0.07, 0.03, 0.96, 3.13, y, 0);
  for (const z of [-0.5, 0, 0.5]) t.box(AMBER, 0.12, 0.08, 0.14, 2.8, 2.49, z);
  // Chassis, stack, the box with its ribs, and the sloping hopper behind.
  t.span(BLACK, [-3.0, 1.7], [0.55, 0.85], [-0.5, 0.5]);
  t.rod(STEEL, 0.07, 2.2, 1.45, 1.75, -0.9);
  t.span(GREY, [0.4, 1.3], [0.5, 0.85], [0.6, 1.05]);
  t.span(c, [-2.2, 1.3], [0.85, 3.0], [-h, h]);
  t.span(0x277a3f, [-2.25, 1.35], [2.95, 3.08], [-h - 0.03, h + 0.03]);
  t.span(0x277a3f, [-2.25, 1.35], [0.85, 1.0], [-h - 0.03, h + 0.03]);
  for (let i = 0; i < 5; i++) t.pair(0x277a3f, 0.12, 2.0, 0.08, -2.1 + i * 0.82, 1.95, h);
  for (const s of [-1, 1]) {
    const cheek = new THREE.Shape([
      new THREE.Vector2(-2.2, 0.75),
      new THREE.Vector2(-3.2, 0.75),
      new THREE.Vector2(-3.25, 1.4),
      new THREE.Vector2(-2.6, 3.0),
      new THREE.Vector2(-2.2, 3.0),
    ]);
    t.shape(
      c,
      new THREE.ExtrudeGeometry(cheek, { depth: 0.12, bevelEnabled: false }),
      0,
      0,
      s > 0 ? h - 0.12 : -h,
    );
    t.bar(STEEL, v(-2.35, 2.7, s * (h + 0.05)), v(-3.0, 1.5, s * (h + 0.05)), 0.09);
    t.box(AMBER, 0.1, 0.1, 0.1, -2.68, 2.9, s * 0.8);
    t.box(STEEL, 0.05, 0.7, 0.05, -3.24, 1.75, s * 0.98, 0, 0, 0.38);
  }
  t.box(c, 0.1, 1.62, h * 2 - 0.2, -2.93, 2.2, 0, 0, 0, -0.386);
  t.box(BLACK, 0.7, 0.4, h * 2 - 0.24, -2.75, 1.25, 0);
  t.span(GREY, [-3.25, -2.2], [0.72, 0.95], [-h + 0.1, h - 0.1]);
  // What did not quite make it in, and the striped tail with its step.
  for (const [i, z] of [-0.6, -0.1, 0.45].entries())
    t.shape(
      [BLACK, 0x3a4048, 0xe8e4d8][i]!,
      new THREE.IcosahedronGeometry(0.24, 0),
      -2.95,
      1.12,
      z,
      i,
      i * 2,
    );
  for (let i = 0; i < 8; i++) t.box(i % 2 ? WHITE : RED, 0.04, 0.2, 0.26, -3.27, 0.82, -0.91 + i * 0.26);
  t.box(BLACK, 0.3, 0.06, 2.0, -3.15, 0.5, 0);
  for (const s of [-1, 1]) t.box(RED, 0.05, 0.14, 0.16, -3.28, 1.05, s * 1.0);
  t.axle(2.4, h, 0.5, 0.32);
  for (const x of [-0.55, -1.7]) t.axle(x, h, 0.5, 0.34);
  for (const s of [1, -1] as const)
    t.sign('TOWN SANITATION\nWE SAW YOUR TRASH', WHITE, 3.1, 1.15, -0.45, 2.05, s * (h + 0.055), s);
  return t.build('prop:garbage_truck');
}

function towTruck(): THREE.Group {
  const t = new Truck();
  const c = 0xf0b81c;
  const h = 0.94;
  t.cab(c, 0.75, 2.05, 0.5, 1.3, 2.05, h, 0.42);
  t.span(c, [2.0, 2.62], [0.5, 1.22], [-h, h]);
  t.box(0xd49e12, 0.5, 0.05, 1.1, 2.3, 1.24, 0);
  t.face(2.62, 1, h, 0.92);
  t.box(BLACK, 0.04, 0.26, 0.86, 2.63, 0.92, 0);
  for (let i = 0; i < 6; i++) t.box(STEEL, 0.06, 0.24, 0.04, 2.63, 0.92, -0.36 + i * 0.145);
  // Light bar, bed with side boxes and rails, the boom with its cable and hook.
  t.box(BLACK, 0.22, 0.05, 1.3, 1.15, 2.08, 0);
  for (const z of [-0.45, 0, 0.45]) t.box(AMBER, 0.2, 0.12, 0.38, 1.15, 2.15, z);
  t.span(BLACK, [-2.1, 0.8], [0.55, 0.8], [-0.5, 0.5]);
  t.span(GREY, [-2.2, 0.72], [0.8, 1.0], [-h, h]);
  t.pair(c, 2.86, 0.34, 0.16, -0.73, 1.12, h - 0.08);
  for (const x of [-0.05, 0.4]) t.pair(0xd49e12, 0.38, 0.22, 0.02, x, 1.12, h + 0.005);
  t.pair(STEEL, 0.1, 0.03, 0.03, 0.18, 1.12, h + 0.02);
  t.box(BLACK, 0.08, 1.0, 1.5, 0.66, 1.5, 0);
  for (const s of [-1, 1]) {
    t.bar(c, v(0.2, 1.05, s * 0.34), v(-1.95, 2.3, s * 0.09), 0.13);
    t.bar(STEEL, v(-0.9, 1.0, s * 0.3), v(-0.95, 1.75, s * 0.22), 0.08);
    t.rod(BLACK, 0.13, 0.12, -1.98, 2.32, s * 0.02, Math.PI / 2);
  }
  t.rod(STEEL, 0.16, 0.5, 0.1, 1.2, 0, Math.PI / 2);
  t.bar(BLACK, v(0.1, 1.35, 0), v(-1.95, 2.44, 0), 0.03);
  t.bar(BLACK, v(-2.1, 2.3, 0), v(-2.1, 1.35, 0), 0.03);
  t.shape(RED, new THREE.TorusGeometry(0.1, 0.03, 6, 12, 4.6), -2.1, 1.25, 0, 0, 0, 2.4);
  t.face(-2.18, -1, h, 0.9);
  t.axle(2.0, h, 0.42);
  t.axle(-1.2, h, 0.42);
  for (const s of [1, -1] as const)
    t.sign('WE SAW YOU PARK', BLACK, 1.0, 0.24, 1.4, 0.98, s * (h + 0.012), s);
  return t.build('prop:tow_truck');
}

function schoolBus(): THREE.Group {
  const t = new Truck();
  const c = 0xf0b010;
  const h = 1.17;
  const [x0, x1, belt, head] = [-4.45, 4.1, 1.85, 2.65];
  t.span(c, [x0, x1], [0.6, belt], [-h, h]);
  t.span(c, [x0, x1], [head, 2.95], [-h, h]);
  t.span(WHITE, [x0 + 0.15, x1 - 0.15], [2.93, 3.05], [-h + 0.2, h - 0.2]);
  // A post between every two windows, a seat behind every window.
  const n = 9;
  const step = (x1 - x0 - 0.1) / n;
  for (let i = 0; i <= n; i++)
    t.pair(c, 0.14, head - belt + 0.02, 0.08, x0 + 0.05 + i * step, (belt + head) / 2, h - 0.04);
  for (let i = 0; i < n; i++) {
    const x = x0 + 0.05 + (i + 0.5) * step;
    if (i < n - 1) for (const s of [-1, 1]) t.box(0x2d6a58, 0.12, 0.55, 0.8, x, belt + 0.1, s * 0.62);
    t.pair(BLACK, step - 0.14, 0.03, 0.03, x, belt + 0.42, h - 0.03);
  }
  for (const s of [-1, 1])
    t.pane(
      v(x0, belt, s * (h - 0.05)),
      v(x1, belt, s * (h - 0.05)),
      v(x1, head, s * (h - 0.05)),
      v(x0, head, s * (h - 0.05)),
      v(0, 0, s),
    );
  for (const x of [x0 + 0.04, x1 - 0.04])
    t.pane(v(x, belt, -h), v(x, belt, h), v(x, head, h), v(x, head, -h), v(x, 0, 0));
  t.box(c, 0.1, head - belt, 0.12, x0 + 0.05, (belt + head) / 2, 0);
  t.pair(BLACK, x1 - x0, 0.07, 0.02, (x0 + x1) / 2, 1.68, h);
  t.pair(BLACK, x1 - x0, 0.07, 0.02, (x0 + x1) / 2, 1.2, h);
  t.pair(BLACK, x1 - x0, 0.07, 0.02, (x0 + x1) / 2, 0.78, h);
  // The hood, its lamps and mirrors on stalks.
  t.span(c, [x1, 5.5], [0.6, 1.62], [-0.98, 0.98]);
  t.span(BLACK, [x1, 5.4], [1.62, 1.66], [-0.8, 0.8]);
  t.face(5.5, 1, 1.02, 1.05);
  t.box(BLACK, 0.04, 0.6, 0.9, 5.51, 1.2, 0);
  for (let i = 0; i < 5; i++) t.box(STEEL, 0.06, 0.04, 0.86, 5.51, 0.98 + i * 0.11, 0);
  t.box(BLACK, 0.3, 0.14, 1.9, x1 - 0.25, belt + 0.04, 0);
  t.shape(BLACK, new THREE.TorusGeometry(0.22, 0.03, 6, 14), x1 - 0.5, belt + 0.2, -0.6, 0, Math.PI / 2, 0);
  for (const s of [-1, 1]) {
    t.bar(BLACK, v(5.2, 1.6, s * 0.8), v(5.35, 2.0, s * 1.05), 0.03);
    t.box(BLACK, 0.06, 0.3, 0.2, 5.35, 2.1, s * 1.05);
    // Warning lamps, front and back.
    for (const x of [x0, x1]) {
      t.box(BLACK, 0.06, 0.24, 0.62, x, 2.8, s * 0.78);
      t.box(RED, 0.1, 0.16, 0.18, x, 2.8, s * 0.93);
      t.box(AMBER, 0.1, 0.16, 0.18, x, 2.8, s * 0.64);
    }
  }
  t.face(x0, -1, h, 1.0);
  t.box(BLACK, 0.02, 1.15, 0.86, x0 - 0.005, 1.25, 0);
  t.box(c, 0.03, 1.1, 0.8, x0 - 0.015, 1.25, 0);
  // The folding door on the pavement side, and the stop sign on the other.
  t.box(BLACK, 0.72, 1.95, 0.02, 3.52, 1.6, h + 0.004);
  for (const s of [-1, 1]) t.box(0x9cc4d4, 0.28, 1.7, 0.02, 3.52 + s * 0.17, 1.6, h + 0.012);
  t.shape(
    RED,
    new THREE.CylinderGeometry(0.24, 0.24, 0.04, 8),
    3.3,
    1.45,
    -h - 0.04,
    Math.PI / 2,
    0,
    Math.PI / 8,
  );
  t.box(WHITE, 0.3, 0.07, 0.02, 3.3, 1.45, -h - 0.065);
  t.axle(4.65, 1.02, 0.48, 0.3);
  t.axle(-2.6, h, 0.48, 0.32);
  for (const s of [1, -1] as const)
    t.sign('CEDAR SCHOOL · NOBODY LEFT BEHIND (THIS TIME)', BLACK, 5.6, 0.34, -0.9, 1.44, s * (h + 0.012), s);
  return t.build('prop:school_bus');
}

function golfCart(): THREE.Group {
  const t = new Truck();
  const c = 0x2f8f4a;
  t.span(BLACK, [-0.95, 0.95], [0.28, 0.36], [-0.5, 0.5]);
  // The nose, sloping back to the dash; the box under the bench; the bag rack.
  const nose = new THREE.Shape([
    new THREE.Vector2(1.08, 0.3),
    new THREE.Vector2(1.08, 0.55),
    new THREE.Vector2(0.72, 0.98),
    new THREE.Vector2(0.6, 0.98),
    new THREE.Vector2(0.55, 0.3),
  ]);
  t.shape(c, new THREE.ExtrudeGeometry(nose, { depth: 1.12, bevelEnabled: false }), 0, 0, -0.56);
  t.span(c, [-1.05, -0.02], [0.3, 0.62], [-0.56, 0.56]);
  t.box(BLACK, 0.1, 0.12, 1.16, 1.07, 0.34, 0);
  t.box(BLACK, 0.1, 0.12, 1.16, -1.05, 0.34, 0);
  for (const s of [-1, 1]) {
    t.box(LAMP, 0.05, 0.1, 0.2, 1.0, 0.66, s * 0.4, 0, 0, 0.7);
    t.box(RED, 0.04, 0.08, 0.14, -1.06, 0.52, s * 0.44);
    t.box(CREAM, 0.46, 0.12, 0.5, -0.26, 0.7, s * 0.27);
    t.box(CREAM, 0.1, 0.42, 0.5, -0.52, 0.97, s * 0.27, 0, 0, 0.16);
    t.bar(STEEL, v(0.66, 0.95, s * 0.52), v(0.5, 1.86, s * 0.52), 0.045);
    t.bar(STEEL, v(-0.62, 0.62, s * 0.52), v(-0.7, 1.86, s * 0.52), 0.045);
    t.bar(STEEL, v(-0.05, 0.86, s * 0.54), v(-0.55, 0.86, s * 0.54), 0.04);
    for (const x of [0.76, -0.72]) t.wheel(x, s * 0.5, 0.22, 0.17);
  }
  t.pane(v(0.68, 0.98, -0.5), v(0.68, 0.98, 0.5), v(0.52, 1.84, 0.5), v(0.52, 1.84, -0.5), v(1, 0.2, 0));
  t.bar(BLACK, v(0.62, 0.8, -0.27), v(0.34, 1.0, -0.27), 0.04);
  t.shape(BLACK, new THREE.TorusGeometry(0.15, 0.02, 6, 14), 0.32, 1.02, -0.27, 0, Math.PI / 2, 0.6);
  t.span(WHITE, [-0.95, 0.75], [1.86, 1.92], [-0.6, 0.6]);
  t.span(c, [-0.97, 0.77], [1.83, 1.87], [-0.62, 0.62]);
  // A bag of clubs that is somebody's whole personality.
  t.rod(0x2a5aa8, 0.14, 0.8, -0.88, 0.98, 0.22, 0, 0.12);
  t.rod(WHITE, 0.15, 0.06, -0.93, 1.38, 0.22, 0, 0.12);
  for (const [i, z] of [0.15, 0.22, 0.29].entries()) {
    t.rod(STEEL, 0.012, 0.36, -0.95 + (i % 2) * 0.05, 1.52, z);
    t.box([BLACK, STEEL, 0x8a5a34][i]!, 0.1, 0.05, 0.05, -0.93, 1.7, z);
  }
  return t.build('prop:golf_cart');
}

function motorbike(): THREE.Group {
  const t = new Truck();
  const c = 0xc4261d;
  const q = Math.PI / 2;
  for (const x of [0.72, -0.7]) {
    t.shape(TIRE, new THREE.TorusGeometry(0.27, 0.07, 8, 20), x, 0.34, 0);
    t.shape(STEEL, new THREE.TorusGeometry(0.2, 0.018, 6, 20), x, 0.34, 0);
    for (let i = 0; i < 4; i++) t.box(STEEL, 0.4, 0.018, 0.02, x, 0.34, 0, 0, 0, (i * Math.PI) / 4);
    t.rod(STEEL, 0.05, 0.14, x, 0.34, 0, q);
    t.rod(BLACK, 0.12, 0.012, x, 0.34, 0.05, q, 0, 14);
  }
  for (const s of [-1, 1]) {
    t.bar(STEEL, v(0.72, 0.34, s * 0.1), v(0.42, 0.98, s * 0.1), 0.045);
    t.bar(BLACK, v(-0.7, 0.34, s * 0.1), v(-0.12, 0.42, s * 0.1), 0.05);
    t.bar(STEEL, v(-0.62, 0.42, s * 0.12), v(-0.46, 0.76, s * 0.12), 0.05);
    t.bar(BLACK, v(0.4, 1.0, s * 0.05), v(0.24, 1.06, s * 0.33), 0.035);
    t.box(BLACK, 0.15, 0.055, 0.055, 0.2, 1.06, s * 0.33, 0, 0, 0.1);
    t.bar(STEEL, v(0.3, 1.06, s * 0.24), v(0.3, 1.24, s * 0.3), 0.018);
    t.box(BLACK, 0.03, 0.09, 0.14, 0.3, 1.28, s * 0.32);
    t.rod(STEEL, 0.03, 0.14, -0.08, 0.33, s * 0.2, q);
  }
  // Frame, engine with its fins, exhaust, tank, seat, tail.
  t.bar(BLACK, v(0.42, 0.9, 0), v(0.24, 0.34, 0), 0.06);
  t.bar(BLACK, v(0.26, 0.3, 0), v(-0.2, 0.3, 0), 0.06);
  t.bar(BLACK, v(0.42, 0.86, 0), v(-0.62, 0.72, 0), 0.06);
  t.box(GREY, 0.36, 0.24, 0.26, 0.02, 0.42, 0);
  for (let i = 0; i < 4; i++) t.box(STEEL, 0.24, 0.025, 0.24, 0.08, 0.56 + i * 0.045, 0, 0, 0, 0.15);
  t.rod(STEEL, 0.1, 0.3, -0.06, 0.42, 0, q, 0, 12);
  t.bar(STEEL, v(0.2, 0.5, 0.15), v(0.1, 0.26, 0.17), 0.05);
  t.bar(STEEL, v(0.1, 0.26, 0.17), v(-0.86, 0.36, 0.19), 0.08);
  t.shape(c, new THREE.IcosahedronGeometry(0.24, 1).scale(1.15, 0.62, 0.72), 0.16, 0.92, 0);
  t.rod(STEEL, 0.04, 0.03, 0.2, 1.07, 0);
  t.box(BLACK, 0.4, 0.09, 0.27, -0.24, 0.86, 0, 0, 0, 0.05);
  t.box(BLACK, 0.26, 0.1, 0.22, -0.52, 0.91, 0, 0, 0, -0.12);
  for (const x of [0.72, -0.7])
    t.shape(
      c,
      new THREE.CylinderGeometry(
        0.37,
        0.37,
        0.17,
        10,
        1,
        false,
        Math.PI * (x > 0 ? 0.75 : 0.7),
        Math.PI * 0.55,
      ),
      x,
      0.35,
      0,
      q,
    );
  t.box(RED, 0.04, 0.07, 0.12, -1.0, 0.72, 0);
  t.box(CREAM, 0.02, 0.1, 0.17, -1.03, 0.6, 0);
  t.rod(BLACK, 0.1, 0.12, 0.54, 0.94, 0, 0, q, 12);
  t.rod(LAMP, 0.085, 0.13, 0.55, 0.94, 0, 0, q, 12);
  t.bar(BLACK, v(-0.14, 0.32, -0.08), v(-0.22, 0.02, -0.3), 0.03);
  return t.build('prop:motorbike');
}

/** By the name the level files call them. */
export const WORK_TRUCKS: Readonly<Record<string, () => THREE.Group>> = {
  food_truck: foodTruck,
  ice_cream_truck: iceCreamTruck,
  garbage_truck: garbageTruck,
  tow_truck: towTruck,
  school_bus: schoolBus,
  golf_cart: golfCart,
  motorbike,
};
