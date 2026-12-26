import * as THREE from 'three';
import { Batch, quadGeo, triGeo } from './batch';
import { GROUND_ORDER } from './materials';
import { toon, type ToonOpts } from './style';
import { chainTex, shingleTex } from './worldTex';
import type { SetParams, SetView } from './setKit';

/**
 * The place of the $80 ticket stop: a church roadside and, down the road, a gravel yard. One
 * function per piece, standing on the ground at its middle and facing +z (a building's front). Sizes
 * are the real ones in the map (`content/levels/church-road.json`), so a piece needs no scaling.
 */
type Make = (p: SetParams) => THREE.Group | SetView;
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const jit = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const num = (v: unknown, or: number) => (typeof v === 'number' ? v : or);

const textures = new Map<string, THREE.Texture | null>();
/** A picture painted once; `metres` makes it repeat at that size. (Tests have no canvas: no picture.) */
export function tex(
  key: string,
  w: number,
  h: number,
  metres: number,
  draw: (x: CanvasRenderingContext2D) => void,
) {
  const hit = textures.get(key);
  if (hit !== undefined) return hit;
  let t: THREE.CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d')!);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    if (metres) {
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(1 / metres, 1 / metres);
    }
  }
  textures.set(key, t);
  return t;
}
/** Brick courses, half-lapped. A tile is 0.96 m. */
const brickTex = () =>
  tex('brick', 256, 256, 0.96, (x) => {
    x.fillStyle = '#8f8a80';
    x.fillRect(0, 0, 256, 256);
    for (let r = 0; r < 12; r++)
      for (let i = -1; i < 4; i++) {
        const v = 188 + Math.floor(jit(r * 5 + i, 3) * 60);
        x.fillStyle = `rgb(${v},${v - 8},${v - 14})`;
        x.fillRect(i * 64 + (r % 2 ? 32 : 0) + 2, r * 21.33 + 2, 60, 18);
      }
  });
/** Ribbed sheet metal. A tile is 0.9 m. */
const ribTex = () =>
  tex('rib', 96, 8, 0.9, (x) => {
    x.fillStyle = '#e6e6e6';
    x.fillRect(0, 0, 96, 8);
    for (let i = 0; i < 3; i++) {
      x.fillStyle = '#fff';
      x.fillRect(i * 32, 0, 6, 8);
      x.fillStyle = '#8c8c8c';
      x.fillRect(i * 32 + 6, 0, 3, 8);
    }
  });
/** A sign: lines of lettering on a flat board. */
export const signMat = (text: string, ink: string, board: string, w: number, h: number) => {
  const map = tex(`sign|${text}|${ink}|${board}`, 1024, Math.round((1024 * h) / w), 0, (x) =>
    drawSign(x, text, ink, board),
  );
  return map ? toon(0xffffff, { raw: true, map }) : toon(0xffffff);
};
/** The lettering of a sign, over the whole of a canvas or a `width` x `height` piece of one. */
export function drawSign(
  x: CanvasRenderingContext2D,
  text: string,
  ink: string,
  board: string,
  width = x.canvas.width,
  height = x.canvas.height,
): void {
  x.fillStyle = board;
  x.fillRect(0, 0, width, height);
  x.strokeStyle = ink;
  x.lineWidth = width / 102;
  const edge = width / 73;
  x.strokeRect(edge, edge, width - 2 * edge, height - 2 * edge);
  const lines = text.split('\n');
  const font = (s: number) => (x.font = `900 ${s}px "Arial Black", Impact, sans-serif`);
  let size = (height * 0.76) / lines.length / 1.1;
  font(size);
  const wide = Math.max(...lines.map((l) => x.measureText(l).width));
  if (wide > width * 0.88) font((size *= (width * 0.88) / wide));
  x.fillStyle = ink;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  lines.forEach((l, i) => x.fillText(l, width / 2, height / 2 + (i - (lines.length - 1) / 2) * size * 1.1));
}

const BRICK = 0x7a4630;
const RED_BRICK = 0x6a2c24;
const brick = (hex: number) => toon(hex, { map: brickTex() });
export const shingle = (hex: number) =>
  toon(hex, { map: typeof document === 'undefined' ? null : shingleTex() });
