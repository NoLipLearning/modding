import * as THREE from 'three';
import { Batch, quadGeo } from './batch';
import type { SetParams, SetView } from './setKit';
import { addTree } from './streetKit';
import { toon } from './style';
import { done, drawSign, flat, ground, patch, tex } from './ticketPlace';

/**
 * The shopping plaza of the drone call (`content/levels/plaza.json`): a long row of shops with a blue awning, a
 * fire lane, hedge islands and a big half-full lot. One function per piece, in the level's own directions: the
 * shops face +x and the row runs along z.
 */
type Make = (p: SetParams) => THREE.Group | SetView;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const num = (v: unknown, or: number) => (typeof v === 'number' ? v : or);
const jit = (i: number, k: number) => {
  const v = Math.sin(i * 73.3 + k * 191.9) * 43758.5453;
  return v - Math.floor(v);
};
const H = Math.PI / 2;
const WHITE = 0xe4e2da;
const STUCCO = [0xd8d0c0, 0xb39a80, 0xe0dccf, 0xc7a98a] as const;
const BRICK = 0x8a7058;
const BLUE = 0x2f64a8;
const GLASS = 0x24384a;
const FRAME = 0x3a3e44;
const HEDGE = [0x2c4526, 0x35502d, 0x4d3029] as const;

/** The shops, 12 m each, from +z to -z. All made up. */
const SHOPS: readonly (readonly [name: string, ink: string, board: string])[] = [
  ['PIZZA ADJACENT', '#fff4dc', '#a8322a'],
  ['MARKDOWN MANOR', '#ffffff', '#234f94'],
  ['NAILS & NOTARY', '#f7e6ee', '#7c3a66'],
  ['MATTRESS REGRET', '#fff2c4', '#1f6a5c'],
  ['DOLLAR-ISH', '#fff6d0', '#2c7a3a'],
  ['TAX PREP & TANNING', '#fff0d8', '#9a5a1c'],
  ['VAPE CATHEDRAL', '#e8dcff', '#4a3a86'],
  ['SECOND-BEST BUY-IT', '#ffffff', '#37424f'],
];
const POSTERS = ['CLEARANCE', 'EVERYTHING\nMUST GO', '2 FOR 1.75', 'NOW\nHIRING', 'SALE\n(AGAIN)'] as const;

/** Every sign and poster of the row on one picture (pixels), so all of them are one draw. */
const [SW, SH] = [2048, 1088];
const PIECES = [
  ...SHOPS.map((s, i) => ({ s, x: 0, y: i * 136, w: 1024, h: 135 })),
  ...POSTERS.map((p, i) => ({
    s: [p, '#ffffff', '#2f64a8'] as const,
    x: 1030 + (i % 2) * 410,
    y: Math.floor(i / 2) * 340,
    w: 400,
    h: 331,
  })),
];
const SHEET = PIECES.map(({ x, y, w, h }) => ({ u: x / SW, v: y / SH, du: w / SW, dv: h / SH }));
function signSheet(): THREE.Material {
  const map = tex('plaza signs', SW, SH, 0, (c) => {
    for (const { s, x, y, w, h } of PIECES) {
      c.save();
      c.translate(x, y);
      drawSign(c, ...s, w, h);
      c.restore();
    }
  });
  return toon(0xffffff, map ? { raw: true, map } : {});
}

