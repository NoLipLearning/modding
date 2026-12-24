import * as THREE from 'three';
import { Batch, triGeo } from './batch';
import type { SetParams, SetView } from './setKit';
import { toon } from './style';
import { done, flat, gable, ground, patch, shingle } from './ticketPlace';

/**
 * The raccoon call's place (`content/levels/half-acre.json`): half an acre in tall firs, with a dark
 * shingled shed on the drive, an old house with a deck out the back, and a mossy lawn. One function per
 * piece, stood on the ground at its middle, facing +z.
 */
type Make = (p: SetParams) => THREE.Group | SetView;
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const num = (v: unknown, or: number) => (typeof v === 'number' ? v : or);
const jit = (i: number, k: number) => {
  const v = Math.sin(i * 91.7 + k * 283.3) * 43758.5453;
  return v - Math.floor(v);
};
const BARK = [0x5b4636, 0x4d3b2e, 0x6a5342] as const;
const GREEN = [0x2f4f2a, 0x3a5e2e, 0x28452a] as const;

/** How thick a fir's trunk is at the foot, by its height (its solid and its bullet box use this). */
export const firTrunk = (h: number): number => 0.16 + h * 0.014;

/** One tall fir: a bare trunk a long way up, then the skirts. A `low` one has skirts nearly to the ground. */
export function fir(b: Batch, x: number, z: number, h: number, seed: number, low = false): void {
  const r = firTrunk(h);
  const bark = toon(BARK[Math.floor(jit(seed, 1) * 3)]!);
  b.add(bark, new THREE.CylinderGeometry(r * 0.35, r, h, 7), x, h / 2, z, { ry: seed });
  b.add(bark, new THREE.CylinderGeometry(r, r * 1.6, 0.5, 7), x, 0.25, z, { ry: seed });
  const from = low ? h * 0.12 : h * 0.38;
  const n = low ? 6 : 5;
  for (let i = 0; i < n; i++) {
    const k = i / n;
    const w = (low ? 2.3 : 2.9) * (1 - k * 0.72) * (0.85 + jit(seed, 5 + i) * 0.3);
    const y = from + (h - from) * k;
    b.add(
      toon(GREEN[(i + Math.floor(seed)) % 3]!),
      new THREE.ConeGeometry(w, (h - from) * 0.36, 8),
      x,
      y + 0.9,
      z,
      {
        ry: i + seed,
        rx: (jit(seed, 20 + i) - 0.5) * 0.14,
        rz: (jit(seed, 30 + i) - 0.5) * 0.14,
      },
    );
  }
}

/** A belt of forest along x, `len` long and `d` deep. */
function firWood(p: SetParams): THREE.Group {
  const b = new Batch();
  const len = num(p.len, 18);
  const d = num(p.d, 12);
  const seed = num(p.seed, 1);
  const n = Math.round((len * d) / 9);
  for (let i = 0; i < n; i++)
    fir(
      b,
      (jit(i + seed * 50, 2) - 0.5) * len,
      (jit(i + seed * 50, 3) - 0.5) * d,
      9 + jit(i + seed * 50, 4) * 10,
      i + seed * 7,
      i % 3 === 0,
    );
  return done(b, 'firWood');
}
function firTree(p: SetParams): THREE.Group {
  const b = new Batch();
  fir(b, 0, 0, num(p.h, 16), num(p.seed, 3));
  return done(b, 'firTree');
}

/** The old giant with a burl on it as big as a car door. */
function burlTree(): THREE.Group {
  const b = new Batch();
  const bark = toon(0x5e4836);
  const knot = toon(0x6d543f);
  b.add(bark, new THREE.CylinderGeometry(0.42, 0.72, 15, 11), 0, 7.5, 0);
  b.add(bark, new THREE.CylinderGeometry(0.7, 1.25, 0.8, 11), 0, 0.4, 0);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.3;
    b.add(bark, new THREE.ConeGeometry(0.26, 1.5, 6), Math.cos(a) * 1.05, 0.37, Math.sin(a) * 1.05, {
      ry: -a,
      rz: -1.35,
    });
  }
  const lump = (x: number, y: number, z: number, r: number, m = knot) =>
    b.add(m, new THREE.IcosahedronGeometry(r, 1), x, y, z, { ry: x * 9 });
  lump(0.35, 2.1, 0.5, 0.62);
  lump(-0.15, 2.65, 0.6, 0.46, bark);
  lump(0.62, 1.5, 0.35, 0.4, bark);
  lump(0.12, 1.45, 0.72, 0.34);
  lump(-0.5, 1.95, 0.4, 0.3);
  for (let i = 0; i < 5; i++)
    b.add(toon(GREEN[i % 3]!), new THREE.ConeGeometry(4 - i * 0.65, 3.4, 9), 0, 8.4 + i * 1.7, 0, { ry: i });
  return done(b, 'burlTree');
}

