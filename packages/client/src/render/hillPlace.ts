import * as THREE from 'three';
import { buildAmbulance, buildGurney } from './ambulance';
import { Batch, quadGeo, triGeo } from './batch';
import type { SetParams, SetView } from './setKit';
import { toon } from './style';
import { groundY } from './terrain';
import { done, flat, ground, patch, shingle, signMat, V } from './ticketPlace';

/**
 * The places of "Third Time Today" (`content/levels/hillside.json`): a library lobby, a road through
 * autumn woods, the front of a clinic, and a house built into a slope, with the way in at the top and
 * a basement flat that opens on the yard below. One function per piece, stood on the ground at its
 * middle and facing +z.
 */
type Make = (p: SetParams) => THREE.Group | SetView;
const num = (v: unknown, or: number) => (typeof v === 'number' ? v : or);
const jit = (i: number, k: number) => {
  const v = Math.sin(i * 73.3 + k * 219.1) * 43758.5453;
  return v - Math.floor(v);
};
const LEAVES = [0xc98a22, 0xb5561f, 0xd9a92e, 0x8f3a1d, 0xa87a24] as const;
const BARK = [0x4f453c, 0x5f5548, 0x443a33] as const;
const ROCK = [0x77786f, 0x686a63, 0x858479] as const;
const MOSS = [0x5c6b38, 0x4c5c30] as const;
const CONCRETE = 0x9b9a92;
const GREY_BOARD = 0x8b9195;
const GREEN_ROOF = 0x3f6250;
const WHITE = 0xe9e7df;
const GLASS = 0x26333c;

/** One tree in October: a thin crooked trunk, bare arms, and what leaves are left. */
function autumn(b: Batch, x: number, y: number, z: number, h: number, seed: number): void {
  const bark = toon(BARK[seed % 3]!);
  const r = 0.07 + h * 0.012;
  const lean = (jit(seed, 1) - 0.5) * 0.12;
  b.add(bark, new THREE.CylinderGeometry(r * 0.4, r, h, 6), x, y + h / 2 - 0.1, z, { rz: lean, ry: seed });
  for (let i = 0; i < 4; i++) {
    const a = seed * 2.1 + i * 1.7;
    const at = h * (0.45 + i * 0.12);
    b.add(
      bark,
      new THREE.CylinderGeometry(r * 0.12, r * 0.35, h * 0.3, 4),
      x + Math.cos(a) * h * 0.09 - lean * (at - h / 2),
      y + at + h * 0.08,
      z + Math.sin(a) * h * 0.09,
      { ry: -a, rz: -0.85 },
    );
  }
  // Every fourth one has dropped the lot.
  if (seed % 4 === 3) return;
  for (let i = 0; i < 5; i++) {
    const a = seed + i * 2.4;
    const k = i ? 0.15 : 0;
    b.add(
      toon(LEAVES[(seed + i) % 5]!),
      new THREE.IcosahedronGeometry(h * (0.13 + jit(seed, 10 + i) * 0.07), 1),
      x + Math.cos(a) * h * k,
      y + h * (0.68 + i * 0.07),
      z + Math.sin(a) * h * k,
      { ry: a, rx: a },
    );
  }
}
/** Autumn woods `w` by `d`; `x` and `z` are where it stands, so that the trees follow the hill. */
function fallWood(p: SetParams): THREE.Group {
  const b = new Batch();
  const w = num(p.w, 20);
  const d = num(p.d, 10);
  const seed = num(p.seed, 1);
  const n = Math.round((w * d) / num(p.every, 7));
  for (let i = 0; i < n; i++) {
    const x = (jit(i + seed * 50, 2) - 0.5) * w;
    const z = (jit(i + seed * 50, 3) - 0.5) * d;
    autumn(b, x, groundY(num(p.x, 0) + x, num(p.z, 0) + z), z, 7 + jit(i + seed * 50, 4) * 7, i + seed * 7);
  }
  return done(b, 'fallWood');
}
function fallTree(p: SetParams): THREE.Group {
  const b = new Batch();
  autumn(b, 0, 0, 0, num(p.h, 8), num(p.seed, 2));
  return done(b, 'fallTree');
}