const rib = (hex: number) => toon(hex, { map: ribTex() });
const white = () => toon(0xe8e6de);
const glass = () => toon(0x1c2833);

export const done = (b: Batch, name: string): THREE.Group => {
  const g = new THREE.Group();
  g.name = `set:${name}`;
  b.flush(g, true);
  return g;
};

/** A gable roof whose ridge runs along z: `w` across, `d` long, from `eave` up to `ridge`, overhanging by `o`. */
export function gable(
  b: Batch,
  m: THREE.Material,
  w: number,
  d: number,
  eave: number,
  ridge: number,
  o: number,
): void {
  const slope = (ridge - eave) / (w / 2);
  const hx = w / 2 + o;
  const y0 = eave - slope * o;
  const hz = d / 2 + o;
  const edge = toon(0x4a3a2e);
  for (const s of [-1, 1]) {
    b.add(
      m,
      quadGeo(
        V(s * hx, y0 + 0.16, -hz),
        V(s * hx, y0 + 0.16, hz),
        V(0, ridge + 0.16, hz),
        V(0, ridge + 0.16, -hz),
        V(s * slope, 1, 0),
      ),
      0,
      0,
      0,
    );
    // The underside, the gutter board and the sloping boards at both ends.
    b.add(
      edge,
      quadGeo(V(s * hx, y0, -hz), V(s * hx, y0, hz), V(0, ridge, hz), V(0, ridge, -hz), V(-s * slope, -1, 0)),
      0,
      0,
      0,
    );
    b.box(edge, 0.06, 0.24, hz * 2, s * hx, y0 + 0.06, 0);
    for (const z of [-hz, hz])
      b.add(
        edge,
        new THREE.BoxGeometry(Math.hypot(hx, ridge - y0), 0.26, 0.07),
        (s * hx) / 2,
        (y0 + ridge) / 2 + 0.07,
        z,
        {
          rz: -s * Math.atan(slope),
        },
      );
  }
}

function brickChurch(): THREE.Group {
  // A wide, low brick gable end to the road with a dark cross on it, a brown roof, and a white
  // steeple standing up out of the roof behind the front.
  const b = new Batch();
  const W = 22;
  const D = 15;
  const EAVE = 3.4;
  const RIDGE = 8;
  const wall = brick(BRICK);
  const wood = toon(0x2e1c14);
  b.mbox(wall, W, EAVE, D, 0, EAVE / 2, 0);
  for (const s of [-1, 1])
    b.add(
      wall,
      triGeo(V(-W / 2, EAVE, (s * D) / 2), V(W / 2, EAVE, (s * D) / 2), V(0, RIDGE, (s * D) / 2), V(0, 0, s)),
      0,
      0,
      0,
    );
  gable(b, shingle(0x5e4c3c), W, D, EAVE, RIDGE, 0.9);
  const f = D / 2;
  // The cross, on a paler brick panel.
  b.mbox(brick(0x94593c), 4.4, 6.0, 0.12, 0, 3.0, f + 0.05);
  b.box(wood, 0.34, 3.4, 0.16, 0, 4.0, f + 0.16);
  b.box(wood, 1.9, 0.34, 0.16, 0, 4.7, f + 0.16);
  // Double doors under a flat porch at the side, tall narrow windows.
  b.box(white(), 4.2, 0.22, 2.4, 6.4, 2.9, f + 1.1);
  for (const x of [4.6, 8.2]) b.box(white(), 0.2, 2.8, 0.2, x, 1.4, f + 2.1);
  b.box(wood, 2.0, 2.3, 0.1, 6.4, 1.15, f + 0.04);
  b.box(white(), 0.06, 2.3, 0.12, 6.4, 1.15, f + 0.05);
  b.box(toon(0xa9a49a), 4.4, 0.12, 2.6, 6.4, 0.06, f + 1.2);
  for (const x of [-8.6, -6.6, -4.6]) {
    b.box(white(), 0.9, 2.2, 0.08, x, 2.0, f + 0.03);
    b.box(glass(), 0.7, 2.0, 0.1, x, 2.0, f + 0.05);
  }
  for (const s of [-1, 1])
    for (const z of [-5, -1.6, 1.8, 5.2]) {
      b.box(white(), 0.08, 2.0, 1.1, s * (W / 2 + 0.02), 1.9, z);
      b.box(glass(), 0.1, 1.8, 0.9, s * (W / 2 + 0.04), 1.9, z);
    }
  // Steeple: base on the ridge, louvred box, thin octagon spire, cross. 16 m to the top.
  const z = 2.6;
  b.box(white(), 2.3, 2.2, 2.3, 0, 8.6, z);
  b.box(white(), 2.6, 0.16, 2.6, 0, 9.75, z);
  b.box(white(), 1.7, 1.5, 1.7, 0, 10.5, z);
  for (const [dx, dz] of [
    [0.86, 0],
    [-0.86, 0],
    [0, 0.86],
    [0, -0.86],
  ] as const)
    b.box(toon(0x8a939c), dx ? 0.04 : 0.8, 1.0, dz ? 0.04 : 0.8, dx, 10.5, z + dz);
  b.box(white(), 2.0, 0.14, 2.0, 0, 11.3, z);
  b.add(white(), new THREE.CylinderGeometry(0.62, 0.72, 0.6, 8), 0, 11.65, z);
  b.add(white(), new THREE.ConeGeometry(0.6, 3.4, 8), 0, 13.6, z);
  b.box(toon(0xc8a040), 0.07, 0.9, 0.07, 0, 15.55, z);
  b.box(toon(0xc8a040), 0.5, 0.07, 0.07, 0, 15.68, z);
  return done(b, 'brickChurch');
}

