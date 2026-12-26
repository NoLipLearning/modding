import * as THREE from 'three';
import type { Batch, Frame } from './batch';
import { paintTexture, yardLineTexture } from './signKit';
import { toon, toonUnique } from './style';

/**
 * The trailer court and its shared grill (the grill call): the smoker with THE brisket, the notice
 * board, the line across the yard, lawn chairs, the cooler, and the dressed ends of the trailers.
 * Every piece is authored with local +x facing the yard. Nearly all of it is plain colour, so it
 * merges into the town's shared piles; only the lettering, the coals and the smoke draw on their own.
 */
export type Extras = {
  /** Meshes that can't merge (lettering, smoke). */
  add(o: THREE.Object3D): void;
  /** Runs every frame. `t` is seconds, `lit` is 0 by day and 1 at night. */
  tick(fn: (t: number, lit: number) => void): void;
};

const steel = () => toon(0x9aa0aa);

/** Lettering on an upright surface, facing local +x. */
function words(f: Frame, text: string, color: number, w: number, h: number, x: number, y: number, z: number) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshLambertMaterial({
      map: paintTexture(text, color, w / h),
      transparent: true,
      depthWrite: false,
    }),
  );
  const c = Math.cos(f.ry);
  const s = Math.sin(f.ry);
  m.position.set(f.x + x * c + z * s, f.y + y, f.z - x * s + z * c);
  m.rotation.y = f.ry + Math.PI / 2;
  return m;
}

/** The drum smoker, lid up, long side to the yard. Its collision box is in the level file. */
export function smoker(b: Batch, f: Frame, ex: Extras): void {
  const red = toon(0x7a1c14);
  const iron = toon(0x24262c);
  const wood = toon(0xa06a3a);
  // Firebox, rim, handle, legs, side shelf and chimney.
  b.box(red, 0.74, 0.36, 1.4, 0, 0.62, 0, f);
  b.box(iron, 0.8, 0.05, 1.46, 0, 0.82, 0, f);
  b.box(steel(), 0.04, 0.04, 0.6, 0.41, 0.7, 0, f);
  for (const x of [-0.28, 0.28]) for (const z of [-0.56, 0.56]) b.box(iron, 0.06, 0.46, 0.06, x, 0.23, z, f);
  b.box(wood, 0.6, 0.04, 0.3, 0, 0.83, -0.88, f);
  b.add(iron, new THREE.CylinderGeometry(0.06, 0.06, 0.8, 10), -0.05, 1.22, 0.76, { frame: f });
  b.add(iron, new THREE.ConeGeometry(0.11, 0.1, 10), -0.05, 1.68, 0.76, { frame: f });
  // The lid: closed it arches over the firebox from its hinge, then it swings up and back. It is
  // an outer and an inner shell, and its two ends.
  const lid = (g: THREE.BufferGeometry) =>
    g
      .rotateX(Math.PI / 2)
      .rotateZ(Math.PI / 2)
      .translate(0.38, 0, 0)
      .rotateZ(1.3);
  const shell = (r: number) => new THREE.CylinderGeometry(r, r, 1.36, 16, 1, true, 0, Math.PI);
  const inner = shell(0.36).toNonIndexed();
  const p = inner.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, -p.getY(i)); // mirrored, so its faces point inward
  inner.computeVertexNormals();
  b.add(red, lid(shell(0.38)), -0.38, 0.85, 0, { frame: f });
  b.add(iron, lid(inner), -0.38, 0.85, 0, { frame: f });
  for (const s of [-1, 1]) {
    const end = new THREE.CylinderGeometry(0.38, 0.38, 0.03, 16, 1, false, 0, Math.PI);
    b.add(red, lid(end.translate(0, s * 0.67, 0)), -0.38, 0.85, 0, { frame: f });
  }
  // Coals under the bars.
  const coals = toonUnique({ color: 0x401000, emissive: 0xff5a14, emissiveIntensity: 1.5, raw: true });
  b.box(coals, 0.62, 0.02, 1.28, 0, 0.845, 0, f);
  ex.tick((t, lit) => {
    coals.emissiveIntensity =
      (1.4 + Math.sin(t * 2.1) * 0.25 + Math.sin(t * 5.3) * 0.12) * (0.45 + 0.55 * lit);
  });
  for (let i = 0; i < 11; i++) b.box(steel(), 0.66, 0.018, 0.018, 0, 0.875, -0.6 + i * 0.12, f);
  // THE brisket: fourteen hours in, mostly charcoal and principle, with a flag planted in it.
  const slab = (r: number, sx: number, sy: number, sz: number) =>
    new THREE.SphereGeometry(r, 16, 10).scale(sx, sy, sz);
  b.add(toon(0x2c1a12), slab(0.3, 0.86, 0.5, 1.5), 0.04, 0.99, 0.02, { frame: f });
  b.add(toon(0x4a2c1a), slab(0.26, 0.82, 0.46, 1.42), 0.03, 1.035, 0.03, { frame: f });
  for (let i = 0; i < 4; i++)
    b.box(
      toon(0xc07a48),
      0.24,
      0.02,
      0.035,
      0.06,
      1.148 - Math.abs(i - 1.5) * 0.012,
      -0.2 + i * 0.13,
      f,
      0.35,
    );
  b.box(steel(), 0.014, 0.46, 0.014, 0.17, 1.3, 0.12, f);
  b.box(toon(0xf4f0e4), 0.02, 0.2, 0.38, 0.17, 1.43, 0.31, f);
  ex.add(words(f, 'MINE', 0xb01818, 0.34, 0.15, 0.185, 1.43, 0.31));
  // Sauce on the shelf (the tongs are in his hand, see the call's `stage`), and the charcoal ("the charcoal makes it mine") on the ground.
  b.add(toon(0xb02a18), new THREE.CylinderGeometry(0.04, 0.05, 0.17, 8), -0.12, 0.935, -0.94, { frame: f });
  b.box(toon(0xd8b878), 0.24, 0.5, 0.36, 0.05, 0.25, -0.88, f, 0.1);
  b.box(toon(0x2a2a2e), 0.25, 0.2, 0.3, 0.052, 0.27, -0.88, f, 0.1);
  smoke(f, ex);
}