/** Fallen leaves over `w` by `d`, lying on the hill (`x`, `z`: where the piece stands). */
function leafLitter(p: SetParams): THREE.Group {
  const b = new Batch();
  const w = num(p.w, 10);
  const d = num(p.d, 10);
  const seed = num(p.seed, 1);
  const n = Math.min(2600, Math.round(w * d * num(p.thick, 5)));
  const [ox, oz] = [num(p.x, 0), num(p.z, 0)];
  const e = 0.2;
  for (let i = 0; i < n; i++) {
    const x = (jit(i + seed * 91, 5) - 0.5) * w;
    const z = (jit(i + seed * 91, 6) - 0.5) * d;
    const s = 0.05 + jit(i, 7) * 0.07;
    const y = groundY(ox + x, oz + z);
    b.add(
      toon(LEAVES[i % 5]!),
      triGeo(V(-s, 0, -s * 0.6), V(s, 0, -s * 0.3), V(0, 0, s), V(0, 1, 0)),
      x,
      y + 0.015 + (i % 5) * 0.003,
      z,
      {
        ry: i,
        rx: Math.atan2(groundY(ox + x, oz + z - e) - groundY(ox + x, oz + z + e), 2 * e) * -Math.cos(i) || 0,
      },
    );
  }
  return ground(done(b, 'leafLitter'));
}

/** A heap of field stones along x: `len` long, `h` high, moss on the tops. */
function boulderWall(p: SetParams): THREE.Group {
  const b = new Batch();
  const len = num(p.len, 8);
  const h = num(p.h, 2.4);
  const seed = num(p.seed, 1);
  let i = seed * 40;
  for (let y = 0; y < h - 0.2; y += 0.62)
    for (let x = -len / 2 + 0.3; x < len / 2; x += 0.72 + jit(i, 1) * 0.4) {
      i++;
      const s = 0.46 + jit(i, 2) * 0.24;
      const z = 0.75 - (y / h) * 1.5 + (jit(i, 3) - 0.5) * 0.25;
      const stone = new THREE.DodecahedronGeometry(s, 0).scale(1.15, 0.82, 1);
      b.add(toon(ROCK[i % 3]!), stone, x, y + s * 0.55, z, { ry: i, rx: i * 0.7 });
      if (jit(i, 4) > 0.45)
        b.add(
          toon(MOSS[i % 2]!),
          new THREE.DodecahedronGeometry(s * 0.8, 0).scale(1.15, 0.5, 1),
          x,
          y + s * 0.92,
          z - 0.05,
          { ry: i * 2 },
        );
    }
  return done(b, 'boulderWall');
}
/** One row of low boulders along x. */
function boulders(p: SetParams): THREE.Group {
  const b = new Batch();
  const n = num(p.n, 6);
  for (let i = 0; i < n; i++) {
    const k = i + num(p.seed, 1) * 9;
    const s = 0.38 + jit(k, 2) * 0.3;
    const x = (i - (n - 1) / 2) * 1.05;
    b.add(
      toon(ROCK[k % 3]!),
      new THREE.DodecahedronGeometry(s, 0).scale(1.2, 0.85, 1),
      x,
      s * 0.45,
      jit(k, 3) * 0.4,
      { ry: k },
    );
    if (k % 2)
      b.add(
        toon(MOSS[0]),
        new THREE.DodecahedronGeometry(s * 0.7, 0).scale(1.2, 0.5, 1),
        x,
        s * 0.9,
        jit(k, 3) * 0.4,
        { ry: k },
      );
  }
  return done(b, 'boulders');
}

/** Boards along a wall: thin dark lines every `step` metres, on the side facing `s` of z or x. */
function boards(b: Batch, w: number, y0: number, y1: number, at: number, along: 'x' | 'z'): void {
  const line = toon(0x6f757a);
  for (let y = y0 + 0.22; y < y1; y += 0.22)
    if (along === 'x') b.box(line, w, 0.02, 0.012, 0, y, at);
    else b.box(line, 0.012, 0.02, w, at, y, 0);
}
/** A window in a wall facing +z or -z (`s`), or +x / -x with `side`. */
function pane(
  b: Batch,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  s: number,
  side = false,
): void {
  const f = toon(WHITE);
  const g = toon(GLASS);
  if (side) {
    b.box(f, 0.08, h + 0.16, w + 0.16, x + s * 0.02, y, z);
    b.box(g, 0.1, h, w, x + s * 0.03, y, z);
    b.box(f, 0.12, 0.05, w, x + s * 0.03, y, z);
  } else {
    b.box(f, w + 0.16, h + 0.16, 0.08, x, y, z + s * 0.02);
    b.box(g, w, h, 0.1, x, y, z + s * 0.03);
    b.box(f, w, 0.05, 0.12, x, y, z + s * 0.03);
  }
}

/**
 * The house in the hill: 12 wide (x), 8 deep (z). The upper floor is entered from the top (+z, `top`
 * metres up). The back (-z) shows the whole basement: a big window at x 2.8 with nothing left in it and
 * the room behind, a second window, and a door with a B on it.
 */