function roadsideHall(): THREE.Group {
  // The church's low hall, right beside the parking bays: long tan roof over a tan and brick front.
  const b = new Batch();
  const W = 13;
  const D = 12;
  const f = D / 2;
  b.mbox(brick(BRICK), W, 1.1, D, 0, 0.55, 0);
  b.mbox(rib(0xb7a78c), W - 0.1, 1.4, D - 0.1, 0, 1.8, 0);
  const roof = shingle(0x6e6456);
  const H0 = 2.45;
  // A hip roof, long side to the road.
  const hx = W / 2 + 1;
  const hz = D / 2 + 1;
  const r = W / 2 - 3.6;
  const T = 3.6;
  b.add(roof, quadGeo(V(-hx, H0, hz), V(hx, H0, hz), V(r, T, 0), V(-r, T, 0), V(0, 1, 1)), 0, 0, 0);
  b.add(roof, quadGeo(V(hx, H0, -hz), V(-hx, H0, -hz), V(-r, T, 0), V(r, T, 0), V(0, 1, -1)), 0, 0, 0);
  for (const s of [-1, 1])
    b.add(
      roof,
      triGeo(
        V(s * hx, H0, s * hz),
        V(s * hx, H0, -s * hz),
        V(s * r, T, 0),
        V(s, 1, 0),
        V(0, 0, 1),
        V(-s * 0.95, 0.3, 0),
      ),
      0,
      0,
      0,
    );
  b.box(toon(0x5a4636), hx * 2, 0.22, hz * 2, 0, H0 - 0.08, 0);
  for (const x of [-4.8, -2.6, 2.8, 5.0]) {
    b.box(white(), 1.3, 1.0, 0.08, x, 1.65, f + 0.02);
    b.box(glass(), 1.14, 0.84, 0.1, x, 1.65, f + 0.03);
  }
  b.box(toon(0x4a3426), 1.0, 2.1, 0.1, 0.1, 1.05, f + 0.03);
  b.box(toon(0xa9a49a), 11, 0.1, 1.3, 0, 0.05, f + 0.75);
  for (const x of [-6, 6]) b.box(white(), 0.14, 2.4, 0.14, x, 1.2, f + 0.85);
  // Two shrubs and an air conditioner that has given up.
  for (const [x, s] of [
    [-1.3, 0.42],
    [1.5, 0.36],
    [4, 0.4],
  ] as const)
    b.add(toon(0x2f5a2a), new THREE.IcosahedronGeometry(s, 1), x, s, f + 0.3);
  b.box(toon(0xb8bab8), 0.9, 0.8, 0.8, -W / 2 - 0.6, 0.4, -2);
  return done(b, 'roadsideHall');
}