function fern(b: Batch, x: number, z: number, s: number, seed: number): void {
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + seed;
    const l = s * (0.7 + jit(i + seed * 9, 8) * 0.5);
    b.add(
      toon(i % 2 ? 0x4f7a2e : 0x3e6627),
      new THREE.ConeGeometry(0.11 * s, l, 3),
      x + Math.sin(a) * l * 0.36,
      l * 0.32 + 0.08 * s,
      z + Math.cos(a) * l * 0.36,
      { ry: a, rx: 0.95 },
    );
  }
}
/** Sword ferns scattered over `w` by `d`. */
function ferns(p: SetParams): THREE.Group {
  const b = new Batch();
  const w = num(p.w, 6);
  const d = num(p.d, 2);
  const seed = num(p.seed, 1);
  const n = num(p.n, Math.max(3, Math.round(w * d * 0.8)));
  for (let i = 0; i < n; i++)
    fern(
      b,
      (jit(i + seed * 31, 1) - 0.5) * w,
      (jit(i + seed * 31, 2) - 0.5) * d,
      0.7 + jit(i, 6) * 0.6,
      i + seed,
    );
  return done(b, 'ferns');
}

/** The dark shingled shed: walls and roof both. */
function shingleShed(p: SetParams): THREE.Group {
  const b = new Batch();
  const w = num(p.w, 5);
  const d = num(p.d, 6);
  const h = 2.5;
  const top = h + w * 0.32;
  const wall = shingle(0x4a4038);
  b.mbox(wall, w, h, d, 0, h / 2, 0);
  gable(b, shingle(0x3a3a38), w, d, h, top, 0.35);
  for (const s of [-1, 1])
    b.add(
      wall,
      triGeo(V(-w / 2, h, (s * d) / 2), V(w / 2, h, (s * d) / 2), V(0, top, (s * d) / 2), V(0, 0, s)),
      0,
      0,
      0,
    );
  const trim = toon(0x8d8574);
  b.box(toon(0x5d4a38), 1.5, 2, 0.08, 0, 1, d / 2 + 0.04);
  for (const x of [-0.8, 0.8]) b.box(trim, 0.1, 2.1, 0.1, x, 1.05, d / 2 + 0.06);
  b.box(trim, 1.7, 0.1, 0.1, 0, 2.08, d / 2 + 0.06);
  b.box(toon(0x20262a), 0.08, 0.7, 0.9, -w / 2 - 0.02, 1.5, 0.4);
  // Firewood along the side, and a rake nobody has used since the raccoons came.
  for (let r = 0; r < 4; r++)
    for (let i = 0; i < 9 - (r % 2); i++)
      b.add(
        toon(i % 2 ? 0x8b6b48 : 0x75583a),
        new THREE.CylinderGeometry(0.12, 0.12, 0.45, 7),
        -w / 2 - 0.3,
        0.13 + r * 0.22,
        -d / 2 + 0.4 + i * 0.25 + (r % 2) * 0.12,
        { rz: Math.PI / 2 },
      );
  return done(b, 'shingleShed');
}