function hillHouse(p: SetParams): THREE.Group {
  const b = new Batch();
  const top = num(p.top, 2.4);
  const W = 12;
  const D = 8;
  const eave = top + 2.8;
  const ridge = eave + 2.3;
  const wall = toon(GREY_BOARD);
  const base = toon(CONCRETE);
  const trim = toon(WHITE);
  const back = -D / 2;
  // Upper floor.
  b.box(wall, W, eave - top + 0.1, D, 0, (eave + top) / 2, 0);
  boards(b, W, top, eave, back - 0.005, 'x');
  boards(b, W, top, eave, -back + 0.005, 'x');
  boards(b, D, top, eave, W / 2 + 0.005, 'z');
  boards(b, D, top, eave, -W / 2 - 0.005, 'z');
  // Basement: concrete, with the room cut out of it (x 0.6 to 4.6, z -4 to -0.6).
  const T = 0.2;
  b.box(base, 6.6 - T, top, D, -W / 2 + (6.6 - T) / 2, top / 2, 0);
  b.box(base, 1.4, top, D, W / 2 - 0.7, top / 2, 0);
  b.box(base, 4.2, top, D / 2 + 0.6, 2.5, top / 2, D / 4 - 0.3 + 0.0);
  // The wall round the broken window: sill 0.62, opening 1.9 by 1.35.
  const wx = 2.8;
  b.box(base, 4.2, 0.62, T, 2.5, 0.31, back + T / 2);
  b.box(base, 4.2, top - 1.97, T, 2.5, (top + 1.97) / 2, back + T / 2);
  b.box(base, wx - 0.95 - 0.4, 1.4, T, (wx - 0.95 + 0.4) / 2, 1.3, back + T / 2);
  b.box(base, 4.6 - wx - 0.95, 1.4, T, (4.6 + wx + 0.95) / 2, 1.3, back + T / 2);
  for (const s of [-1, 1]) b.box(trim, 0.09, 1.45, 0.26, wx + s * 0.95, 1.3, back + 0.08);
  b.box(trim, 2.0, 0.09, 0.3, wx, 0.62, back + 0.06);
  b.box(trim, 2.0, 0.09, 0.26, wx, 1.98, back + 0.08);
  // What is left of the glass: teeth round the frame.
  const shard = toon(0xb9d2da);
  for (let i = 0; i < 13; i++) {
    const u = jit(i, 21);
    const l = 0.1 + jit(i, 22) * 0.26;
    const up = i % 3 !== 0;
    const x = wx - 0.88 + (i / 12) * 1.76;
    b.add(
      shard,
      triGeo(V(-0.09, 0, 0), V(0.1, 0, 0), V((u - 0.5) * 0.1, up ? l : -l, 0), V(0, 0, -1)),
      x,
      up ? 0.66 : 1.94,
      back + 0.06,
    );
    b.add(
      shard,
      triGeo(V(0.1, 0, 0), V(-0.09, 0, 0), V((u - 0.5) * 0.1, up ? l : -l, 0), V(0, 0, 1)),
      x,
      up ? 0.66 : 1.94,
      back + 0.061,
    );
  }
  // Inside: a floor, yellow walls, a mattress, a tipped table with three legs, a hole in the plaster.
  const plaster = toon(0xa79a72);
  b.box(toon(0x5b4a3a), 4.2, 0.03, 3.3, 2.5, 0.015, back + 1.85);
  b.box(plaster, 4.2, top, 0.04, 2.5, top / 2, -0.72);
  b.box(plaster, 0.04, top, 3.2, 0.43, top / 2, back + 1.8);
  b.box(plaster, 0.04, top, 3.2, 4.57, top / 2, back + 1.8);
  b.box(toon(0x8f8a7c), 4.2, 0.04, 3.4, 2.5, top - 0.02, back + 1.9);
  b.add(toon(0x3a342a), new THREE.CircleGeometry(0.24, 7), 1.5, 1.35, -0.75, { ry: Math.PI });
  b.box(toon(0xb9b4a6), 0.95, 0.2, 1.9, 1.0, 0.12, back + 2.1);
  b.box(toon(0x4a5a78), 0.9, 0.1, 1.1, 1.02, 0.26, back + 2.3, undefined, 0.2);
  b.add(toon(0x7a5230), new THREE.BoxGeometry(1.1, 0.05, 0.7), 3.9, 0.42, back + 2.5, { rz: 1.15, ry: 0.5 });
  for (const [x, z] of [
    [3.55, 2.2],
    [3.7, 2.9],
    [4.1, 2.6],
  ] as const)
    b.box(toon(0x6a4526), 0.05, 0.6, 0.05, x, 0.4, back + z);
  // Second window, the door marked B, a lamp over it.
  pane(b, -0.9, 1.3, back, 1.0, 1.1, -1);
  b.box(trim, 1.06, 2.12, 0.08, -3.2, 1.06, back - 0.02);
  b.box(toon(0x6d7f86), 0.92, 2.02, 0.1, -3.2, 1.01, back - 0.03);
  for (let r = 0; r < 3; r++)
    for (const s of [-1, 1])
      b.box(toon(GLASS), 0.34, 0.36, 0.12, -3.2 + s * 0.2, 0.95 + r * 0.42, back - 0.03);
  b.add(
    signMat('B', '#1b1b1b', '#e9e7df', 0.2, 0.26),
    new THREE.PlaneGeometry(0.2, 0.26),
    -2.45,
    1.6,
    back - 0.03,
    {
      ry: Math.PI,
    },
  );
  b.add(toon(0xd8d4c4), new THREE.SphereGeometry(0.09, 8, 6), -3.2, 2.24, back - 0.1);
  // Upstairs.
  for (const x of [-4, -0.6, 2.8]) pane(b, x, top + 1.45, back, 1.1, 1.2, -1);
  for (const x of [-4.2, 3.6]) pane(b, x, top + 1.45, -back, 1.2, 1.2, 1);
  for (const z of [-1.8, 1.9]) pane(b, W / 2, top + 1.5, z, 0.9, 1.1, 1, true);
  b.box(trim, 1.1, 2.15, 0.08, 0, top + 1.07, -back + 0.02);
  b.box(toon(0x3f5a4b), 0.95, 2.05, 0.1, 0, top + 1.02, -back + 0.03);
  for (const x of [-W / 2, W / 2])
    for (const z of [-D / 2, D / 2]) b.box(trim, 0.16, eave - top, 0.16, x, (eave + top) / 2, z);
  // The roof: ridge along x, green.
  const roof = shingle(GREEN_ROOF);
  const o = 0.5;
  const hx = W / 2 + o;
  const hz = D / 2 + o;
  const slope = (ridge - eave) / (D / 2);
  const y0 = eave - slope * o;
  for (const s of [-1, 1]) {
    b.add(
      roof,
      quadGeo(
        V(-hx, y0 + 0.16, s * hz),
        V(hx, y0 + 0.16, s * hz),
        V(hx, ridge + 0.16, 0),
        V(-hx, ridge + 0.16, 0),
        V(0, 1, s * slope),
      ),
      0,
      0,
      0,
    );
    b.add(
      trim,
      quadGeo(V(-hx, y0, s * hz), V(hx, y0, s * hz), V(hx, ridge, 0), V(-hx, ridge, 0), V(0, -1, -s * slope)),
      0,
      0,
      0,
    );
    b.box(trim, hx * 2, 0.2, 0.06, 0, y0 + 0.07, s * hz);
    // Gable ends, and the boards along them.
    b.add(
      wall,
      triGeo(V((s * W) / 2, eave, -D / 2), V((s * W) / 2, eave, D / 2), V((s * W) / 2, ridge, 0), V(s, 0, 0)),
      0,
      0,
      0,
    );
    for (const t of [-1, 1])
      b.add(
        trim,
        new THREE.BoxGeometry(0.06, 0.22, Math.hypot(hz, ridge - y0)),
        s * hx,
        (y0 + ridge) / 2 + 0.07,
        (t * hz) / 2,
        { rx: t * Math.atan(slope) },
      );
  }
  b.box(toon(0x7d4a3a), 0.7, 1.6, 0.7, -3.4, ridge + 0.1, 0.8);
  // The way in at the top: a small deck with a rail, two white plastic chairs and what never got thrown out.
  b.box(toon(0x7c6f5e), 3.6, 0.14, 1.6, 0.4, top + 0.07, D / 2 + 0.8);
  for (const x of [-1.35, 0.3, 2.15]) b.box(trim, 0.08, 1, 0.08, x, top + 0.6, D / 2 + 1.55);
  b.box(trim, 1.9, 0.07, 0.08, 1.2, top + 1.08, D / 2 + 1.55);
  b.box(trim, 1.9, 0.05, 0.05, 1.2, top + 0.62, D / 2 + 1.55);
  for (const x of [3.6, 4.5]) {
    b.box(trim, 0.5, 0.05, 0.5, x, top + 0.42, D / 2 + 0.6);
    b.box(trim, 0.5, 0.55, 0.05, x, top + 0.7, D / 2 + 0.36);
    for (const [lx, lz] of [
      [-0.2, -0.2],
      [0.2, -0.2],
      [-0.2, 0.2],
      [0.2, 0.2],
    ] as const)
      b.box(trim, 0.05, 0.42, 0.05, x + lx, top + 0.21, D / 2 + 0.6 + lz);
  }
  b.box(toon(0x8a6a48), 0.7, 0.5, 0.5, -2.6, top + 0.25, D / 2 + 0.5, undefined, 0.3);
  b.box(toon(0x54708a), 0.6, 0.4, 0.45, -2.5, top + 0.7, D / 2 + 0.5, undefined, -0.2);
  return done(b, 'hillHouse');
}