function stores(): THREE.Group {
  const b = new Batch();
  const faces = signSheet();
  const sign = (which: number, w: number, h: number, x: number, y: number, z: number) => {
    const { u, v, du, dv } = SHEET[which]!;
    const geo = new THREE.PlaneGeometry(w, h);
    const uv = geo.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, u + uv.getX(i) * du, 1 - v - (1 - uv.getY(i)) * dv);
    b.add(faces, geo, x, y, z, { ry: H });
  };
  SHOPS.forEach((_, i) => {
    const z = 42 - i * 12;
    const tall = i % 3 === 1;
    const top = tall ? 7.4 : 6.2;
    const wall = i % 2 ? BRICK : STUCCO[i % 4]!;
    b.box(toon(wall), 11.9, 5.4, 12, -6, 2.7, z);
    // The parapet: white, with a cap, higher over every third shop.
    b.box(toon(WHITE), 11.9, top - 5.4, 12, -6, 5.4 + (top - 5.4) / 2, z);
    b.box(toon(0xc4c0b4), 12.2, 0.16, 12.04, -5.95, top + 0.08, z);
    b.box(toon(BLUE), 0.08, 0.22, 12, 0, 5.4, z);
    if (tall) {
      // A gable on the front with the sign in it.
      b.add(
        toon(WHITE),
        new THREE.ExtrudeGeometry(
          new THREE.Shape([new THREE.Vector2(-4.4, 0), new THREE.Vector2(4.4, 0), new THREE.Vector2(0, 2.1)]),
          { depth: 0.5, bevelEnabled: false },
        ),
        -0.35,
        top,
        z,
        { ry: H },
      );
    }
    sign(i, 7.6, 1.0, 0.16, tall ? 6.35 : 4.72, z);
    // Glass fronts either side of a double door, brick below, posters in the windows.
    b.box(toon(0x6a5a4c), 0.16, 0.5, 11.2, 0.04, 0.25, z);
    for (const s of [-1, 1]) {
      b.box(toon(GLASS), 0.1, 2.2, 4.1, 0.05, 1.6, z + s * 3.4);
      for (const k of [-2.05, 0, 2.05]) b.box(toon(FRAME), 0.14, 2.3, 0.08, 0.06, 1.62, z + s * 3.4 + k);
      b.box(toon(FRAME), 0.14, 0.08, 4.2, 0.06, 2.74, z + s * 3.4);
      const poster = (i * 2 + (s > 0 ? 1 : 0)) % POSTERS.length;
      sign(SHOPS.length + poster, 1.45, 1.2, 0.13, 1.7, z + s * 3.4 + s * 1.02);
    }
    b.box(toon(GLASS), 0.1, 2.45, 2.1, 0.06, 1.24, z);
    for (const k of [-1.08, 0, 1.08]) b.box(toon(FRAME), 0.16, 2.55, 0.1, 0.07, 1.28, z + k);
    b.box(toon(0xb8bcc0), 0.06, 0.5, 0.05, 0.18, 1.15, z + 0.16);
    b.box(toon(0xb8bcc0), 0.06, 0.5, 0.05, 0.18, 1.15, z - 0.16);
    // The awning's posts.
    for (const k of [-5.6, 0.0]) b.box(toon(WHITE), 0.22, 3, 0.22, 2.05, 1.5, z + k - (k ? 0 : 0));
  });
  // One sloped metal awning over the whole row, ribbed.
  const metal = toon(BLUE);
  const [z0, z1] = [-48, 48];
  b.add(
    metal,
    quadGeo(V(0, 3.72, z1), V(0, 3.72, z0), V(2.2, 2.98, z0), V(2.2, 2.98, z1), V(0.32, 0.95, 0)),
    0,
    0,
    0,
  );
  b.add(
    toon(0xd6d8da),
    quadGeo(V(0, 3.62, z0), V(0, 3.62, z1), V(2.2, 2.9, z1), V(2.2, 2.9, z0), V(-0.3, -0.95, 0)),
    0,
    0,
    0,
  );
  b.box(toon(WHITE), 0.1, 0.22, 96, 2.2, 2.92, 0);
  const rib = toon(0x24508a);
  for (let z = z0 + 0.6; z < z1; z += 1.2)
    b.add(rib, new THREE.BoxGeometry(2.3, 0.05, 0.06), 1.1, 3.385, z, { rz: -0.324 });
  return done(b, 'plazaStores');
}

/** A painted word on the ground, reading for somebody coming from +z or, `ry` turned, another way. */
function painted(g: THREE.Group, text: string, w: number, d: number, x: number, z: number, ry: number): void {
  if (typeof document === 'undefined') return;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * d) / w);
  const k = c.getContext('2d')!;
  k.fillStyle = '#d9b43a';
  k.textAlign = 'center';
  k.textBaseline = 'middle';
  k.font = `900 ${c.height * 0.95}px "Arial Black", Impact, sans-serif`;
  k.fillText(text, 256, c.height * 0.54, 500);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d).rotateX(-H).rotateY(ry),
    flat(0xffffff, 5, { map, transparent: true, raw: true }),
  );
  m.position.set(x, 0.012, z);
  m.renderOrder = -54;
  g.add(m);
}