const PUFFS = 9;
/** One lazy column of smoke: a single cloud of soft points, so one draw call. */
function smoke(f: Frame, ex: Extras): void {
  const g = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(PUFFS * 3), 3);
  const col = new THREE.BufferAttribute(new Float32Array(PUFFS * 4), 4);
  g.setAttribute('position', pos);
  g.setAttribute('color', col);
  // Fixed, so the moving points never fall out of a stale one.
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.6, 0), 2.6);
  const mat = new THREE.PointsMaterial({
    map: puffTexture(),
    size: 1.1,
    transparent: true,
    depthWrite: false,
    vertexColors: true,
  });
  const cloud = new THREE.Points(g, mat);
  cloud.name = 'grillSmoke';
  cloud.position.set(f.x, 1.0, f.z);
  ex.add(cloud);
  const place = (t: number, lit: number) => {
    for (let i = 0; i < PUFFS; i++) {
      const u = (i / PUFFS + t * 0.09) % 1;
      pos.setXYZ(
        i,
        Math.sin(i * 1.7 + u * 3) * 0.14 - u * 0.7,
        u * 3,
        Math.sin(i * 2.9 + u * 2) * 0.2 - u * 0.3,
      );
      const shade = 0.85 - lit * 0.25;
      col.setXYZW(i, shade, shade, shade, 0.6 * Math.min(1, u * 6) * (1 - u));
    }
    pos.needsUpdate = col.needsUpdate = true;
  };
  place(0, 1);
  ex.tick(place);
}

let puff: THREE.DataTexture | null = null;
function puffTexture(): THREE.DataTexture {
  if (puff) return puff;
  const n = 32;
  const d = new Uint8Array(n * n * 4).fill(255);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const r = Math.hypot(x - 15.5, y - 15.5) / 15.5;
      d[(y * n + x) * 4 + 3] = Math.round(255 * Math.max(0, 1 - r) ** 1.4);
    }
  puff = new THREE.DataTexture(d, n, n);
  puff.magFilter = puff.minFilter = THREE.LinearFilter;
  puff.needsUpdate = true;
  return puff;
}

/** A cream board on two wooden posts with painted lettering. */
export function noticeBoard(b: Batch, f: Frame, ex: Extras, text: string): void {
  const post = toon(0x7a5230);
  for (const z of [-0.6, 0.6]) b.box(post, 0.09, 1.85, 0.09, -0.06, 0.925, z, f);
  b.box(post, 0.06, 0.92, 1.56, 0, 1.4, 0, f);
  b.box(toon(0xf2ecd8), 0.02, 0.8, 1.44, 0.035, 1.4, 0, f);
  ex.add(words(f, text, 0xa01c1c, 1.32, 0.7, 0.055, 1.4, 0));
}

/**
 * The border: a dashed line sprayed across the yard with each side's claim (`left\nright`), read
 * from local +x.
 */