/** What lies about the lower yard: bins and bags, screens, a bike, a fire ring and a green chair. */
function yardJunk(): THREE.Group {
  const b = new Batch();
  const black = toon(0x22242a);
  for (const [x, z] of [
    [-1.9, 0.6],
    [-1.15, 0.55],
  ] as const) {
    b.add(black, new THREE.CylinderGeometry(0.3, 0.24, 0.95, 10), x, 0.48, z);
    b.add(toon(0x33363e), new THREE.CylinderGeometry(0.33, 0.33, 0.06, 10), x, 0.98, z);
  }
  for (const [x, z, s] of [
    [-2.6, 0.3, 0.36],
    [-2.3, -0.3, 0.3],
    [-0.5, 0.35, 0.32],
  ] as const)
    b.add(black, new THREE.IcosahedronGeometry(s, 1).scale(1, 0.8, 1), x, s * 0.7, z, { ry: x });
  // Two window screens, flat on the leaves.
  for (const [x, z, r] of [
    [2.6, -0.5, 0.4],
    [3.3, -1.3, 1.1],
  ] as const) {
    b.box(toon(0xc9ccca), 0.8, 0.03, 1.1, x, 0.04, z, undefined, r);
    b.box(toon(0x50565a), 0.7, 0.035, 1.0, x, 0.042, z, undefined, r);
  }
  // The bike, leant on nothing.
  const tyre = toon(0x1d1d20);
  for (const x of [-0.5, 0.5])
    b.add(tyre, new THREE.TorusGeometry(0.31, 0.03, 6, 16), 0.6 + x, 0.33, 0.5, { rx: 0.18 });
  const frame = toon(0x8a2f2a);
  b.add(frame, new THREE.BoxGeometry(0.75, 0.04, 0.04), 0.62, 0.68, 0.43);
  b.add(frame, new THREE.BoxGeometry(0.04, 0.5, 0.04), 0.4, 0.55, 0.45, { rz: 0.25 });
  b.add(frame, new THREE.BoxGeometry(0.7, 0.04, 0.04), 0.7, 0.5, 0.46, { rz: 0.65 });
  b.box(tyre, 0.24, 0.05, 0.12, 0.33, 0.84, 0.4);
  b.box(tyre, 0.05, 0.05, 0.5, 1.02, 0.92, 0.38);
  // The fire ring and the chair somebody sat in.
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    b.add(
      toon(ROCK[i % 3]!),
      new THREE.DodecahedronGeometry(0.2, 0),
      0.4 + Math.cos(a) * 0.75,
      0.1,
      -5 + Math.sin(a) * 0.75,
      { ry: i },
    );
  }
  b.add(toon(0x2a2624), new THREE.CylinderGeometry(0.6, 0.6, 0.03, 12), 0.4, 0.03, -5);
  const green = toon(0x2f6a43);
  b.box(green, 0.55, 0.04, 0.5, 2, 0.42, -4.6, undefined, 0.7);
  b.add(green, new THREE.BoxGeometry(0.55, 0.6, 0.04), 2.18, 0.74, -4.4, { ry: 0.7, rx: 0.2 });
  for (const s of [-1, 1])
    b.add(toon(0x9aa0a4), new THREE.BoxGeometry(0.03, 0.62, 0.03), 2 + s * 0.2, 0.22, -4.6 - s * 0.16, {
      rx: 0.6 * s,
    });
  return done(b, 'yardJunk');
}