function lot(): THREE.Group {
  const b = new Batch();
  const paint = flat(0xd9d8d0, 4);
  const yellow = flat(0xd2a92e, 4);
  const line = (mat: THREE.Material, w: number, d: number, x: number, z: number, ry = 0) =>
    b.add(mat, new THREE.PlaneGeometry(w, d).rotateX(-H), x, 0.01, z, { ry });
  // The kerb by the shops, and the fire lane's edge.
  line(yellow, 0.2, 152, -7.9, -14);
  line(yellow, 0.12, 152, -0.4, -14);
  // Three double rows of stalls: lines across, one down the middle.
  for (const [mid, half] of [
    [-10.8, 5.3],
    [-29.8, 5.3],
    [12.2, 5.4],
    [-50, 2.7],
  ] as const) {
    for (let i = 0; i <= 12; i++) line(paint, 0.1, half * 2, 3.45 + i * 3.15, mid);
    if (half > 3) line(paint, 37.9, 0.1, 22.35, mid);
  }
  // Arrows down the lanes, one way and the other.
  const arrow = (x: number, z: number, ry: number) => {
    const s = new THREE.Shape(
      ([[-0.13, -1.3], [0.13, -1.3], [0.13, 0.3], [0.5, 0.3], [0, 1.3], [-0.5, 0.3], [-0.13, 0.3]] as const).map(([p, q]) => new THREE.Vector2(p, q)), // prettier-ignore
    );
    b.add(paint, new THREE.ShapeGeometry(s).rotateX(-H), x, 0.01, z, { ry });
  };
  for (const [x, z, ry] of [
    [-2.3, -2, 0],
    [-5.9, -12, 0],
    [-2.3, -27, Math.PI],
    [8, -18.4, H],
    [18, -22, -H],
    [30, -18.4, H],
    [7, 1.4, H],
    [26, -1.4, -H],
    [-5.9, 14, 0],
  ] as const)
    // prettier-ignore
    arrow(x, z, ry);
  // A crossing from the lot to the shops.
  for (let i = 0; i < 6; i++) line(paint, 0.55, 3.2, -7.1 + i * 1.15, -20.4);
  // Oil where cars stand, tar where it cracked.
  const oil = flat(0x222120, 2);
  const tar = flat(0x1d1c1b, 3);
  for (let i = 0; i < 26; i++)
    b.add(oil, patch(0.7 + jit(i, 1), 0.6 + jit(i, 2) * 0.9, i, 0.5, 14), 5 + ((i * 3.15) % 37), 0.008, [-8.6, -13, -27.4, -32.4, 9.8, 14.6][i % 6]! + jit(i, 3), { ry: i }); // prettier-ignore
  for (let i = 0; i < 30; i++) {
    // A crack wanders: short pieces end to end.
    let x = -6 + jit(i, 11) * 46;
    let z = -56 + jit(i, 12) * 76;
    let a = jit(i, 13) * Math.PI * 2;
    for (let k = 0; k < 7; k++) {
      const l = 0.5 + jit(i * 7 + k, 14) * 0.9;
      line(tar, 0.045, l + 0.03, x + (Math.sin(a) * l) / 2, z + (Math.cos(a) * l) / 2, a);
      x += Math.sin(a) * l;
      z += Math.cos(a) * l;
      a += (jit(i * 7 + k, 15) - 0.5) * 1.3;
    }
  }
  // Past the lot: grass, a hedge, trees, and the water tower over them.
  const grass = flat(0x6f8a48, 1);
  for (const [w, d, x, z] of [
    [60, 170, 78, -14],
    [90, 40, 20, 54],
    [90, 40, 20, -84],
  ] as const)
    // prettier-ignore
    b.add(grass, new THREE.PlaneGeometry(w, d).rotateX(-H), x, 0.006, z);
  const g = ground(done(b, 'plazaGround'));
  painted(g, 'FIRE LANE', 5.4, 1.1, -7.15, 8, H);
  painted(g, 'FIRE LANE', 5.4, 1.1, -7.15, -10, H);
  painted(g, 'FIRE LANE', 5.4, 1.1, -7.15, -34, H);
  const far = new Batch();
  for (let i = 0; i < 44; i++) {
    const side = i % 3;
    const along = jit(i, 21);
    const [x, z] = side === 0 ? [50 + jit(i, 22) * 16, -62 + along * 100] : side === 1 ? [-6 + along * 54, 36 + jit(i, 22) * 12] : [-6 + along * 54, -66 - jit(i, 22) * 12]; // prettier-ignore
    addTree(far, x, z, 1.1 + jit(i, 23) * 0.9, jit(i, 24));
  }
  for (let i = 0; i < 14; i++) {
    const h = 1 + jit(i, 25) * 0.3;
    far.box(toon(HEDGE[i % 2]!), 1.3, h, 6.6, 47, h / 2, -58 + i * 6.7);
  }
  const steel = toon(0xc9d2d8);
  const [tx, tz] = [66, -92];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    far.add(
      steel,
      new THREE.CylinderGeometry(0.35, 0.45, 26, 6),
      tx + Math.cos(a) * 5,
      13,
      tz + Math.sin(a) * 5,
    );
  }
  far.add(steel, new THREE.CylinderGeometry(1.1, 1.1, 26, 8), tx, 13, tz);
  far.add(steel, new THREE.SphereGeometry(8, 18, 12).scale(1, 0.72, 1), tx, 30, tz);
  far.add(toon(BLUE), new THREE.CylinderGeometry(8.05, 8.05, 1.1, 18), tx, 30, tz);
  // The other shops across the road, only their shapes.
  for (let i = 0; i < 5; i++) {
    const h = 4 + jit(i, 31) * 2;
    far.box(toon(STUCCO[i % 4]!), 16, h, 18, 86, h / 2, -70 + i * 26);
  }
  g.add(done(far, 'plazaFar'));
  return g;
}