function churchSign(p: SetParams): THREE.Group {
  const b = new Batch();
  const face = signMat(
    String(p.text ?? 'FIRST CHURCH OF\nTHE DEDUCTIBLE\nGOD SEES YOUR TAILLIGHT'),
    '#2a1c14',
    '#f0ece0',
    3.2,
    1.7,
  );
  b.mbox(brick(BRICK), 3.8, 0.7, 0.6, 0, 0.35, 0);
  for (const x of [-1.75, 1.75]) b.mbox(brick(BRICK), 0.4, 2.7, 0.5, x, 1.35, 0);
  b.box(toon(0x4a3a2e), 4.1, 0.14, 0.7, 0, 2.76, 0);
  b.box(white(), 3.2, 1.8, 0.2, 0, 1.75, 0);
  for (const s of [1, -1])
    b.add(face, new THREE.PlaneGeometry(3.1, 1.65), 0, 1.75, s * 0.11, { ry: s > 0 ? 0 : Math.PI });
  return done(b, 'churchSign');
}

function parkingSign(p: SetParams): THREE.Group {
  const b = new Batch();
  b.add(toon(0xd8d4c4), new THREE.CylinderGeometry(0.16, 0.2, 0.7, 10), 0, 0.35, 0);
  b.add(toon(0x9aa0a6), new THREE.CylinderGeometry(0.03, 0.03, 2.1, 6), 0, 1.05, 0);
  b.box(white(), 0.46, 0.64, 0.025, 0, 1.85, 0.035);
  const text = String(p.text ?? 'CHURCH\nPARKING\nSINNERS\n2 HR MAX');
  // Pale letters on a dark board: headlights blow a white one out and its writing goes with it.
  b.add(signMat(text, '#f2f0e8', '#0e2c1c', 0.44, 0.62), new THREE.PlaneGeometry(0.44, 0.62), 0, 1.85, 0.05);
  return done(b, 'parkingSign');
}

function yardShop(p: SetParams): THREE.Group {
  // Low and long, dark red, pale metal roof, white double doors, a pipe rail along the front.
  const b = new Batch();
  const W = 24;
  const D = 12;
  const f = D / 2;
  const wall = brick(RED_BRICK);
  b.mbox(wall, W, 2.6, D, 0, 1.3, 0);
  const roof = rib(0xb4b2a8);
  const R = 3.4;
  const o = 0.8;
  for (const s of [-1, 1])
    b.add(
      roof,
      quadGeo(
        V(-W / 2 - o, 2.5, s * (f + o)),
        V(W / 2 + o, 2.5, s * (f + o)),
        V(W / 2 + o, R, 0),
        V(-W / 2 - o, R, 0),
        V(0, 1, s * 0.2),
      ),
      0,
      0,
      0,
    );
  for (const s of [-1, 1])
    b.add(
      wall,
      triGeo(V((s * W) / 2, 2.6, -f), V((s * W) / 2, 2.6, f), V((s * W) / 2, R - 0.04, 0), V(s, 0, 0)),
      0,
      0,
      0,
    );
  b.box(toon(0xcfccc0), W + o * 2, 0.18, 0.06, 0, 2.46, f + o);
  b.box(toon(0x3a2a24), W + o * 2, 0.04, D + o * 2, 0, 2.44, 0);
  // Doors towards one end, windows with bars, the notice.
  for (const x of [5.6, 6.6]) {
    b.box(white(), 0.94, 2.1, 0.08, x, 1.05, f + 0.03);
    b.box(toon(0x8a8f94), 0.06, 0.14, 0.06, x + (x < 6 ? 0.34 : -0.34), 1.02, f + 0.09);
  }
  for (const x of [-9.4, -3, 1.6, 9.6]) {
    b.box(toon(0x3c1a16), 1.7, 0.9, 0.06, x, 1.5, f + 0.02);
    b.box(glass(), 1.5, 0.7, 0.08, x, 1.5, f + 0.03);
  }
  const text = String(p.text ?? 'MILLBROOK\nCO-OP YARD\nNO TRESPASSING\nWE KNOW IT WAS YOU');
  b.box(white(), 1.7, 1.1, 0.05, -6.2, 1.65, f + 0.03);
  b.add(
    signMat(text, '#7a1c18', '#f2f0ea', 1.6, 1.0),
    new THREE.PlaneGeometry(1.6, 1.0),
    -6.2,
    1.65,
    f + 0.065,
  );
  const pipe = toon(0xc9c4b4);
  for (let x = -11; x <= 3.4; x += 2.4) b.box(pipe, 0.08, 0.6, 0.08, x, 0.3, f + 1.1);
  b.box(pipe, 14.5, 0.08, 0.08, -3.8, 0.58, f + 1.1);
  for (const x of [-7, 0.5, 8])
    b.add(toon(0x8a8f94), new THREE.CylinderGeometry(0.12, 0.12, 0.7, 8), x, 3.35, 2.4);
  b.box(toon(0xa9a49a), 3.4, 0.1, 1.4, 6.1, 0.05, f + 0.75);
  return done(b, 'yardShop');
}