/** Window glass on the leaves under the sill. */
function windowGlass(): THREE.Group {
  const b = new Batch();
  for (let i = 0; i < 70; i++) {
    const s = 0.03 + jit(i, 31) * 0.09;
    b.add(
      toon(i % 3 ? 0xaecbd4 : 0xdcebee),
      triGeo(V(-s, 0, 0), V(s, 0, s * 0.4), V(0, 0, s * 1.4), V(0, 1, 0)),
      (jit(i, 32) - 0.5) * 2.6,
      0.03 + (i % 4) * 0.004,
      jit(i, 33) ** 1.6 * 1.9,
      { ry: i },
    );
  }
  return ground(done(b, 'windowGlass'));
}

/**
 * The library's lobby, 8 by 7 and closed all round: green steel doors with glass in them on +z, the
 * desk behind its hatch on -x, grey carpet, and the box for late books.
 */
function libraryLobby(): THREE.Group {
  const b = new Batch();
  const [W, D, H] = [8, 7, 2.9];
  const wall = toon(0xcfc8b4);
  const steel = toon(0x3d5f50);
  const wood = toon(0x9a6c3c);
  b.box(toon(0x6d7178), W, 0.03, D, 0, 0.015, 0);
  for (let i = 0; i < 9; i++) b.box(toon(0x656a71), 0.03, 0.032, D, -W / 2 + 0.5 + i * 0.88, 0.016, 0);
  b.box(toon(0xd9d8d0), W, 0.1, D, 0, H + 0.05, 0);
  for (const x of [-2, 2]) b.box(toon(0xffffff, { raw: true }), 1.2, 0.04, 0.6, x, H - 0.01, 0);
  b.box(wall, W, H, 0.2, 0, H / 2, -D / 2 - 0.1);
  b.box(wall, 0.2, H, D, W / 2 + 0.1, H / 2, 0);
  // The desk's side, with the hatch in it.
  const hz = -0.4;
  b.box(wall, 0.2, 1.05, D, -W / 2 - 0.1, 0.52, 0);
  b.box(wall, 0.2, H - 2.05, D, -W / 2 - 0.1, (H + 2.05) / 2, 0);
  b.box(wall, 0.2, 1, D / 2 + hz - 1.1, -W / 2 - 0.1, 1.55, (-D / 2 + hz - 1.1) / 2);
  b.box(wall, 0.2, 1, D / 2 - hz - 1.1, -W / 2 - 0.1, 1.55, (D / 2 + hz + 1.1) / 2);
  for (const s of [-1, 1]) b.box(wood, 0.3, 1.1, 0.1, -W / 2 - 0.05, 1.55, hz + s * 1.1);
  b.box(wood, 0.3, 0.1, 2.3, -W / 2 - 0.05, 2.08, hz);
  b.box(wood, 0.55, 0.08, 2.3, -W / 2 + 0.05, 1.05, hz);
  b.box(toon(0x4b4438), 0.05, 1.1, 2.2, -W / 2 - 1.2, 1.55, hz);
  for (let i = 0; i < 12; i++)
    b.box(
      toon([0x8a3a30, 0x3a5a7a, 0xb08a3a, 0x4a6a48][i % 4]!),
      0.2,
      0.26 + jit(i, 41) * 0.1,
      0.09,
      -W / 2 - 1.05,
      1.5,
      hz - 0.7 + i * 0.12,
    );
  // The doors: two glass leaves in green steel, a side light each side, and daylight behind them.
  const z = D / 2;
  b.box(wall, 1.6, H, 0.2, -W / 2 + 0.8, H / 2, z + 0.1);
  b.box(wall, 1.6, H, 0.2, W / 2 - 0.8, H / 2, z + 0.1);
  b.box(wall, W, H - 2.3, 0.2, 0, (H + 2.3) / 2, z + 0.1);
  const day = toon(0xdfe8ea, { raw: true });
  b.box(day, 4.8, 2.3, 0.03, 0, 1.15, z + 0.14);
  b.box(toon(0xb9a468, { raw: true }), 4.8, 0.7, 0.035, 0, 0.35, z + 0.138);
  for (const x of [-2.4, -1.2, 0, 1.2, 2.4]) b.box(steel, x ? 0.1 : 0.16, 2.3, 0.12, x, 1.15, z + 0.06);
  for (const y of [0.12, 2.26]) b.box(steel, 4.8, 0.14, 0.12, 0, y, z + 0.06);
  b.box(steel, 4.8, 0.07, 0.1, 0, 1.0, z + 0.06);
  for (const s of [-1, 1]) b.box(toon(0xb8bcc0), 0.7, 0.05, 0.06, s * 0.6, 1.0, z - 0.03);
  const text = (
    t: string,
    ink: string,
    board: string,
    w: number,
    h: number,
    x: number,
    y: number,
    pz: number,
    ry: number,
  ) => b.add(signMat(t, ink, board, w, h), new THREE.PlaneGeometry(w, h), x, y, pz, { ry });
  text('HARLOW COUNTY\nPUBLIC LIBRARY', '#24483a', '#ece7d8', 2.2, 0.7, 1.4, 2.2, -D / 2 + 0.01, 0);
  text(
    'QUIET PLEASE\nPEOPLE ARE\nLOOKING THINGS UP',
    '#1f2a3a',
    '#e6d9a8',
    0.9,
    0.7,
    -2.6,
    1.6,
    -D / 2 + 0.01,
    0,
  );
  text(
    'NO SHOES\nNO SHIRT\nASK US ABOUT\nOUR COAT RACK',
    '#5a1f1a',
    '#efe9dc',
    0.7,
    0.9,
    W / 2 - 0.01,
    1.6,
    -1.6,
    -Math.PI / 2,
  );
  text('ASK HERE', '#ffffff', '#3d5f50', 0.9, 0.24, -W / 2 + 0.02, 2.32, hz, Math.PI / 2);
  // The late box, a row of chairs, a rack of leaflets.
  b.box(toon(0x4a6f8a), 0.7, 1.1, 0.6, W / 2 - 0.45, 0.55, 1.2);
  b.box(toon(0x1f2a33), 0.05, 0.12, 0.42, W / 2 - 0.81, 0.92, 1.2);
  for (let i = 0; i < 3; i++) {
    b.box(toon(0x6a4a7a), 0.5, 0.08, 0.5, 1.2 + i * 0.62, 0.44, -D / 2 + 0.45);
    b.box(toon(0x6a4a7a), 0.5, 0.45, 0.07, 1.2 + i * 0.62, 0.75, -D / 2 + 0.2);
    b.box(toon(0x8f9498), 0.4, 0.4, 0.05, 1.2 + i * 0.62, 0.2, -D / 2 + 0.45);
  }
  b.box(wood, 0.8, 1.5, 0.25, -2.6, 0.55, -D / 2 + 0.15);
  return done(b, 'libraryLobby');
}