function island(p: SetParams): THREE.Group {
  const b = new Batch();
  const len = num(p.len, 11);
  const seed = len * 1.7;
  // A kerb with round ends, bark chips, a clipped hedge that is mostly green and partly not, one tree.
  const oval = (w: number, l: number) => {
    const r = w / 2;
    const s = new THREE.Shape();
    s.absarc(0, l / 2 - r, r, 0, Math.PI);
    s.absarc(0, -l / 2 + r, r, Math.PI, Math.PI * 2);
    return s;
  };
  const lay = (w: number, l: number, h: number) =>
    new THREE.ExtrudeGeometry(oval(w, l), { depth: h, bevelEnabled: false, curveSegments: 8 }).rotateX(-H);
  b.add(toon(0xb8b4aa), lay(2.5, len, 0.14), 0, 0, 0);
  b.add(toon(0x584436), lay(2.16, len - 0.34, 0.17), 0, 0, 0);
  const n = Math.round((len - 3.6) / 0.8);
  for (let i = 0; i < n; i++) {
    const z = -len / 2 + 2.6 + i * 0.8 + 0.1;
    const hex = HEDGE[jit(i, seed) > 0.74 ? 2 : i % 2]!;
    const r = 0.66 + jit(i, seed + 1) * 0.12;
    b.add(toon(hex), new THREE.IcosahedronGeometry(r, 1).scale(1.12, 0.78, 0.95), (jit(i, seed + 2) - 0.5) * 0.24, 0.58, z, { ry: i }); // prettier-ignore
  }
  addTree(b, 0, -len / 2 + 1, 0.8, jit(3, seed), 0.15);
  return done(b, 'plazaIsland');
}

function lamp(): THREE.Group {
  const b = new Batch();
  const dark = toon(0x33363c);
  b.add(toon(0xb8b4aa), new THREE.CylinderGeometry(0.32, 0.36, 0.8, 12), 0, 0.4, 0);
  b.add(toon(0xd2a92e), new THREE.CylinderGeometry(0.335, 0.345, 0.2, 12), 0, 0.62, 0);
  b.add(dark, new THREE.CylinderGeometry(0.07, 0.1, 8.4, 8), 0, 5, 0);
  for (const s of [-1, 1]) {
    b.box(dark, 1.2, 0.08, 0.08, s * 0.6, 9.1, 0);
    b.box(dark, 0.7, 0.14, 0.36, s * 1.35, 9.08, 0);
    b.box(toon(0xf2efe0), 0.56, 0.03, 0.28, s * 1.35, 9, 0);
  }
  return done(b, 'plazaLamp');
}

export const PLAZA_PIECES: Record<string, Make> = {
  plazaGround: lot,
  plazaStores: stores,
  plazaIsland: island,
  plazaLamp: lamp,
};