function yardShed(p: SetParams): THREE.Group {
  const b = new Batch();
  const w = num(p.w, 10);
  const d = num(p.d, 8);
  const h = num(p.h, 3.6);
  const col = num(p.color, 0x8a3428);
  b.mbox(rib(col), w, h, d, 0, h / 2, 0);
  gable(b, rib(0xa8a69c), w, d, h, h + w * 0.1, 0.3);
  for (const s of [-1, 1])
    b.add(
      rib(col),
      triGeo(V(-w / 2, h, (s * d) / 2), V(w / 2, h, (s * d) / 2), V(0, h + w * 0.1, (s * d) / 2), V(0, 0, s)),
      0,
      0,
      0,
    );
  // Two sliding doors on a rail, trim on every corner, a footing, a small window either side.
  const trim = toon(0xcfccc0);
  const steel = toon(0x8a8f94);
  const [dw, dh, f] = [w * 0.42, h * 0.78, d / 2];
  b.mbox(rib(0xc9c4b8), dw, dh, 0.08, 0, dh / 2, f + 0.03);
  for (const x of [-dw / 2, 0, dw / 2]) b.box(trim, 0.12, dh, 0.06, x, dh / 2, f + 0.09);
  for (const y of [0.06, dh - 0.06]) b.box(trim, dw, 0.12, 0.06, 0, y, f + 0.085);
  b.box(steel, dw * 1.5, 0.1, 0.16, 0, dh + 0.07, f + 0.08);
  for (const x of [-0.2, 0.2]) b.box(steel, 0.05, 0.3, 0.06, x, 1.1, f + 0.12);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) b.box(trim, 0.16, h, 0.16, sx * (w / 2 - 0.05), h / 2, sz * (f - 0.05));
    b.box(trim, 0.9, 0.7, 0.06, sx * w * 0.36, h * 0.52, f + 0.02);
    b.box(glass(), 0.74, 0.54, 0.08, sx * w * 0.36, h * 0.52, f + 0.03);
  }
  b.box(toon(0x8d897e), w + 0.1, 0.25, d + 0.1, 0, 0.125, 0);
  return done(b, 'yardShed');
}

function yardFence(p: SetParams): THREE.Group {
  // Chain link along x, posts every 3 m, three slack wires over the top.
  const b = new Batch();
  const len = num(p.len, 24);
  const steel = toon(0x8f949c);
  const link = toon(0xb8bcc2, { map: chainTexOrNone(), alphaTest: 0.5, side: THREE.DoubleSide });
  const n = Math.max(1, Math.round(len / 3));
  for (let i = 0; i <= n; i++) {
    const x = -len / 2 + (len * i) / n;
    b.add(steel, new THREE.CylinderGeometry(0.035, 0.035, 1.95, 6), x, 0.97, 0);
    b.add(steel, new THREE.BoxGeometry(0.03, 0.4, 0.03), x, 2.08, 0.12, { rx: 0.6 });
  }
  b.box(steel, len, 0.04, 0.04, 0, 1.86, 0);
  for (const [y, z] of [
    [2.0, 0.07],
    [2.12, 0.15],
    [2.24, 0.23],
  ] as const)
    b.box(steel, len, 0.015, 0.015, 0, y, z);
  b.add(
    link,
    quadGeo(V(-len / 2, 0.05, 0), V(len / 2, 0.05, 0), V(len / 2, 1.85, 0), V(-len / 2, 1.85, 0), V(0, 0, 1)),
    0,
    0,
    0,
  );
  return done(b, 'yardFence');
}
const chainTexOrNone = () => (typeof document === 'undefined' ? null : chainTex());