/** The clinic from its drive: a long brick wall, a canopy over sliding doors, a red sign. */
function clinicFront(p: SetParams): THREE.Group {
  const b = new Batch();
  const W = num(p.w, 44);
  const brick = toon(0x8c5240);
  const course = toon(0x78443a);
  b.box(brick, W, 4.6, 8, 0, 2.3, -4);
  for (let y = 0.3; y < 4.4; y += 0.3) b.box(course, W, 0.025, 0.012, 0, y, 0.004);
  b.box(toon(0xd8d4c8), W + 0.4, 0.4, 8.4, 0, 4.8, -4);
  for (let x = -W / 2 + 3; x < W / 2 - 2; x += 4.4) {
    if (Math.abs(x) < 4.5) continue;
    b.box(toon(WHITE), 1.9, 1.5, 0.08, x, 2.1, 0.02);
    b.box(toon(GLASS), 1.75, 1.35, 0.1, x, 2.1, 0.03);
    // Brick piers between them.
    b.box(brick, 0.7, 4.6, 0.5, x + 2.2, 2.3, 0.2);
  }
  // Doors, lit from inside.
  b.box(toon(0xaebfc4), 4.4, 2.7, 0.1, 0, 1.35, 0.03);
  b.box(toon(0xf2efdc, { raw: true }), 4.1, 2.45, 0.12, 0, 1.25, 0.035);
  for (const x of [-2.05, -1, 0, 1, 2.05]) b.box(toon(0x5c666b), 0.09, 2.5, 0.16, x, 1.25, 0.04);
  b.box(toon(WHITE), 8, 0.5, 5.4, 0, 3.35, 2.6);
  for (const x of [-3.6, 3.6]) b.box(toon(0xc4c0b4), 0.35, 3.1, 0.35, x, 1.55, 4.8);
  const sign = signMat('EMERGENCY', '#ffffff', '#b3261e', 4.6, 0.62);
  b.add(sign, new THREE.PlaneGeometry(4.6, 0.62), 0, 3.35, 5.32);
  b.add(
    signMat('WALK-IN CLINIC\nWALKING OUT IS ALSO FREE', '#23405a', '#ece9de', 3, 0.7),
    new THREE.PlaneGeometry(3, 0.7),
    -7,
    3.85,
    0.05,
  );
  // The pavement along it, and the kerb.
  b.box(toon(0xa9a79f), W, 0.02, 3, 0, 0.01, 1.5);
  return done(b, 'clinicFront');
}
/** A stop sign on a weighted stand, as hospitals put by a drive. */
function stopStand(): THREE.Group {
  const b = new Batch();
  b.box(toon(0x2c2e33), 0.55, 0.1, 0.55, 0, 0.05, 0);
  b.add(toon(0x9aa0a4), new THREE.CylinderGeometry(0.03, 0.03, 1.7, 6), 0, 0.9, 0);
  b.add(toon(WHITE), new THREE.CylinderGeometry(0.36, 0.36, 0.02, 8), 0, 1.75, 0.03, {
    rx: Math.PI / 2,
    ry: 0,
  });
  b.add(toon(0xb3261e), new THREE.CylinderGeometry(0.33, 0.33, 0.025, 8), 0, 1.75, 0.035, {
    rx: Math.PI / 2,
  });
  b.add(signMat('STOP', '#ffffff', '#b3261e', 0.5, 0.2), new THREE.PlaneGeometry(0.46, 0.18), 0, 1.75, 0.06);
  return done(b, 'stopStand');
}