/** The back and sides of the house: 11 wide, 14 deep, siding gone green. The deck is on its -z end. */
function woodsHouse(): THREE.Group {
  const b = new Batch();
  const w = 11;
  const d = 14;
  const h = 3.4;
  const top = 6.4;
  const wall = toon(0x6f7466);
  const trim = toon(0xc9c3b2);
  const pane = toon(0x223038);
  b.mbox(wall, w, h, d, 0, h / 2, 0);
  gable(b, shingle(0x4b4f48), w, d, h, top, 0.5);
  for (const s of [-1, 1])
    b.add(
      wall,
      triGeo(V(-w / 2, h, (s * d) / 2), V(w / 2, h, (s * d) / 2), V(0, top, (s * d) / 2), V(0, 0, s)),
      0,
      0,
      0,
    );
  for (let i = 1; i < 11; i++) {
    b.box(toon(0x636858), 0.03, 0.03, d, w / 2 + 0.01, i * 0.31, 0);
    b.box(toon(0x636858), w, 0.03, 0.03, 0, i * 0.31, -d / 2 - 0.01);
  }
  const win = (x: number, y: number, z: number, side: boolean, ww = 1.3) => {
    const s = (a: number, y1: number, t: number): [number, number, number] =>
      side ? [t, y1, a] : [a, y1, t];
    b.box(trim, ...s(ww + 0.2, 1.3, 0.1), x, y, z);
    b.box(pane, ...s(ww, 1.1, 0.14), x, y, z);
    b.box(trim, ...s(0.06, 1.1, 0.18), x, y, z);
  };
  for (const z of [-4, 0, 4.4]) win(w / 2, 1.8, z, true);
  win(-3.2, 2.2, -d / 2, false);
  win(3.2, 1.8, d / 2, false);
  // The door she can't get out of, and the glass one onto the deck.
  b.box(trim, 1.2, 2.3, 0.1, -1, 1.15, d / 2);
  b.box(toon(0x7a3324), 1, 2.15, 0.16, -1, 1.08, d / 2);
  b.box(trim, 2.2, 2.3, 0.1, 1.4, 2.15, -d / 2);
  b.box(pane, 2, 2.1, 0.14, 1.4, 2.15, -d / 2);
  // Scratches: a season of small hands.
  for (let i = 0; i < 14; i++)
    b.box(toon(0xb7ad97), 0.015, 0.22, 0.02, -1.4 + jit(i, 71) * 0.8, 0.35 + jit(i, 72) * 0.4, d / 2 + 0.09);
  const brick = toon(0x7b4a3a);
  b.box(brick, 0.9, 7.4, 0.9, -w / 2 + 0.2, 3.7, 1.5);
  return done(b, 'woodsHouse');
}

/** The deck: 9 by 4, a metre off the ground, with a rail to throw kibble over. */
function backDeck(p: SetParams): THREE.Group {
  const b = new Batch();
  const w = num(p.w, 9);
  const d = num(p.d, 4);
  const y = 1.05;
  const wood = toon(0x7d6a52);
  const old = toon(0x6a5945);
  for (let i = 0; i < 16; i++)
    b.box(i % 3 ? wood : old, w, 0.06, d / 16 - 0.02, 0, y, -d / 2 + (i + 0.5) * (d / 16));
  b.box(old, w, 0.22, 0.06, 0, y - 0.14, -d / 2);
  for (const s of [-1, 1]) b.box(old, 0.06, 0.22, d, (s * w) / 2, y - 0.14, 0);
  for (let i = 0; i <= 6; i++) {
    b.box(old, 0.12, y + 1, 0.12, -w / 2 + (w * i) / 6, (y + 1) / 2, -d / 2 + 0.06);
  }
  b.box(wood, w + 0.1, 0.07, 0.16, 0, y + 1, -d / 2 + 0.06);
  for (const s of [-1, 1]) b.box(wood, 0.16, 0.07, d, (s * w) / 2, y + 1, 0);
  for (let i = 0; i < w * 6; i++)
    b.box(wood, 0.035, 0.85, 0.035, -w / 2 + 0.1 + i / 6, y + 0.52, -d / 2 + 0.06);
  // Lattice under it, with gaps in it the width of a raccoon.
  for (let i = 0; i < w * 3; i++)
    if (i % 8 !== 5) b.box(old, 0.04, 0.85, 0.03, -w / 2 + 0.15 + i / 3, 0.45, -d / 2 + 0.02);
  // What they leave on it.
  for (let i = 0; i < 16; i++)
    b.add(
      toon(0x2f2218),
      new THREE.SphereGeometry(0.045, 6, 4),
      (jit(i, 81) - 0.5) * w * 0.9,
      y + 0.05,
      (jit(i, 82) - 0.5) * d * 0.8,
    );
  // A bag of kibble leaning on the rail, open.
  b.box(toon(0xb8372c), 0.42, 0.62, 0.24, w / 2 - 0.6, y + 0.34, -d / 2 + 0.35);
  b.box(toon(0xf0e4c4), 0.3, 0.22, 0.25, w / 2 - 0.6, y + 0.38, -d / 2 + 0.35);
  return done(b, 'backDeck');
}