function yardPole(p: SetParams): THREE.Group {
  const b = new Batch();
  const h = num(p.h, 10);
  b.add(toon(0x7d8288), new THREE.CylinderGeometry(0.06, 0.11, h, 8), 0, h / 2, 0);
  b.box(toon(0x7d8288), 1.1, 0.07, 0.07, 0, h - 0.1, 0);
  for (const x of [-0.45, 0.45]) b.box(toon(0x3a3d42), 0.34, 0.26, 0.3, x, h + 0.08, 0.06);
  return done(b, 'yardPole');
}

/** A flat shape on the ground with a ragged outline. `edge` is how ragged, 0 to 1. */
export function patch(w: number, d: number, seed: number, edge: number, n = 26): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 - edge * jit(i + seed * 13, 4);
    pts.push(new THREE.Vector2(((Math.cos(a) * w) / 2) * k, ((Math.sin(a) * d) / 2) * k));
  }
  return new THREE.ShapeGeometry(new THREE.Shape(pts)).rotateX(-Math.PI / 2);
}
/**
 * A layer of the ground, the higher `lift` on top of the lower. The layers are painted one after the other
 * before anything else is drawn (`GROUND_ORDER` first), because millimetres apart is too close for the depth to
 * tell. They used to be pulled towards the camera instead, up to 13 pixels of it, and that covered people's
 * feet: everybody seemed to float, with the shadow lying apart from them.
 */
export const flat = (hex: number, lift: number, more: ToonOpts = {}): THREE.Material => {
  const m = toon(hex, { depthFunc: THREE.AlwaysDepth, name: `ground ${lift}`, ...more });
  m.userData.order = GROUND_ORDER + 1 + lift;
  return m;
};
/** Things painted or spread on the ground throw no shadow. */
export const ground = (g: THREE.Group) => {
  for (const o of g.children) {
    o.castShadow = false;
    // Batches leave see-through parts out of the shadows, so people stood on the clay as if floating.
    o.receiveShadow = true;
  }
  return g;
};

/** Crushed grey stone, one picture for the whole yard. A tile is 2.6 m. */
const gravelTex = () =>
  tex('gravel', 512, 512, 2.6, (x) => {
    x.fillStyle = '#aaa59c';
    x.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 5200; i++) {
      const v = 140 + Math.floor(jit(i, 41) ** 1.2 * 96);
      const warm = jit(i, 42) > 0.86 ? 16 : 3;
      const r = 1.6 + jit(i, 43) * 3.6;
      const px = jit(i, 44) * 512;
      const py = jit(i, 45) * 512;
      // Drawn again across the seam, so the tiles meet.
      for (const ox of px < 8 ? [0, 512] : px > 504 ? [0, -512] : [0])
        for (const oy of py < 8 ? [0, 512] : py > 504 ? [0, -512] : [0]) {
          x.fillStyle = 'rgba(70,65,58,0.5)';
          x.fillRect(px + ox - r + 1, py + oy - r * 0.6 + 1.6, r * 2, r * 1.5);
          x.fillStyle = `rgb(${v + warm},${v + warm * 0.4},${v - warm * 0.5})`;
          x.beginPath();
          x.ellipse(px + ox, py + oy, r, r * (0.55 + jit(i, 46) * 0.4), jit(i, 47) * 3, 0, 7);
          x.fill();
        }
    }
  });
/** A ragged bald patch: thick in the middle, broken into crumbs at the rim. */
const baldTex = () =>
  tex('bald', 256, 256, 0, (x) => {
    for (let i = 0; i < 2600; i++) {
      const a = jit(i, 51) * Math.PI * 2;
      const rim = 0.62 + 0.24 * Math.sin(a * 3 + 1) + 0.14 * Math.sin(a * 7);
      const q = jit(i, 52) ** 0.62 * rim;
      const v = Math.floor(jit(i, 53) * 40);
      x.fillStyle = `rgba(${206 + v},${206 + v},${206 + v},${0.34 * (1 - q * 0.7)})`;
      const r = 2 + (1 - q) * 8 * jit(i, 54);
      x.beginPath();
      x.ellipse(128 + Math.cos(a) * q * 120, 128 + Math.sin(a) * q * 120, r, r * 0.7, a, 0, 7);
      x.fill();
    }
  });