/** An ambulance standing with its lights going; it faces +z. */
function ambulance(): SetView {
  const group = new THREE.Group();
  group.name = 'set:ambulance';
  const { lightMats } = buildAmbulance(group);
  return {
    group,
    update: (_set, _since, t) => {
      if (!lightMats) return;
      const on = (t * 2.2) % 1 < 0.5;
      lightMats.red.emissiveIntensity = on ? 5 : 0;
      lightMats.blue.emissiveIntensity = on ? 0 : 4;
    },
  };
}
function gurney(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'set:gurney';
  buildGurney(g);
  return g;
}
/** The leg of a table, dropped. */
function tableLegDown(): THREE.Group {
  const b = new Batch();
  b.add(toon(0x6a4526), new THREE.CylinderGeometry(0.035, 0.022, 0.62, 7), 0, 0.04, 0, { rz: Math.PI / 2 });
  b.add(toon(0x9c7448), new THREE.ConeGeometry(0.035, 0.1, 5), 0.35, 0.04, 0, { rz: -Math.PI / 2 });
  return done(b, 'tableLegDown');
}
/** A two-lane road through leaves, along z. */
function woodsRoad(p: SetParams): THREE.Group {
  const b = new Batch();
  const len = num(p.len, 80);
  const w = num(p.w, 7);
  const m = (hex: number, lift: number) => flat(hex, lift);
  b.add(m(0x5d5e61, 1), new THREE.PlaneGeometry(w, len), 0, 0.004, 0, { rx: -Math.PI / 2 });
  for (const s of [-1, 1]) {
    b.add(m(0xd8d6cc, 3), new THREE.PlaneGeometry(0.12, len), s * (w / 2 - 0.35), 0.008, 0, {
      rx: -Math.PI / 2,
    });
    b.add(m(0xc9a12a, 3), new THREE.PlaneGeometry(0.1, len), s * 0.12, 0.008, 0, { rx: -Math.PI / 2 });
  }
  for (let i = 0; i < len / 6; i++)
    b.add(
      m(0x4c4d50, 2),
      patch(1.6, 2.6, i, 0.4),
      (jit(i, 51) - 0.5) * (w - 2),
      0.006,
      (jit(i, 52) - 0.5) * len,
    );
  return ground(done(b, 'woodsRoad'));
}

/** Worn, flat ground: a drive of dirt and small stones. */
function dirtDrive(p: SetParams): THREE.Group {
  const b = new Batch();
  const [w, d] = [num(p.w, 10), num(p.d, 10)];
  b.add(flat(0x857b69, 1), patch(w, d, 3, 0.22), 0, 0.004, 0);
  b.add(flat(0x948a76, 2), patch(w * 0.7, d * 0.75, 5, 0.3), 0.3, 0.006, 0.2);
  for (let i = 0; i < 9; i++)
    b.add(
      flat(0x776d5c, 3),
      patch(1.1, 1.7, i, 0.4),
      (jit(i, 61) - 0.5) * w * 0.7,
      0.008,
      (jit(i, 62) - 0.5) * d * 0.7,
    );
  return ground(done(b, 'dirtDrive'));
}

export const HILL_PIECES: Record<string, Make> = {
  fallWood,
  fallTree,
  leafLitter,
  boulderWall,
  boulders,
  hillHouse,
  yardJunk,
  windowGlass,
  libraryLobby,
  clinicFront,
  stopStand,
  ambulance,
  gurney,
  tableLegDown,
  woodsRoad,
  dirtDrive,
};