function mossLog(p: SetParams): THREE.Group {
  const b = new Batch();
  const len = num(p.len, 3);
  b.add(toon(0x5c4a3a), new THREE.CylinderGeometry(0.26, 0.3, len, 9), 0, 0.27, 0, { rz: Math.PI / 2 });
  for (const s of [-1, 1])
    b.add(toon(0xa58a64), new THREE.CylinderGeometry(0.24, 0.24, 0.03, 9), (s * len) / 2, 0.27, 0, {
      rz: Math.PI / 2,
    });
  for (let i = 0; i < 5; i++)
    b.add(
      toon(0x60802f),
      new THREE.IcosahedronGeometry(0.16 + jit(i, 91) * 0.1, 1),
      (jit(i, 92) - 0.5) * len * 0.8,
      0.46,
      0,
    );
  return done(b, 'mossLog');
}

/** Forest floor: fallen needles, or moss when `moss` is set, with worn sweeps in it. */
/**
 * How high a layer of the woods' floor is drawn. The polygon offset puts them in order; the height only has
 * to clear the gravel (6 mm), because everybody stands at zero and what is above that hides their feet.
 */
const floorY = (lift: number) => 0.004 + 0.0007 * lift;
function woodsFloor(p: SetParams): THREE.Group {
  const b = new Batch();
  const w = num(p.w, 40);
  const d = num(p.d, 40);
  const lift = num(p.lift, 1);
  const seed = num(p.seed, 1);
  const moss = !!p.moss;
  const base = moss ? 0x56663c : 0x544c3a;
  const tones = (moss ? [0x5f6e40, 0x4a5a36, 0x6a6646] : [0x5d533f, 0x4c5038, 0x645a48]).map((h, i) =>
    flat(h, lift + 1 + i),
  );
  b.add(
    flat(base, lift),
    p.rag ? patch(w, d, seed, 0.16, 40) : new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
    0,
    floorY(lift),
    0,
  );
  const n = Math.min(70, Math.round((w * d) / 26));
  for (let i = 0; i < n; i++) {
    const s = 1.4 + jit(i + seed * 17, 63) * 3.4;
    const k = p.rag ? 0.62 : 0.9;
    b.add(
      tones[i % 3]!,
      patch(s, s * 1.4, i + seed * 20, 0.45, 12),
      (jit(i + seed * 17, 64) - 0.5) * w * k,
      floorY(lift) + 0.001,
      (jit(i + seed * 17, 65) - 0.5) * d * k,
    );
  }
  return ground(done(b, 'woodsFloor'));
}

/** Leaves, needles and kibble on the ground. */
function kibble(p: SetParams): THREE.Group {
  const b = new Batch();
  const r = num(p.r, 1.2);
  for (let i = 0; i < num(p.n, 60); i++) {
    const a = i * 2.4;
    const k = Math.sqrt(jit(i, 14)) * r;
    b.add(
      toon(i % 2 ? 0xa5672e : 0x8a5222),
      new THREE.BoxGeometry(0.03, 0.02, 0.03),
      Math.cos(a) * k,
      0.02,
      Math.sin(a) * k,
      {
        ry: i,
      },
    );
  }
  return done(b, 'kibble');
}

export const RACCOON_PIECES: Record<string, Make> = {
  firWood,
  firTree,
  burlTree,
  ferns,
  shingleShed,
  woodsHouse,
  backDeck,
  mossLog,
  woodsFloor,
  kibble,
};