const bald = (hex: number, lift: number) =>
  // Mixed with what is under it, yet drawn with the ground and not after the people standing on it.
  flat(hex, lift, { map: baldTex(), blending: THREE.CustomBlending, depthWrite: false });

function dirtLot(p: SetParams): THREE.Group {
  // Grey gravel, rust-red clay showing where tyres have worn it off, dusty pale sweeps, loose stones.
  const b = new Batch();
  const w = num(p.w, 43);
  const d = num(p.d, 40);
  const seed = num(p.seed, 1);
  const base = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
  const uv = base.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w, uv.getY(i) * d);
  const map = gravelTex();
  b.add(flat(map ? 0xffffff : 0x77736b, 2, { map }), base, 0, 0.01, 0);
  const dust = bald(0xa39d92, 3);
  const clay = bald(0x8c7566, 4);
  const spots = Math.round((w * d) / 15);
  for (let i = 0; i < spots; i++) {
    const red = i % 4 < 3;
    const s = red ? 2 + jit(i, seed + 1) * 4 : 5 + jit(i, seed + 1) * 5;
    b.add(
      red ? clay : dust,
      new THREE.PlaneGeometry(s, s * (red ? 0.55 : 0.8)).rotateX(-Math.PI / 2),
      (jit(i, seed + 2) - 0.5) * (w - s),
      0.012 + (i % 5) * 0.0008,
      (jit(i, seed + 3) - 0.5) * (d - s),
      { ry: jit(i, 9) * 6 },
    );
  }
  const loose = Math.min(600, Math.round(w * d * 0.35));
  const grey = [toon(0x8a867e), toon(0x67635c)];
  for (let i = 0; i < loose; i++) {
    const s = 0.018 + jit(i, seed + 5) * 0.035;
    b.add(
      grey[i % 2]!,
      new THREE.TetrahedronGeometry(s),
      (jit(i, seed + 6) - 0.5) * w,
      s * 0.4,
      (jit(i, seed + 7) - 0.5) * d,
      { ry: i, rx: i * 1.3 },
    );
  }
  return ground(done(b, 'dirtLot'));
}

function tanPad(p: SetParams): THREE.Group {
  const b = new Batch();
  const w = num(p.w, 18);
  const d = num(p.d, 16);
  b.box(flat(0xd6cab2, 8), w, 0.06, d, 0, 0.0, 0);
  const crack = flat(0x7a7062, 10);
  const joint = flat(0x968c7a, 9);
  b.add(joint, new THREE.PlaneGeometry(w, 0.05).rotateX(-Math.PI / 2), 0, 0.033, 0);
  b.add(joint, new THREE.PlaneGeometry(0.05, d).rotateX(-Math.PI / 2), 0, 0.033, 0);
  for (let c = 0; c < 4; c++) {
    let x = (jit(c, 21) - 0.5) * w * 0.8;
    let z = (jit(c, 22) - 0.5) * d * 0.8;
    let a = jit(c, 23) * 6;
    for (let i = 0; i < 7; i++) {
      a += (jit(i + c * 9, 24) - 0.5) * 1.4;
      const nx = x + Math.cos(a) * 0.7;
      const nz = z + Math.sin(a) * 0.7;
      if (Math.abs(nx) < w / 2 - 0.2 && Math.abs(nz) < d / 2 - 0.2)
        b.add(
          crack,
          new THREE.PlaneGeometry(0.74, 0.025).rotateX(-Math.PI / 2),
          (x + nx) / 2,
          0.034,
          (z + nz) / 2,
          { ry: -a },
        );
      x = nx;
      z = nz;
    }
  }
  return ground(done(b, 'tanPad'));
}

function parkingBays(p: SetParams): THREE.Group {
  // Lines across x, one every 2.75 m along z, faded where tyres cross them.
  const b = new Batch();
  const len = num(p.len, 44);
  const deep = num(p.deep, 5.2);
  const n = Math.floor(len / 2.75);
  const paint = flat(0xd8d6cc, 4);
  for (let i = 0; i <= n; i++) {
    const z = -((n * 2.75) / 2) + i * 2.75;
    let x = -deep / 2;
    for (let k = 0; x < deep / 2 - 0.1; k++) {
      const run = Math.min(0.5 + jit(i * 7 + k, 31) * 1.8, deep / 2 - x);
      b.add(paint, new THREE.PlaneGeometry(run, 0.11).rotateX(-Math.PI / 2), x + run / 2, 0.014, z);
      x += run + 0.06 + jit(i * 7 + k, 32) * 0.22;
    }
  }
  return ground(done(b, 'parkingBays'));
}