export function yardLine(f: Frame, ex: Extras, text: string): void {
  const [left = '', right = ''] = text.split('\n');
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(3.6, 1.8).rotateX(-Math.PI / 2),
    new THREE.MeshLambertMaterial({
      map: yardLineTexture(left, right),
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  m.position.set(f.x, 0.03, f.z);
  m.rotation.y = f.ry + Math.PI / 2;
  ex.add(m);
}

/** A striped folding lawn chair. */
export function lawnChair(b: Batch, f: Frame, color: number): void {
  const tube = toon(0xb0b6be);
  for (let i = 0; i < 4; i++) {
    const c = toon(i % 2 ? 0xf0ece0 : color);
    const z = -0.2 + i * 0.135;
    b.box(c, 0.5, 0.03, 0.13, 0, 0.42, z, f);
    b.add(c, new THREE.BoxGeometry(0.03, 0.55, 0.13), -0.29, 0.7, z, { frame: f, rz: 0.2 });
  }
  for (const x of [-0.22, 0.22]) for (const z of [-0.27, 0.27]) b.box(tube, 0.03, 0.44, 0.03, x, 0.22, z, f);
  for (const z of [-0.29, 0.29]) b.box(tube, 0.5, 0.03, 0.04, 0, 0.62, z, f);
}

/** The cooler and its eleven empty cans (the call's evidence line counts them). */
export const EMPTY_CANS = 11;
export function cooler(b: Batch, f: Frame, color: number): void {
  b.box(toon(color), 0.44, 0.38, 0.72, 0, 0.19, 0, f);
  b.box(toon(0xf4f4f0), 0.48, 0.09, 0.76, 0, 0.42, 0, f);
  const cans = [0xd8b040, 0xc83838, 0xb8bec8].map((c) => toon(c));
  for (let i = 0; i < EMPTY_CANS; i++) {
    const up = i % 3 === 0;
    const a = i * 2.4;
    const r = 0.55 + (i % 4) * 0.2;
    const x = 0.25 + Math.abs(Math.cos(a)) * r;
    b.add(
      cans[i % 3]!,
      new THREE.CylinderGeometry(0.045, 0.045, 0.15, 8),
      x,
      up ? 0.075 : 0.045,
      Math.sin(a) * r,
      {
        frame: f,
        rx: up ? 0 : Math.PI / 2,
        ry: i,
      },
    );
  }
}

/** Which bars of a house number are lit, seven-segment style: top, two uppers, middle, two lowers, bottom. */
const DIGIT: Record<string, string> = {
  '0': '1110111',
  '1': '0010010',
  '2': '1011101',
  '3': '1011011',
  '4': '0111010',
  '5': '1101011',
  '6': '1101111',
  '7': '1010010',
  '8': '1111111',
  '9': '1111011',
};

/**
 * The trailer itself: a long box on blocks with ribbed walls, a roof lip, framed windows with half-drawn
 * curtains, a framed door under a small tin awning, and steps. With a colour it is somebody's home (a skirt
 * hides the blocks, a stripe runs round it); without one it is a site office.
 */
export function trailerBody(
  b: Batch,
  f: Frame,
  color: number | undefined,
  blocks: THREE.Material,
  lit: THREE.Material,
): void {
  const wall = color ?? 0xe8e6de;
  const rib = toon(new THREE.Color(wall).multiplyScalar(0.84).getHex());
  const trim = toon(0xf0ece0);
  const grey = toon(0x6a6a70);
  const home = color !== undefined;
  b.box(toon(wall), 2.6, 2.5, 8, 0, 1.65, 0, f);
  for (const z of [-3, 3]) b.box(blocks, 0.5, 0.4, 0.5, 0, 0.2, z, f);
  // Seams between the wall panels, corner posts, and the lip of the roof with its vent.
  for (const s of [-1, 1]) {
    for (let i = -7; i <= 7; i++) b.box(rib, 0.02, 2.44, 0.035, s * 1.305, 1.65, i * 0.5, f);
    for (const z of [-3.99, 3.99]) b.box(trim, 0.1, 2.5, 0.1, s * 1.29, 1.65, z, f);
    b.box(grey, 0.1, 0.12, 8.2, s * 1.35, 2.9, 0, f);
  }
  b.box(grey, 2.8, 0.06, 8.2, 0, 2.95, 0, f);
  b.box(toon(0xb8bcc2), 0.7, 0.3, 0.9, -0.3, 3.12, 1.4, f);
  b.box(grey, 0.3, 0.22, 0.3, 0.4, 3.08, -2.4, f);
  // Windows on both long sides.
  const curtain = toon(home ? 0xe9dcc0 : 0xc9ced6);
  for (const [s, zs] of [
    [1, [-2, 2.2]],
    [-1, [-2.6, 0, 2.6]],
  ] as const)
    // prettier-ignore
    for (const z of zs) {
      b.box(trim, 0.07, 1.08, 1.58, s * 1.31, 1.9, z, f);
      b.box(lit, 0.06, 0.9, 1.4, s * 1.33, 1.9, z, f);
      for (const e of [-1, 1]) b.box(curtain, 0.03, 0.9, 0.3, s * 1.355, 1.9, z + e * 0.54, f);
      b.box(trim, 0.04, 0.9, 0.05, s * 1.36, 1.9, z, f);
      b.box(trim, 0.16, 0.06, 1.7, s * 1.38, 1.36, z, f);
    }
  // The door: its frame, a small window, a handle and the awning over it.
  b.box(trim, 0.06, 2.02, 1.08, 1.31, 1.42, 0.2, f);
  b.box(toon(home ? 0x7a4632 : 0x4a6a88), 0.06, 1.9, 0.9, 1.33, 1.4, 0.2, f);
  b.box(lit, 0.03, 0.45, 0.4, 1.36, 1.95, 0.2, f);
  b.box(toon(0xd2a64a), 0.07, 0.07, 0.07, 1.39, 1.35, 0.52, f);
  b.add(toon(home ? 0x8a4a3a : 0x9aa0aa), new THREE.BoxGeometry(0.75, 0.05, 1.4), 1.66, 2.55, 0.2, { frame: f, rz: -0.28 }); // prettier-ignore
  b.box(toon(0x8a6a48), 0.9, 0.2, 1.1, 1.75, 0.3, 0.2, f);
  b.box(toon(0x755838), 0.45, 0.2, 1.1, 2.0, 0.1, 0.2, f);
  b.box(toon(home ? 0x4a4640 : 0x8d9299), 2.5, 0.42, 7.9, 0, 0.21, 0, f);
  if (!home) return;
  b.box(toon(0x8a4a3a), 2.66, 0.18, 8.06, 0, 1.12, 0, f);
}

/**
 * The end of a mobile home that faces the yard, in the trailer's own frame (the end is at local
 * z = 4): a lit window with curtains, a flower box, a meter, a lot number, roof lip and skirting.
 */
export function trailerEnd(b: Batch, f: Frame, lit: THREE.Material, lot: string): void {
  const n = Number(lot) || 0;
  const curtain = toon([0x4878a8, 0xc04848, 0x5a8a4a, 0xc89030][n % 4]!);
  const planter = toon([0x5a6a3a, 0x7a4a2a][n % 2]!);
  const white = toon(0xf0ece0);
  const z = 4;
  b.box(white, 1.3, 1.0, 0.05, 0, 1.95, z + 0.02, f);
  b.box(lit, 1.14, 0.84, 0.03, 0, 1.95, z + 0.045, f);
  for (const s of [-1, 1]) {
    // Curtains drawn back: wide at the top, tied in at the side.
    const c = new THREE.Shape();
    c.moveTo(s * 0.57, 0.42);
    c.lineTo(s * 0.06, 0.42);
    c.quadraticCurveTo(s * 0.32, 0.1, s * 0.4, -0.42);
    c.lineTo(s * 0.57, -0.42);
    b.add(curtain, new THREE.ShapeGeometry(c, 6), 0, 1.95, z + 0.066, { frame: f });
  }
  b.box(white, 0.04, 0.84, 0.03, 0, 1.95, z + 0.075, f);
  b.box(planter, 1.1, 0.22, 0.26, 0, 1.33, z + 0.15, f);
  for (let i = 0; i < 6; i++) {
    const x = -0.44 + i * 0.176;
    b.add(toon(0x3f8a3c), new THREE.SphereGeometry(0.1, 7, 5), x, 1.47, z + 0.16, { frame: f });
    const petal = toon([0xe84a5a, 0xf2c030, 0xe070c0][(i + n) % 3]!);
    b.add(petal, new THREE.SphereGeometry(0.06, 6, 5), x, 1.56, z + 0.2, { frame: f });
  }
  // The power meter, panel seams, the roof lip and the skirting slats.
  b.box(toon(0xb8bcc2), 0.28, 0.38, 0.12, 1.0, 1.55, z + 0.05, f);
  for (const x of [-0.9, 0.86]) b.box(toon(0xa8a59a), 0.025, 1.5, 0.02, x, 2.05, z + 0.005, f);
  b.box(toon(0x6a6a70), 2.8, 0.08, 0.34, 0, 2.93, z + 0.06, f);
  for (let i = 0; i < 11; i++) b.box(toon(0xd8d2c0), 0.06, 0.36, 0.03, -1.2 + i * 0.24, 0.2, z + 0.0, f);
  // The lot number, screwed on in brass bars.
  const bars = DIGIT[lot] ?? '';
  const at = [
    [0, 0.13, true],
    [-0.07, 0.065, false],
    [0.07, 0.065, false],
    [0, 0, true],
    [-0.07, -0.065, false],
    [0.07, -0.065, false],
    [0, -0.13, true],
  ] as const;
  at.forEach(([x, y, flat], i) => {
    if (bars[i] === '1')
      b.box(toon(0x2c2a28), flat ? 0.16 : 0.035, flat ? 0.035 : 0.15, 0.03, -1.08 + x, 2.5 + y, z + 0.02, f);
  });
}
