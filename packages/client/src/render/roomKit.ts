import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint, PartKit } from './partKit';

/**
 * What the insides of public buildings are made of (the bank, the courthouse, the jail): the colours, all the
 * lettering of a piece on one sheet (`Signs`), everything that shines in one draw (`Glow`), and the panelling,
 * columns, plants, cameras and frames that go round the walls.
 */
export const H = Math.PI / 2;
export const WALNUT = 0x5a3520;
export const PANEL = 0x74482c;
export const DARKWOOD = 0x3a2216;
export const MARBLE = 0xe9e0cc;
export const VEIN = 0xcfc3a8;
export const GREEN = 0x24483a;
export const BRASS = 0xc9a24a;
export const STEEL = 0xa2a2a0;
export const IRON = 0x434342;
export const BLACK = 0x181818;
export const WHITE = 0xf2efe6;

export type V3 = readonly [number, number, number];
export type Pen = CanvasRenderingContext2D;

export const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;
export const FACE = '"Arial Black", Impact, sans-serif';
export const SERIF = 'Georgia, "Times New Roman", serif';

/** Words centred in a box, as big as fits, one line under the other. */
export function words(
  x: Pen,
  text: string,
  [l, t, w, h]: readonly number[],
  color: string,
  face = FACE,
): void {
  const lines = text.split('\n');
  let size = (h! / lines.length) * 0.86;
  x.font = `900 ${size}px ${face}`;
  const widest = Math.max(...lines.map((s) => x.measureText(s).width));
  if (widest > w!) size *= w! / widest;
  x.font = `900 ${size}px ${face}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillStyle = color;
  const step = Math.min(h! / lines.length, size * 1.25);
  lines.forEach((s, i) => x.fillText(s, l! + w! / 2, t! + h! / 2 + (i - (lines.length - 1) / 2) * step));
}

/** Every sign, poster and clock face of one piece on one sheet, so they are a single draw. */
export class Signs {
  private readonly todo: { px: number[]; draw: (x: Pen, w: number, h: number) => void }[] = [];
  private readonly geos: { geo: THREE.PlaneGeometry; px: number[]; at: V3; ry: number }[] = [];
  private x = 0;
  private y = 0;
  private row = 0;
  static readonly W = 2048;
  static readonly HT = 1024;

  /** A flat picture `w` by `h` metres, its middle at `at`, turned `ry`; `dots` is pixels to the metre. */
  put(
    at: V3,
    [w, h]: readonly [number, number],
    ry: number,
    draw: (x: Pen, w: number, h: number) => void,
    dots = 260,
  ): this {
    const [pw, ph] = [Math.round(w * dots), Math.round(h * dots)];
    if (this.x + pw > Signs.W) {
      this.x = 0;
      this.y += this.row + 4;
      this.row = 0;
    }
    const px = [this.x, this.y, pw, ph];
    this.x += pw + 4;
    this.row = Math.max(this.row, ph);
    this.todo.push({ px, draw });
    this.geos.push({ geo: new THREE.PlaneGeometry(w, h), px, at, ry });
    return this;
  }
  /** How much of the sheet is used, down its height. More than 1 and the last ones are cut off. */
  get full(): number {
    return (this.y + this.row) / Signs.HT;
  }
  build(): THREE.Group {
    const c = document.createElement('canvas');
    c.width = Signs.W;
    c.height = Signs.HT;
    const x = c.getContext('2d')!;
    for (const { px, draw } of this.todo) {
      x.save();
      x.translate(px[0]!, px[1]!);
      x.beginPath();
      x.rect(0, 0, px[2]!, px[3]!);
      x.clip();
      draw(x, px[2]!, px[3]!);
      x.restore();
    }
    const map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    const mat = new THREE.MeshBasicMaterial({ map, color: 0xe6e2da, fog: true });
    const k = new PartKit();
    for (const { geo, px, at, ry } of this.geos) {
      const uv = geo.attributes.uv!;
      for (let i = 0; i < uv.count; i++)
        uv.setXY(
          i,
          (px[0]! + uv.getX(i) * px[2]!) / Signs.W,
          1 - (px[1]! + (1 - uv.getY(i)) * px[3]!) / Signs.HT,
        );
      k.add(mat, geo, at, [0, ry, 0]);
    }
    return k.build('set:bankSigns', false);
  }
}

let glowing: THREE.Material | undefined;
/** Everything in one piece that shines (lamps, bulbs, a camera's red eye), in one draw. */
export class Glow {
  private readonly geos: THREE.BufferGeometry[] = [];
  add(hex: number, bright: number, geo: THREE.BufferGeometry, [x, y, z]: V3): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const c = new THREE.Color(hex).multiplyScalar(bright);
    const n = g.attributes.position!.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.geos.push(g.translate(x, y, z));
    return this;
  }
  build(): THREE.Mesh {
    glowing ??= new THREE.MeshBasicMaterial({ vertexColors: true, fog: true });
    return new THREE.Mesh(mergeGeometries(this.geos, false)!, glowing);
  }
}

/** A printed notice: a heading in a coloured band and the rest under it. */
export const notice =
  (head: string, body: string, band: number, paper = WHITE, ink = 0x1d1d20) =>
  (x: Pen, w: number, h: number) => {
    x.fillStyle = css(paper);
    x.fillRect(0, 0, w, h);
    x.fillStyle = css(band);
    x.fillRect(0, 0, w, h * 0.34);
    words(x, head, [w * 0.06, h * 0.03, w * 0.88, h * 0.28], '#ffffff');
    words(x, body, [w * 0.07, h * 0.38, w * 0.86, h * 0.56], css(ink));
  };
/** Gold letters on a dark plate. */
export const plate =
  (text: string, back = 0x1c2a24, ink = 0xf0cf7a) =>
  (x: Pen, w: number, h: number) => {
    x.fillStyle = css(back);
    x.fillRect(0, 0, w, h);
    x.strokeStyle = css(ink);
    x.lineWidth = Math.max(2, h * 0.03);
    x.strokeRect(h * 0.06, h * 0.06, w - h * 0.12, h * 0.88);
    words(x, text, [w * 0.05, h * 0.14, w * 0.9, h * 0.72], css(ink), SERIF);
  };
/** A wall clock's face, showing `hour`:`min`. */
export const dial = (hour: number, min: number) => (x: Pen, w: number, h: number) => {
  x.fillStyle = css(WHITE);
  x.fillRect(0, 0, w, h);
  x.translate(w / 2, h / 2);
  const r = w / 2;
  x.fillStyle = x.strokeStyle = '#1d1d20';
  for (let i = 0; i < 12; i++) {
    x.save();
    x.rotate((i / 12) * Math.PI * 2);
    x.fillRect(-r * 0.03, -r * 0.92, r * 0.06, r * (i % 3 ? 0.12 : 0.24));
    x.restore();
  }
  x.lineCap = 'round';
  const hand = (turn: number, len: number, wide: number) => {
    x.lineWidth = r * wide;
    x.beginPath();
    x.moveTo(0, 0);
    x.lineTo(Math.sin(turn) * r * len, -Math.cos(turn) * r * len);
    x.stroke();
  };
  hand(((hour + min / 60) / 12) * Math.PI * 2, 0.5, 0.1);
  hand((min / 60) * Math.PI * 2, 0.78, 0.06);
};

/** A shape turned to be seen from inside. */
export function inward(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  for (const a of Object.values(g.attributes) as THREE.BufferAttribute[])
    for (let i = 0; i < a.count; i += 3)
      for (let c = 0; c < a.itemSize; c++) {
        const [p, q] = [a.getComponent(i + 1, c), a.getComponent(i + 2, c)];
        a.setComponent(i + 1, c, q);
        a.setComponent(i + 2, c, p);
      }
  const n = g.attributes.normal!;
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  return g;
}

/**
 * Walnut panelling along a stretch of wall, `h` tall: a skirting, raised panels between stiles, and a brass
 * line and rail on top. `from` is its left end seen from the room, `ry` the way it faces.
 */
export function panelling(k: PartKit, from: V3, len: number, h: number, ry: number): void {
  const [c, s] = [Math.cos(ry), Math.sin(ry)];
  const put = (hex: number, dims: V3, u: number, y: number, out: number) =>
    k.box(hex, dims, [from[0] + c * u + s * out, from[1] + y, from[2] - s * u + c * out], [0, ry, 0]);
  put(WALNUT, [len, h, 0.03], len / 2, h / 2, 0.015);
  put(DARKWOOD, [len, 0.14, 0.06], len / 2, 0.07, 0.03);
  put(DARKWOOD, [len, 0.07, 0.08], len / 2, h, 0.04);
  put(BRASS, [len, 0.014, 0.085], len / 2, h - 0.045, 0.0425);
  const n = Math.max(1, Math.round(len / 0.72));
  const each = len / n;
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) * each;
    const tall = h - 0.36;
    put(DARKWOOD, [each - 0.13, tall, 0.012], u, 0.19 + tall / 2, 0.034);
    put(PANEL, [each - 0.21, tall - 0.08, 0.03], u, 0.19 + tall / 2, 0.036);
  }
}

/**
 * A sheet inside a wall that faces away from the sun, `len` long from `x0` at the wall's middle line `z`. The
 * wall's own shadow falls exactly on its inner face, which shows as stripes there; this one falls well clear.
 */
export const shade = (k: PartKit, x0: number, len: number, z: number, h: number) =>
  k.box(BLACK, [len, h, 0.004], [x0 + len / 2, h / 2, z - 0.052]);

/** A round marble column with a brass foot and a carved head, floor to `top`. */
export function column(k: PartKit, x: number, z: number, top: number, r = 0.2): void {
  k.box(GREEN, [r * 2.7, 0.14, r * 2.7], [x, 0.07, z]);
  k.tube(BRASS, [r * 1.18, r * 1.28, 0.07], [x, 0.175, z], [0, 0, 0], 20);
  // Fluted: a ten-sided star turned out into a shaft.
  const flute = new THREE.CylinderGeometry(r * 0.9, r, top - 0.5, 40, 1);
  const p = flute.attributes.position!;
  for (let i = 0; i < p.count; i++) {
    const a = Math.atan2(p.getZ(i), p.getX(i));
    const cut = 1 - 0.05 * (0.5 + 0.5 * Math.cos(a * 20));
    p.setXYZ(i, p.getX(i) * cut, p.getY(i), p.getZ(i) * cut);
  }
  k.add(paint(MARBLE), flute, [x, 0.2 + (top - 0.5) / 2, z]);
  k.tube(BRASS, [r, r, 0.04], [x, top - 0.31, z], [0, 0, 0], 20);
  k.tube(MARBLE, [r * 1.4, r * 0.92, 0.16], [x, top - 0.21, z], [0, 0, 0], 20);
  k.box(MARBLE, [r * 2.9, 0.13, r * 2.9], [x, top - 0.065, z]);
}

/** A tall plant in a brass pot. */
export function plant(k: PartKit, x: number, z: number, seed: number): void {
  k.tube(BRASS, [0.2, 0.15, 0.34], [x, 0.17, z], [0, 0, 0], 14);
  k.tube(0x2a1c12, [0.18, 0.18, 0.02], [x, 0.34, z], [0, 0, 0], 14);
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4 + seed;
    const lean = 0.25 + 0.5 * ((i * 0.37 + seed) % 1);
    const len = 0.62 + 0.3 * ((i * 0.61) % 1);
    const leaf = new THREE.SphereGeometry(0.5, 7, 6).scale(0.13, len, 0.03).translate(0, len / 2, 0);
    k.add(paint(i % 3 ? 0x3f7a44 : 0x2f5f3a), leaf, [x, 0.34, z], [lean, a, 0]);
  }
}

/** A camera on a bracket, looking the way `ry` faces and a little down. */
export function camera(k: PartKit, lit: Glow, x: number, y: number, z: number, ry: number): void {
  const [s, c] = [Math.sin(ry), Math.cos(ry)];
  k.box(IRON, [0.05, 0.05, 0.16], [x + s * 0.05, y + 0.06, z + c * 0.05], [0, ry, 0]);
  k.box(WHITE, [0.12, 0.11, 0.26], [x + s * 0.2, y, z + c * 0.2], [0.3, ry, 0]);
  k.tube(BLACK, [0.04, 0.04, 0.04], [x + s * 0.33, y - 0.042, z + c * 0.33], [H + 0.3, ry, 0], 12);
  lit.add(0xff2a20, 2, new THREE.SphereGeometry(0.012, 6, 5), [x + s * 0.325, y + 0.02, z + c * 0.325]);
}

/** The frame round a sign on a wall. `ry` is the way it faces, `at` the middle of its face. */
export function frame(k: PartKit, at: V3, [w, h]: readonly [number, number], ry: number, hex = BRASS): void {
  const [s, c] = [Math.sin(ry), Math.cos(ry)];
  k.box(hex, [w + 0.07, h + 0.07, 0.03], [at[0] - s * 0.019, at[1], at[2] - c * 0.019], [0, ry, 0]);
}