function roadEdge(p: SetParams): THREE.Group {
  // Where the asphalt gives up: a ragged band of orange dirt along z, with cracks running into it.
  const b = new Batch();
  const len = num(p.len, 60);
  const w = num(p.w, 2.4);
  const n = Math.ceil(len / 1.5);
  const s = new THREE.Shape();
  s.moveTo(w / 2, -len / 2);
  s.lineTo(w / 2, len / 2);
  for (let i = 0; i <= n; i++)
    s.lineTo(-w / 2 + jit(i, 41) * Math.min(1.3, w * 0.55), len / 2 - (i / n) * len);
  b.add(flat(num(p.color, 0x9c8c78), 3), new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), 0, 0.012, 0);
  const tar = flat(0x24262a, 4);
  for (let i = 0; i < n; i++) {
    if (jit(i, 42) < 0.4) continue;
    const L = 0.4 + jit(i, 43) * 1.1;
    b.add(
      tar,
      new THREE.PlaneGeometry(L, 0.03).rotateX(-Math.PI / 2),
      -w / 2 - 0.1 - jit(i, 45) * 0.6,
      0.014,
      ((i + 0.5) / n - 0.5) * len,
      { ry: jit(i, 44) * 3 },
    );
  }
  return ground(done(b, 'roadEdge'));
}

function field(p: SetParams): THREE.Group {
  // Sun-dried grass: a flat sheet with paler and greener sweeps. `plain` is one flat colour (worn asphalt).
  const b = new Batch();
  const w = num(p.w, 100);
  const d = num(p.d, 100);
  b.add(flat(num(p.color, 0x7c8058), 1), new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), 0, 0, 0);
  const tones = [flat(0x8a8a62, 2), flat(0x6f7a50, 2)];
  const n = p.plain ? 0 : Math.min(90, Math.round((w * d) / 220));
  for (let i = 0; i < n; i++) {
    const s = Math.min(w * 0.4, 6 + jit(i, 62) * 14);
    const at = [(jit(i, 63) - 0.5) * (w - s), (jit(i, 64) - 0.5) * (d - s * 1.6)] as const;
    b.add(tones[i % 2]!, patch(s, s * 1.5, i + 70, 0.4, 14), at[0], 0.002, at[1]);
  }
  return ground(done(b, 'field'));
}

function tallGrass(p: SetParams): THREE.Group {
  // A verge of waist-high grass along x. Many blades, one draw.
  const b = new Batch();
  const len = num(p.len, 30);
  const d = num(p.d, 2.4);
  const h = num(p.h, 0.8);
  // Dry by default; `green` is a verge that gets its rain.
  const greens = p.green
    ? [toon(0x24401c), toon(0x2e4e20), toon(0x3a5c26)]
    : [toon(0x5a6e2c), toon(0x74803a), toon(0x8c8a48)];
  const n = Math.min(900, Math.round(len * d * (p.green ? 16 : 7)));
  const thin = p.green ? Math.min(1, h * 0.75) : 1;
  for (let i = 0; i < n; i++) {
    const t = h * (0.55 + jit(i, 51) * 0.6);
    b.add(
      greens[i % 3]!,
      new THREE.ConeGeometry((0.09 + jit(i, 52) * 0.07) * thin, t, 3, 1, true),
      (jit(i, 53) - 0.5) * len,
      t / 2 + 0.02,
      (jit(i, 54) - 0.5) * d,
      {
        ry: i,
        rx: (jit(i, 55) - 0.5) * 0.5,
        rz: (jit(i, 56) - 0.5) * 0.5,
      },
    );
  }
  return ground(done(b, 'tallGrass'));
}

/** Every piece of the ticket stop's place, by the name a map or a call uses. */
export const TICKET_PIECES: Record<string, Make> = {
  brickChurch,
  roadsideHall,
  churchSign,
  parkingSign,
  yardShop,
  yardShed,
  yardFence,
  yardPole,
  dirtLot,
  tanPad,
  parkingBays,
  roadEdge,
  field,
  tallGrass,
};
