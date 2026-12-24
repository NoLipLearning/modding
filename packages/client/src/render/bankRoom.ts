import * as THREE from 'three';
import { paint, PartKit, shine } from './partKit';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SetParams, SetView } from './setKit';

/**
 * The Petty Cash Credit Union itself: marble, walnut and brass, a line of teller windows (one open),
 * and a round vault door far too good for what is behind it. The pieces are part of the building and
 * are drawn in the building's own coordinates (its corner at the origin, the street at z = 12), so
 * `content/levels/bank.json` stands them at 0, 0. What blocks people and bullets is in that file too.
 * Everything is baked into a few draws, and all the lettering is one picture.
 */
const H = Math.PI / 2;
const WALNUT = 0x5a3520;
const PANEL = 0x74482c;
const DARKWOOD = 0x3a2216;
const MARBLE = 0xe9e0cc;
const VEIN = 0xcfc3a8;
const GREEN = 0x24483a;
const BRASS = 0xc9a24a;
const STEEL = 0xa2a2a0;
const IRON = 0x434342;
const BLACK = 0x181818;
const WHITE = 0xf2efe6;

type V3 = readonly [number, number, number];
type Pen = CanvasRenderingContext2D;

const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;
const FACE = '"Arial Black", Impact, sans-serif';
const SERIF = 'Georgia, "Times New Roman", serif';

/** Words centred in a box, as big as fits, one line under the other. */
function words(x: Pen, text: string, [l, t, w, h]: readonly number[], color: string, face = FACE): void {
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
class Signs {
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
class Glow {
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
const notice =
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
const plate =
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
const dial = (hour: number, min: number) => (x: Pen, w: number, h: number) => {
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
function inward(geo: THREE.BufferGeometry): THREE.BufferGeometry {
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
function panelling(k: PartKit, from: V3, len: number, h: number, ry: number): void {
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

/** A round marble column with a brass foot and a carved head, floor to `top`. */
function column(k: PartKit, x: number, z: number, top: number, r = 0.2): void {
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
function plant(k: PartKit, x: number, z: number, seed: number): void {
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
function camera(k: PartKit, lit: Glow, x: number, y: number, z: number, ry: number): void {
  const [s, c] = [Math.sin(ry), Math.cos(ry)];
  k.box(IRON, [0.05, 0.05, 0.16], [x + s * 0.05, y + 0.06, z + c * 0.05], [0, ry, 0]);
  k.box(WHITE, [0.12, 0.11, 0.26], [x + s * 0.2, y, z + c * 0.2], [0.3, ry, 0]);
  k.tube(BLACK, [0.04, 0.04, 0.04], [x + s * 0.33, y - 0.042, z + c * 0.33], [H + 0.3, ry, 0], 12);
  lit.add(0xff2a20, 2, new THREE.SphereGeometry(0.012, 6, 5), [x + s * 0.325, y + 0.02, z + c * 0.325]);
}

/** The frame round a sign on a wall. `ry` is the way it faces, `at` the middle of its face. */
function frame(k: PartKit, at: V3, [w, h]: readonly [number, number], ry: number, hex = BRASS): void {
  const [s, c] = [Math.sin(ry), Math.cos(ry)];
  k.box(hex, [w + 0.07, h + 0.07, 0.03], [at[0] - s * 0.019, at[1], at[2] - c * 0.019], [0, ry, 0]);
}

/** Everything in front of the counter: floor, walls, ceiling, columns, machines and the waiting corner. */
function lobby(): THREE.Group {
  const k = new PartKit();
  const lit = new Glow();
  const signs = new Signs();
  const hang = (
    at: V3,
    size: readonly [number, number],
    ry: number,
    draw: (x: Pen, w: number, h: number) => void,
    dots?: number,
    hex?: number,
  ) => {
    frame(k, at, size, ry, hex);
    signs.put(at, size, ry, draw, dots);
  };
  // ---- the floor: a green border, a runner of dark marble to each window, and the seal by the door
  const flat = (hex: number, x0: number, x1: number, z0: number, z1: number, y = 0.006) =>
    k.box(hex, [x1 - x0, 0.004, z1 - z0], [(x0 + x1) / 2, y, (z0 + z1) / 2]);
  for (const [x0, x1, z0, z1] of [
    [0.5, 13.5, 11.2, 11.38],
    [0.5, 10.2, 7.15, 7.33],
    [0.5, 0.68, 7.33, 11.2],
    [13.32, 13.5, 3.6, 11.2],
    [10.02, 10.2, 3.6, 7.15],
    [10.2, 13.5, 3.6, 3.78],
  ] as const)
    flat(GREEN, x0, x1, z0, z1);
  for (const x of [2.0, 3.4, 4.8, 9.2, 10.6, 12.0])
    for (const z of [8.0, 9.9])
      k.add(paint(GREEN), new THREE.BoxGeometry(0.3, 0.004, 0.3), [x, 0.006, z], [0, H / 2, 0]);
  k.tube(BRASS, [0.98, 0.98, 0.004], [7, 0.006, 10.1], [0, 0, 0], 48);
  const seal = new THREE.CircleGeometry(0.93, 40).rotateX(-H);
  // ---- panelling and mouldings
  panelling(k, [0.06, 0, 11.94], 8.85, 1.05, H);
  panelling(k, [13.94, 0, 3.06], 8.85, 1.05, -H);
  for (const [x0, x1] of [
    [4.86, 6.4],
    [7.6, 9.14],
    [12.86, 13.94],
    [0.06, 1.14],
  ] as const)
    panelling(k, [x1, 0, 11.94], x1 - x0, 1.05, Math.PI);
  const crown = (dims: V3, at: V3) => {
    k.box(MARBLE, [dims[0], 0.16, dims[2]], [at[0], 3.12, at[2]]);
    k.box(BRASS, [dims[0] + 0.01, 0.02, dims[2] + 0.01], [at[0], 3.03, at[2]]);
  };
  crown([13.9, 0, 0.12], [7, 0, 11.88]);
  crown([13.9, 0, 0.12], [7, 0, 3.12]);
  crown([0.12, 0, 8.8], [0.12, 0, 7.5]);
  crown([0.12, 0, 8.8], [13.88, 0, 7.5]);
  // ---- a coffered ceiling with lit panels in it
  for (const z of [7.2, 9.1, 11]) k.box(MARBLE, [13.8, 0.12, 0.16], [7, 3.14, z]);
  for (const x of [1.4, 4.2, 7, 9.8, 12.6]) k.box(MARBLE, [0.16, 0.12, 4.7], [x, 3.14, 9.5]);
  for (const x of [2.8, 5.6, 8.4, 11.2])
    for (const z of [8.15, 10.05]) {
      k.box(BRASS, [0.96, 0.03, 0.56], [x, 3.185, z]);
      lit.add(0xffe9c0, 1.1, new THREE.BoxGeometry(0.86, 0.03, 0.46), [x, 3.178, z]);
    }
  for (const x of [11.2, 12.8]) {
    k.box(BRASS, [0.8, 0.03, 0.5], [x, 3.185, 5.2]);
    lit.add(0xffe9c0, 1.1, new THREE.BoxGeometry(0.7, 0.03, 0.4), [x, 3.178, 5.2]);
  }
  for (const x of [3.4, 10.6]) {
    column(k, x, 8.9, 3.2, 0.21);
    // Somebody was told to be festive.
    for (let i = 0; i < 84; i++) {
      const u = i / 83;
      const a = u * Math.PI * 7;
      const at: V3 = [x + Math.cos(a) * 0.235, 0.5 + u * 2.15, 8.9 + Math.sin(a) * 0.235];
      k.add(
        paint(i % 2 ? 0x2f6a3a : 0x3f7f45),
        new THREE.IcosahedronGeometry(0.05 + 0.012 * (i % 3), 0),
        at,
        [a, i, 0],
      );
      if (i % 8 === 2)
        lit.add([0xff5040, 0xffd060, 0x60b0ff][i % 3]!, 1.6, new THREE.SphereGeometry(0.022, 6, 5), [
          x + Math.cos(a) * 0.285,
          at[1],
          8.9 + Math.sin(a) * 0.285,
        ]);
    }
  }
  // ---- left wall: the cash machine, the coin machine, what an account costs
  k.box(GREEN, [0.62, 1.78, 0.8], [0.4, 0.89, 10.35]);
  k.box(BLACK, [0.04, 0.95, 0.66], [0.7, 1.15, 10.35]);
  k.box(STEEL, [0.2, 0.04, 0.6], [0.76, 0.92, 10.35], [0, 0, -0.15]);
  for (let i = 0; i < 12; i++)
    k.box(
      0xe8e4da,
      [0.025, 0.02, 0.035],
      [0.72 + (i % 4) * 0.03, 0.955 - (i % 4) * 0.004, 10.28 + Math.floor(i / 4) * 0.055],
    );
  k.box(STEEL, [0.05, 0.05, 0.3], [0.72, 0.72, 10.35]);
  signs.put([0.725, 1.35, 10.35], [0.5, 0.36], H, (x, w, h) => {
    x.fillStyle = '#123a7a';
    x.fillRect(0, 0, w, h);
    words(x, 'OUT OF CASH\nTRY INSIDE', [w * 0.06, h * 0.1, w * 0.88, h * 0.52], '#ffffff');
    words(x, 'THIS MESSAGE: $3.50', [w * 0.06, h * 0.7, w * 0.88, h * 0.2], '#ffd060');
  });
  signs.put([0.715, 1.67, 10.35], [0.74, 0.17], H, plate('CASH MACHINE'));
  k.box(0x8a2a22, [0.56, 1.25, 0.72], [0.38, 0.625, 8.95]);
  k.box(BLACK, [0.03, 0.4, 0.56], [0.67, 0.95, 8.95]);
  k.tube(STEEL, [0.2, 0.1, 0.12], [0.42, 1.31, 8.95], [0, 0, 0], 16);
  for (let i = 0; i < 9; i++)
    k.tube(
      i % 2 ? 0xb06a3a : STEEL,
      [0.035, 0.035, 0.008],
      [0.42 + 0.1 * Math.cos(i * 2.4), 1.365 + (i % 3) * 0.007, 8.95 + 0.1 * Math.sin(i * 2.4)],
      [i * 0.2, i, 0],
      10,
    );
  signs.put(
    [0.69, 0.95, 8.95],
    [0.52, 0.36],
    H,
    notice('COIN COUNTER', 'YOU KEEP 40%\nWE KEEP THE REST', 0x8a2a22),
  );
  hang(
    [0.1, 1.95, 8.95],
    [1.0, 0.62],
    H,
    notice('MINIMUM BALANCE $500', 'UNDER THAT: $35 FEE\nOVER THAT: ALSO $35', GREEN),
  );
  hang(
    [0.1, 1.95, 7.35],
    [1.1, 0.66],
    H,
    notice('FREE CHECKING*', '*WE CHECK IF YOU\nHAVE MONEY. $12.', 0x8a5a1c),
  );
  // ---- the writing desks: marble tops, slips, and pens nobody is trusted with
  for (const x of [3.5, 10.5]) {
    k.box(DARKWOOD, [1.36, 0.1, 0.42], [x, 0.05, 10.75]);
    k.box(WALNUT, [1.3, 0.86, 0.36], [x, 0.5, 10.75]);
    for (const s of [-1, 1])
      for (const u of [-0.42, 0, 0.42]) k.box(PANEL, [0.34, 0.62, 0.02], [x + u, 0.5, 10.75 + s * 0.186]);
    k.box(BRASS, [1.34, 0.02, 0.4], [x, 0.93, 10.75]);
    k.box(GREEN, [1.5, 0.05, 0.54], [x, 0.965, 10.75]);
    k.box(DARKWOOD, [0.9, 0.12, 0.14], [x, 1.05, 10.75]);
    for (let i = 0; i < 4; i++)
      k.box(
        [WHITE, 0xf0d0d0, 0xd0e4f0, 0xf4eec0][i]!,
        [0.18, 0.1, 0.1],
        [x - 0.33 + i * 0.22, 1.09, 10.75],
        [0.25, 0, 0],
      );
    for (const s of [-1, 1]) {
      k.tube(BRASS, [0.03, 0.04, 0.03], [x + s * 0.6, 1.005, 10.75], [0, 0, 0], 10);
      for (let i = 0; i < 8; i++)
        k.add(paint(STEEL), new THREE.SphereGeometry(0.008, 5, 4), [
          x + s * (0.58 - i * 0.022),
          1.0,
          10.8 + Math.sin(i * 0.5) * 0.09,
        ]);
      k.tube(BLACK, [0.009, 0.006, 0.15], [x + s * 0.36, 1.0, 10.9], [0, s * 0.6, H], 6);
    }
  }
  // ---- the waiting corner
  k.box(0x6a2a22, [2.0, 0.012, 2.9], [12.75, 0.012, 9.5]);
  k.box(BRASS, [1.8, 0.014, 2.7], [12.75, 0.012, 9.5]);
  k.box(0x6a2a22, [1.72, 0.016, 2.62], [12.75, 0.012, 9.5]);
  k.box(WALNUT, [0.5, 0.05, 0.9], [12.2, 0.4, 9.5]);
  for (const [dx, dz] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ] as const)
    k.box(DARKWOOD, [0.05, 0.38, 0.05], [12.2 + dx * 0.2, 0.19, 9.5 + dz * 0.39]);
  k.box(0xc04a3a, [0.21, 0.012, 0.28], [12.2, 0.432, 9.3], [0, 0.3, 0]);
  k.box(0x3a6aa0, [0.21, 0.012, 0.28], [12.24, 0.444, 9.36], [0, -0.4, 0]);
  k.box(0xe0c060, [0.21, 0.012, 0.28], [12.16, 0.432, 9.76], [0, 0.1, 0]);
  plant(k, 13.5, 8.1, 0.4);
  plant(k, 13.5, 11.0, 2.1);
  hang([13.9, 1.95, 9.5], [1.5, 0.8], -H, notice('NOW HIRING', 'SECURITY GUARD\n(START TODAY)', 0x1c4a7a));
  hang([13.9, 1.95, 7.2], [1.15, 0.8], -H, (x, w, h) => {
    x.fillStyle = css(GREEN);
    x.fillRect(0, 0, w, h);
    words(x, 'DAYS SINCE LAST ROBBERY', [w * 0.05, h * 0.06, w * 0.9, h * 0.16], '#ffffff');
    x.fillStyle = css(WHITE);
    x.fillRect(w * 0.32, h * 0.28, w * 0.36, h * 0.5);
    words(x, '4', [w * 0.34, h * 0.3, w * 0.3, h * 0.48], '#1d1d20');
    x.strokeStyle = '#c02a22';
    x.lineWidth = h * 0.05;
    x.beginPath();
    x.moveTo(w * 0.35, h * 0.74);
    x.lineTo(w * 0.65, h * 0.32);
    x.stroke();
    words(x, '0', [w * 0.7, h * 0.3, w * 0.2, h * 0.44], '#ff6a5a', '"Comic Sans MS", cursive');
    words(x, 'RECORD: 11', [w * 0.2, h * 0.83, w * 0.6, h * 0.12], '#f0cf7a');
  });
  // ---- the tree, and its price
  k.tube(0x8a2a22, [0.2, 0.16, 0.26], [0.85, 0.13, 11.45], [0, 0, 0], 12);
  for (let i = 0; i < 4; i++)
    k.tube(
      i % 2 ? 0x2f6a3a : 0x28583a,
      [0.02 + 0.03 * (3 - i), 0.44 - i * 0.085, 0.5],
      [0.85, 0.5 + i * 0.29, 11.45],
      [0, i, 0],
      9,
    );
  for (let i = 0; i < 16; i++) {
    const [y, a] = [0.36 + i * 0.07, i * 2.4];
    const r = 0.42 - (y - 0.3) * 0.27;
    lit.add([0xff5040, 0xffd060, 0x60b0ff, 0xff80c0][i % 4]!, 1.4, new THREE.SphereGeometry(0.027, 7, 5), [
      0.85 + Math.cos(a) * r,
      y,
      11.45 + Math.sin(a) * r,
    ]);
  }
  lit.add(0xffe070, 1.8, new THREE.OctahedronGeometry(0.09), [0.85, 1.72, 11.45]);
  // ---- over the street door
  hang([7, 2.6, 11.915], [1.7, 0.3], Math.PI, plate('THANK YOU FOR YOUR MONEY', 0x5a1c1c));
  camera(k, lit, 0.1, 2.75, 11.8, 2.3);
  camera(k, lit, 13.9, 2.75, 7.9, -H);
  const out = k.bake('set:bankLobby');
  out.add(...signs.build().children, lit.build());
  const mat = new THREE.MeshBasicMaterial({ map: sealTexture(), color: 0xd8d2c4, fog: true });
  const m = new THREE.Mesh(seal, mat);
  m.position.set(7, 0.0095, 10.1);
  out.add(m);
  return out;
}

/** The floor seal by the door: a coin with a hand in it. Read by someone walking in. */
function sealTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!;
  x.fillStyle = css(GREEN);
  x.fillRect(0, 0, 512, 512);
  x.translate(256, 256);
  x.strokeStyle = x.fillStyle = '#e8c56a';
  x.lineWidth = 8;
  for (const r of [246, 168]) {
    x.beginPath();
    x.arc(0, 0, r, 0, Math.PI * 2);
    x.stroke();
  }
  x.font = `900 44px ${SERIF}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  const ring = (text: string, start: number, way: 1 | -1) => {
    const step = 0.176;
    [...text].forEach((ch, i) => {
      x.save();
      x.rotate(start + way * (i - (text.length - 1) / 2) * step);
      x.translate(0, -way * 207);
      x.fillText(ch, 0, 0);
      x.restore();
    });
  };
  ring('PETTY CASH', 0, 1);
  ring('EST. RECENTLY', 0, -1);
  x.font = `900 210px ${SERIF}`;
  x.fillText('¢', 0, 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Where the four windows are, along the counter. */
const WINDOWS = [1.3, 3.7, 6.1, 8.4] as const;

/** The counter and the four windows over it, the wall behind them, and the loan desk. */
function tellers(): THREE.Group {
  const k = new PartKit();
  const lit = new Glow();
  const signs = new Signs();
  const [L, R] = [0.06, 9.62];
  const len = R - L;
  const mid = (L + R) / 2;
  const at = (x: number, y: number, z: number): V3 => [x, y, z];
  k.box(GREEN, [len, 0.12, 0.6], at(mid, 0.06, 6.4));
  k.box(WALNUT, [len, 0.76, 0.56], at(mid, 0.48, 6.4));
  k.box(BRASS, [len, 0.018, 0.6], at(mid, 0.845, 6.4));
  k.box(MARBLE, [len + 0.08, 0.06, 0.74], at(mid, 0.89, 6.42));
  k.box(VEIN, [len + 0.082, 0.012, 0.742], at(mid, 0.885, 6.42));
  const n = 13;
  for (let i = 0; i < n; i++) {
    const x = L + ((i + 0.5) * len) / n;
    k.box(DARKWOOD, [len / n - 0.1, 0.56, 0.012], at(x, 0.48, 6.685));
    k.box(PANEL, [len / n - 0.18, 0.48, 0.03], at(x, 0.48, 6.69));
    k.box(BRASS, [0.1, 0.1, 0.02], at(x, 0.48, 6.704), [0, 0, H / 2]);
  }
  k.box(PANEL, [0.03, 0.5, 0.4], at(R + 0.005, 0.48, 6.4));
  // A brass foot rail.
  k.tube(BRASS, [0.018, 0.018, len - 0.2], at(mid, 0.2, 6.8), [0, 0, H], 8);
  for (let i = 0; i <= 6; i++)
    k.box(BRASS, [0.03, 0.03, 0.12], at(L + 0.2 + ((len - 0.4) * i) / 6, 0.2, 6.75));
  // The canopy on its posts, and the fins between windows.
  for (const x of [L + 0.05, 2.5, 4.9, 7.25, R - 0.05]) {
    k.box(WALNUT, [0.05, 0.36, 0.5], at(x, 1.1, 6.38));
    k.box(BRASS, [0.06, 0.02, 0.51], at(x, 1.285, 6.38));
    k.tube(BRASS, [0.02, 0.02, 1.25], at(x, 1.9, 6.58), [0, 0, 0], 8);
    k.add(paint(BRASS), new THREE.SphereGeometry(0.036, 8, 6), at(x, 1.32, 6.58));
  }
  k.box(WALNUT, [len + 0.1, 0.42, 0.34], at(mid, 2.72, 6.5));
  k.box(BRASS, [len + 0.12, 0.025, 0.37], at(mid, 2.52, 6.5));
  k.box(BRASS, [len + 0.12, 0.025, 0.37], at(mid, 2.92, 6.5));
  k.box(DARKWOOD, [len + 0.18, 0.07, 0.42], at(mid, 2.965, 6.5));
  signs.put([mid, 2.72, 6.676], [6.4, 0.32], 0, plate('PETTY CASH CREDIT UNION', WALNUT), 200);
  // Lamps under the canopy.
  WINDOWS.forEach((x, i) => {
    k.tube(BRASS, [0.03, 0.09, 0.07], at(x, 2.48, 6.5), [0, 0, 0], 12);
    lit.add(0xffe2a0, 1.6, new THREE.SphereGeometry(0.06, 10, 6), at(x, 2.435, 6.5));
    const [label, back] = (
      [
        ['1: CLOSED', 0x5a1c1c],
        ['2: CLOSED', 0x5a1c1c],
        ['3: ON BREAK\nSINCE MAY', 0x5a1c1c],
        ['4: OPEN\n(SORRY)', 0x1c4a2c],
      ] as const
    )[i]!;
    for (const s of [-1, 1]) k.tube(BRASS, [0.006, 0.006, 0.14], at(x + s * 0.24, 2.44, 6.62), [0, 0, 0], 5);
    k.box(BRASS, [0.66, 0.26, 0.02], at(x, 2.26, 6.62));
    signs.put([x, 2.26, 6.632], [0.62, 0.22], 0, plate(label, back, 0xffe9b0), 300);
    // What is on the counter: a screen with its back to you, keys, a tray, a stamp, a pen on a chain.
    k.box(BLACK, [0.4, 0.27, 0.03], at(x + 0.62, 1.17, 6.3), [-0.12, 0.35, 0]);
    k.tube(IRON, [0.02, 0.025, 0.14], at(x + 0.62, 0.99, 6.28), [0, 0, 0], 8);
    k.box(IRON, [0.2, 0.015, 0.15], at(x + 0.62, 0.928, 6.28));
    k.box(0xd8d4c8, [0.34, 0.02, 0.12], at(x + 0.12, 0.93, 6.17));
    k.box(STEEL, [0.34, 0.012, 0.2], at(x, 0.926, 6.6));
    k.box(IRON, [0.3, 0.014, 0.16], at(x, 0.927, 6.6));
    k.tube(BRASS, [0.03, 0.04, 0.03], at(x - 0.42, 0.935, 6.66), [0, 0, 0], 10);
    for (let j = 0; j < 7; j++)
      k.add(
        paint(STEEL),
        new THREE.SphereGeometry(0.008, 5, 4),
        at(x - 0.4 + j * 0.02, 0.93, 6.66 + Math.sin(j * 0.6) * 0.04),
      );
    k.tube(BLACK, [0.009, 0.006, 0.15], at(x - 0.2, 0.93, 6.69), [0, 0.2, H], 6);
    // Coin rolls by one, a bowl of sweets by another, a counting machine, a bell.
    if (i % 2 === 0)
      for (let j = 0; j < 7; j++)
        k.tube(
          [0xb06a3a, 0x9ab0c0, 0x6a9a6a][j % 3]!,
          [0.024, 0.024, 0.09],
          at(x - 0.75 + (j % 4) * 0.055 + (j > 3 ? 0.027 : 0), 0.945 + (j > 3 ? 0.045 : 0), 6.42),
          [H, 0, 0],
          8,
        );
    else {
      k.add(
        paint(0x9ac0d0),
        new THREE.SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, H, H).scale(1, 0.8, 1),
        at(x - 0.7, 1.0, 6.5),
      );
      for (let j = 0; j < 12; j++)
        k.add(
          paint([0xd83a3a, 0x3aa05a, 0xe0c040, 0x9050c0][j % 4]!),
          new THREE.SphereGeometry(0.02, 6, 5),
          at(x - 0.7 + 0.06 * Math.cos(j * 2.4), 1.0 + (j % 3) * 0.012, 6.5 + 0.06 * Math.sin(j * 2.4)),
        );
    }
  });
  k.add(paint(BRASS), new THREE.SphereGeometry(0.05, 12, 6, 0, Math.PI * 2, 0, H), at(8.0, 0.93, 6.62));
  // ---- the wall behind: tall panelling, cabinets, clocks, and the founder
  panelling(k, [0.06, 0, 3.06], 3.56, 2.2, 0);
  panelling(k, [6.42, 0, 3.06], 4.56, 2.2, 0);
  panelling(k, [12.02, 0, 3.06], 1.92, 1.05, 0);
  for (let i = 0; i < 4; i++) {
    const x = 0.55 + i * 0.75;
    k.box(WALNUT, [0.74, 0.84, 0.42], at(x, 0.42, 3.3));
    for (const y of [0.2, 0.44, 0.68]) {
      k.box(PANEL, [0.64, 0.2, 0.02], at(x, y, 3.515));
      k.box(BRASS, [0.14, 0.025, 0.03], at(x, y + 0.02, 3.53));
    }
  }
  k.box(MARBLE, [3.04, 0.04, 0.46], at(1.67, 0.86, 3.31));
  // A counting machine, a stack of ledgers, a printer with a jam in it.
  k.box(0xd8d4c8, [0.44, 0.2, 0.34], at(0.55, 0.98, 3.3));
  k.box(WHITE, [0.24, 0.16, 0.01], at(0.55, 1.13, 3.34), [0.5, 0, 0.2]);
  k.box(IRON, [0.3, 0.26, 0.28], at(1.45, 1.01, 3.3));
  k.box(0x7fa36a, [0.16, 0.05, 0.07], at(1.45, 1.165, 3.32));
  for (let i = 0; i < 5; i++)
    k.box(
      [0x8a2a22, GREEN, 0x1c3a6a, 0x6a4a1c, 0x3a2a4a][i]!,
      [0.32 - (i % 2) * 0.03, 0.05, 0.24],
      at(2.35, 0.905 + i * 0.051, 3.3),
      [0, 0.1 * ((i % 3) - 1), 0],
    );
  for (let i = 0; i < 3; i++) {
    const x = 9.05 + i * 0.52;
    k.box(0x6c706a, [0.5, 1.3, 0.5], at(x, 0.65, 3.35));
    for (let j = 0; j < 4; j++) {
      k.box(0x868a82, [0.44, 0.27, 0.02], at(x, 0.2 + j * 0.31, 3.605));
      k.box(BRASS, [0.12, 0.02, 0.03], at(x, 0.24 + j * 0.31, 3.62));
    }
  }
  k.box(PANEL, [0.4, 0.26, 0.3], at(9.1, 1.43, 3.33));
  k.box(WHITE, [0.34, 0.06, 0.24], at(9.1, 1.58, 3.33), [0, 0.2, 0]);
  const clocks = [
    ['HERE', 4, 47],
    ['ALSO HERE', 4, 47],
    ['CAYMAN\nISLANDS', 5, 47],
  ] as const;
  clocks.forEach(([place, h, m], i) => {
    const x = 7.5 + i * 0.75;
    k.tube(BRASS, [0.2, 0.2, 0.05], at(x, 2.62, 3.1), [H, 0, 0], 24);
    signs.put([x, 2.62, 3.131], [0.24, 0.24], 0, dial(h, m), 300);
    signs.put([x, 2.33, 3.12], [0.5, 0.15], 0, plate(place), 300);
  });
  for (const [x, w, draw] of [
    [0.85, 0.7, founder],
    [2.55, 1.2, notice('IF THIS IS A ROBBERY', 'TAKE A NUMBER', 0x8a2a22)],
  ] as const) {
    frame(k, [x, 2.68, 3.11], [w, 0.72], 0);
    signs.put([x, 2.68, 3.112], [w, 0.72], 0, draw, 300);
  }
  // ---- the loan desk
  const [dx, dz] = [12.3, 5.2];
  k.box(DARKWOOD, [1.5, 0.06, 0.8], at(dx, 0.03, dz));
  for (const s of [-1, 1]) {
    k.box(WALNUT, [0.4, 0.68, 0.74], at(dx + s * 0.52, 0.37, dz));
    for (const y of [0.2, 0.42, 0.62]) k.box(PANEL, [0.32, 0.18, 0.02], at(dx + s * 0.52, y, dz - 0.38));
  }
  k.box(WALNUT, [0.7, 0.5, 0.05], at(dx, 0.45, dz + 0.32));
  k.box(PANEL, [1.36, 0.46, 0.02], at(dx, 0.42, dz + 0.385));
  k.box(DARKWOOD, [1.6, 0.05, 0.86], at(dx, 0.735, dz));
  k.box(GREEN, [0.7, 0.008, 0.45], at(dx, 0.764, dz - 0.1));
  k.box(BLACK, [0.42, 0.28, 0.03], at(dx - 0.5, 1.0, dz), [0, -0.5, 0]);
  k.tube(IRON, [0.02, 0.025, 0.12], at(dx - 0.5, 0.82, dz), [0, 0, 0], 8);
  k.tube(BRASS, [0.07, 0.08, 0.02], at(dx + 0.6, 0.77, dz), [0, 0, 0], 12);
  k.tube(BRASS, [0.01, 0.01, 0.28], at(dx + 0.6, 0.91, dz), [0, 0, 0], 6);
  k.add(
    paint(0x2f6a4a, 0.5),
    new THREE.CylinderGeometry(0.06, 0.07, 0.26, 12).rotateZ(H),
    at(dx + 0.6, 1.06, dz),
  );
  for (let i = 0; i < 6; i++)
    k.box(WHITE, [0.22, 0.012, 0.3], at(dx + 0.25, 0.77 + i * 0.013, dz - 0.05), [0, (i % 3) * 0.12, 0]);
  k.box(0xc02a22, [0.13, 0.002, 0.04], at(dx + 0.25, 0.8425, dz - 0.03), [0, 0.5, 0]);
  k.tube(DARKWOOD, [0.025, 0.03, 0.09], at(dx + 0.02, 0.81, dz + 0.1), [0, 0, 0], 10);
  k.box(BRASS, [0.46, 0.13, 0.02], at(dx, 0.83, dz + 0.36), [-0.2, 0, 0]);
  signs.put([dx, 0.834, dz + 0.374], [0.44, 0.11], 0, plate('LOANS (NO)', DARKWOOD), 400);
  frame(k, [12.98, 2.3, 3.11], [1.5, 0.5], 0);
  signs.put(
    [12.98, 2.3, 3.112],
    [1.5, 0.5],
    0,
    notice('LOANS (NO)', 'ASK US HOW. WE WILL ALSO SAY NO.', GREEN),
  );
  plant(k, 13.45, 3.6, 1.2);
  camera(k, lit, 10.4, 2.8, 3.1, 0.3);
  const out = k.bake('set:bankTellers');
  out.add(...signs.build().children, lit.build());
  return out;
}

/** A portrait in oils of somebody who looks like he charges for it. */
function founder(x: Pen, w: number, h: number): void {
  x.fillStyle = '#3a2a20';
  x.fillRect(0, 0, w, h);
  const blob = (color: string, cx: number, cy: number, rx: number, ry: number) => {
    x.fillStyle = color;
    x.beginPath();
    x.ellipse(cx * w, cy * h, rx * w, ry * h, 0, 0, Math.PI * 2);
    x.fill();
  };
  blob('#22262e', 0.5, 0.86, 0.36, 0.24);
  blob('#e9e2d2', 0.5, 0.7, 0.1, 0.12);
  blob('#d8a080', 0.5, 0.42, 0.18, 0.23);
  blob('#e6e0d2', 0.32, 0.4, 0.05, 0.12);
  blob('#e6e0d2', 0.68, 0.4, 0.05, 0.12);
  blob('#e6e0d2', 0.5, 0.53, 0.13, 0.035);
  blob('#1d1d20', 0.43, 0.39, 0.02, 0.018);
  blob('#1d1d20', 0.57, 0.39, 0.02, 0.018);
  x.strokeStyle = '#d8b050';
  x.lineWidth = w * 0.012;
  x.beginPath();
  x.arc(0.57 * w, 0.39 * h, 0.055 * w, 0, Math.PI * 2);
  x.stroke();
  words(x, 'OUR FOUNDER (AT LARGE)', [w * 0.05, h * 0.88, w * 0.9, h * 0.1], '#f0cf7a', SERIF);
}

/** The back office: lockers, the board, the water cooler, and the money that is not in the safe. */
function office(): THREE.Group {
  const k = new PartKit();
  const signs = new Signs();
  for (let i = 0; i < 5; i++) {
    const x = 1.55 + i * 0.4;
    k.box(0x4a6a78, [0.38, 1.7, 0.4], [x, 0.85, 2.7]);
    k.box(0x5d8292, [0.33, 1.6, 0.02], [x, 0.86, 2.49], [0, i === 3 ? 0.5 : 0, 0]);
    for (const y of [1.4, 1.46, 1.52]) k.box(0x32505c, [0.18, 0.012, 0.012], [x, y, 2.478]);
  }
  k.tube(WHITE, [0.17, 0.17, 0.95], [9.4, 0.475, 0.4], [0, 0, 0], 14);
  k.add(paint(0x8ac0dc, 0.4), new THREE.CylinderGeometry(0.15, 0.13, 0.4, 14), [9.4, 1.16, 0.4]);
  k.box(0x8a939c, [0.6, 0.72, 0.5], [6.7, 0.36, 0.42]);
  k.box(0xd8d4c8, [0.52, 0.22, 0.42], [6.7, 0.83, 0.42]);
  k.box(WHITE, [0.22, 0.004, 0.2], [6.7, 0.88, 0.7], [0.2, 0, 0]);
  for (let i = 0; i < 5; i++)
    k.box(
      0xb08a58,
      [0.42, 0.3, 0.34],
      [10.0 + (i % 3) * 0.46 - (i > 2 ? -0.2 : 0), 0.15 + (i > 2 ? 0.3 : 0), 0.32],
      [0, (i - 2) * 0.05, 0],
    );
  frame(k, [5.7, 1.75, 2.9], [1.4, 0.8], Math.PI, WALNUT);
  signs.put([5.7, 1.75, 2.898], [1.4, 0.8], Math.PI, (x, w, h) => {
    x.fillStyle = '#b98a58';
    x.fillRect(0, 0, w, h);
    const note = (l: number, t: number, nw: number, nh: number, c: string, s: string) => {
      x.fillStyle = c;
      x.fillRect(l * w, t * h, nw * w, nh * h);
      words(x, s, [(l + 0.015) * w, (t + 0.04) * h, (nw - 0.03) * w, (nh - 0.08) * h], '#1d1d20');
    };
    note(0.05, 0.08, 0.38, 0.36, '#f2efe6', 'EMPLOYEE OF THE MONTH\n(POSITION OPEN)');
    note(0.5, 0.1, 0.42, 0.3, '#f4eea0', 'SAFE CODE IS NOT\nON THIS BOARD');
    note(0.1, 0.54, 0.34, 0.36, '#f0c0c0', 'GLENN DOES NOT\nWORK HERE NOW');
    note(0.54, 0.5, 0.36, 0.4, '#c8e0f0', 'WHOEVER ATE MY\nLUNCH: IT WAS OLD');
  });
  const out = k.bake('set:bankOffice');
  out.add(...signs.build().children);
  return out;
}

/** The street side: half columns and the brass plate by the door. */
function front(): THREE.Group {
  const k = new PartKit();
  const signs = new Signs();
  for (const x of [0.45, 5.45, 8.55, 13.55]) column(k, x, 12.28, 2.75, 0.17);
  k.box(MARBLE, [13.6, 0.2, 0.42], [7, 2.8, 12.26]);
  k.box(BRASS, [13.62, 0.025, 0.44], [7, 2.7, 12.26]);
  k.box(GREEN, [1.9, 0.02, 0.9], [7, 0.02, 12.65]);
  const wreath = new THREE.TorusGeometry(0.17, 0.05, 6, 16);
  for (const x of [5.45, 8.55]) {
    k.add(paint(0x2f6a3a), wreath.clone(), [x, 1.9, 12.49]);
    k.box(0xc02a22, [0.13, 0.07, 0.03], [x, 1.74, 12.54]);
  }
  k.box(BRASS, [0.66, 0.5, 0.03], [8.02, 1.5, 12.09]);
  signs.put([8.02, 1.5, 12.108], [0.6, 0.44], 0, plate('HOURS\n10 TO 2\nCLOSED 11 TO 1'), 400);
  const out = k.bake('set:bankFront');
  out.add(...signs.build().children);
  return out;
}

/** Which bars of a clock digit are lit: top, upper left, upper right, middle, lower left, lower right, bottom. */
const DIGITS = [
  '1110111',
  '0010010',
  '1011101',
  '1011011',
  '0111010',
  '1101011',
  '1101111',
  '1010010',
  '1111111',
  '1111011',
];
const BARS: readonly [number, number, boolean][] = [
  [0, 0.05, true],
  [-0.026, 0.026, false],
  [0.026, 0.026, false],
  [0, 0, true],
  [-0.026, -0.026, false],
  [0.026, -0.026, false],
  [0, -0.05, true],
];

/** A red clock, `m:ss`, that is only redrawn when the second changes. */
function clock(): { group: THREE.Group; show(s: number): void } {
  const group = new THREE.Group();
  // Every bar that is lit is one box of a single draw.
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 0.006), shine(0xff3b28, 2.4), 23);
  bars.castShadow = bars.receiveShadow = false;
  bars.frustumCulled = false;
  group.add(bars);
  const m4 = new THREE.Matrix4();
  let was = -1;
  return {
    group,
    show(s) {
      const n = Math.max(0, Math.min(599, Math.ceil(s)));
      if (n === was) return;
      was = n;
      let i = 0;
      const put = (x: number, y: number, w: number, h: number) =>
        bars.setMatrixAt(i++, m4.makeScale(w, h, 1).setPosition(x, y, 0));
      for (const y of [-0.022, 0.022]) put(-0.04, y, 0.012, 0.012);
      [Math.floor(n / 60), Math.floor((n % 60) / 10), n % 10].forEach((d, k) =>
        BARS.forEach(([bx, by, across], b) => {
          if (DIGITS[d]![b] === '1')
            put([-0.105, 0.03, 0.115][k]! + bx, by, across ? 0.044 : 0.011, across ? 0.011 : 0.044);
        }),
      );
      bars.count = i;
      bars.instanceMatrix.needsUpdate = true;
    },
  };
}

const HOLE = 0.94;
const MIDDLE = 1.3;
const DEEP = 0.8;

/** The walk-in vault's front: marble, a steel ring, and through it what the fuss was about. */
function vaultWall(): THREE.Group {
  const k = new PartKit();
  const face = new THREE.Shape([
    new THREE.Vector2(-1.36, 0),
    new THREE.Vector2(1.36, 0),
    new THREE.Vector2(1.36, 3.02),
    new THREE.Vector2(-1.36, 3.02),
  ]);
  face.holes.push(new THREE.Path().absarc(0, MIDDLE, HOLE, 0, Math.PI * 2, true));
  k.add(
    paint(MARBLE),
    new THREE.ExtrudeGeometry(face, { depth: DEEP, bevelEnabled: false, curveSegments: 28 }),
    [0, 0, 0],
  );
  for (const s of [-1, 1]) {
    k.box(GREEN, [0.2, 2.6, 0.05], [s * 1.24, 1.32, DEEP + 0.02]);
    k.box(BRASS, [0.24, 0.05, 0.08], [s * 1.24, 2.64, DEEP + 0.03]);
    k.box(BRASS, [0.24, 0.05, 0.08], [s * 1.24, 0.14, DEEP + 0.03]);
  }
  k.box(GREEN, [2.76, 0.12, DEEP + 0.06], [0, 0.06, DEEP / 2 + 0.02]);
  k.box(BRASS, [2.78, 0.04, DEEP + 0.08], [0, 3.02, DEEP / 2 + 0.03]);
  // The ring and its bolts.
  k.add(paint(STEEL), new THREE.TorusGeometry(HOLE + 0.07, 0.075, 8, 44).scale(1, 1, 0.9), [
    0,
    MIDDLE,
    DEEP + 0.01,
  ]);
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2;
    k.tube(
      BRASS,
      [0.02, 0.02, 0.04],
      [Math.cos(a) * (HOLE + 0.07), MIDDLE + Math.sin(a) * (HOLE + 0.07), DEEP + 0.08],
      [H, 0, 0],
      8,
    );
  }
  // Inside: a steel drum, a wall of deposit boxes, one shelf.
  k.add(paint(0x72726f), inward(new THREE.CylinderGeometry(HOLE, HOLE, DEEP, 40, 1, true).rotateX(H)), [
    0,
    MIDDLE,
    DEEP / 2,
  ]);
  k.box(0x52524f, [1.9, 1.9, 0.02], [0, MIDDLE, 0.03]);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 9; j++) {
      const [x, y] = [-0.77 + i * 0.22, MIDDLE - 0.8 + j * 0.2];
      if (Math.hypot(x, y - MIDDLE) > HOLE - 0.02) continue;
      // Two of them are open, and empty.
      const open = (i * 5 + j * 3) % 23 === 7;
      k.box(open ? BLACK : 0xb0b0ad, [0.195, 0.175, 0.02], [x, y, 0.05]);
      if (open) k.box(0xb0b0ad, [0.02, 0.175, 0.17], [x - 0.1, y, 0.13], [0, 0.4, 0]);
      else {
        k.tube(BRASS, [0.016, 0.016, 0.02], [x - 0.04, y, 0.065], [H, 0, 0], 8);
        k.box(IRON, [0.07, 0.03, 0.006], [x + 0.03, y + 0.04, 0.062]);
      }
    }
  k.box(0x646462, [1.55, 0.03, 0.5], [0, 0.82, 0.35]);
  for (let i = 0; i < 6; i++)
    k.tube(
      0xb06a3a,
      [0.032, 0.032, 0.13],
      [-0.42 + (i % 3) * 0.075, 0.87 + Math.floor(i / 3) * 0.058, 0.42],
      [H, 0, 0],
      8,
    );
  // The sandwich, in its bag, with a name on it, and the stapler.
  k.box(0xe9dcb8, [0.24, 0.08, 0.2], [0.05, 0.88, 0.42], [0, 0.3, 0]);
  k.box(0x7fae4a, [0.246, 0.016, 0.206], [0.05, 0.88, 0.42], [0, 0.3, 0]);
  k.box(0xf6f0a0, [0.1, 0.004, 0.08], [0.05, 0.923, 0.42], [0, 0.3, 0]);
  k.box(0xb02a22, [0.2, 0.06, 0.06], [0.42, 0.87, 0.42], [0, -0.4, 0]);
  k.box(BLACK, [0.52, 0.22, 0.05], [0, 2.52, DEEP + 0.03]);
  k.box(BRASS, [0.58, 0.28, 0.03], [0, 2.52, DEEP + 0.02]);
  frame(k, [0, 2.83, DEEP + 0.05], [2.3, 0.26], 0);
  const signs = new Signs().put(
    [0, 2.83, DEEP + 0.052],
    [2.3, 0.26],
    0,
    plate("TIME LOCK: 10 MINUTES. WE CAN'T OPEN IT EITHER."),
    440,
  );
  const out = k.bake('set:bankVault');
  out.add(...signs.build().children);
  const lamp = new Glow().add(0xfff0d0, 1.5, new THREE.BoxGeometry(0.8, 0.02, 0.06), [0, MIDDLE + 0.8, 0.3]);
  out.add(lamp.build());
  return out;
}

export const BANK_ROOM: Record<string, (p: SetParams) => THREE.Group | SetView> = {
  bankLobby: () => lobby(),
  bankTellers: () => tellers(),
  bankOffice: () => office(),
  bankFront: () => front(),
  /**
   * A round vault door in a marble wall, its time lock counting down over it. Stands with its back on a wall.
   * `from` is where the clock starts, in seconds, when a scene sets it to `count`; `open` spins the wheel and
   * swings the door on what is really in there.
   */
  bankVault: (p) => {
    const from = typeof p.from === 'number' ? p.from : 240;
    const group = vaultWall();
    const time = clock();
    time.group.position.set(0, 2.52, DEEP + 0.062);
    time.group.scale.setScalar(1.25);
    group.add(time.group);
    // The door, built round its own middle and hung from the right.
    const d = new PartKit();
    const disc = (hex: number, r: number, deep: number, z: number) =>
      d.tube(hex, [r, r, deep], [0, 0, z], [H, 0, 0], 44);
    disc(STEEL, HOLE - 0.03, 0.3, -0.1);
    disc(STEEL, HOLE + 0.03, 0.1, 0.09);
    disc(IRON, HOLE - 0.08, 0.02, 0.145);
    disc(0xbababa, HOLE - 0.13, 0.03, 0.15);
    disc(IRON, 0.46, 0.02, 0.17);
    disc(STEEL, 0.42, 0.05, 0.18);
    const ring = (r: number, t: number, z: number) =>
      d.add(paint(BRASS), new THREE.TorusGeometry(r, t, 6, 40), [0, 0, z]);
    ring(HOLE - 0.13, 0.014, 0.165);
    ring(0.46, 0.014, 0.185);
    for (let i = 0; i < 12; i++) {
      const a = ((i + 0.5) / 12) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      // Rivets on its face, bars out from the middle, and the bolts that go into the wall.
      d.add(paint(BRASS), new THREE.SphereGeometry(0.026, 8, 6), [c * 0.72, s * 0.72, 0.17]);
      if (i % 2) d.box(STEEL, [0.26, 0.05, 0.03], [c * 0.6, s * 0.6, 0.175], [0, 0, a]);
      d.tube(0xd8d8d6, [0.04, 0.04, 0.16], [c * (HOLE - 0.04), s * (HOLE - 0.04), -0.14], [0, 0, a - H], 10);
    }
    d.tube(BLACK, [0.07, 0.07, 0.05], [-0.3, 0.0, 0.215], [H, 0, 0], 16);
    d.tube(BRASS, [0.03, 0.03, 0.07], [-0.3, 0.0, 0.225], [H, 0, 0], 10);
    for (const y of [-0.36, 0.36]) d.box(IRON, [0.5, 0.13, 0.08], [HOLE - 0.12, y, 0.17]);
    d.tube(IRON, [0.055, 0.055, 1.0], [HOLE + 0.12, 0, 0.14], [0, 0, 0], 12);
    // Its back, seen once it is open: the plate, the bars that drive the bolts, and the gears between them.
    disc(IRON, HOLE - 0.12, 0.02, -0.255);
    disc(0xb8b8b4, HOLE - 0.2, 0.02, -0.265);
    disc(BRASS, 0.2, 0.05, -0.29);
    disc(IRON, 0.1, 0.05, -0.32);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      d.box(IRON, [0.5, 0.07, 0.04], [c * 0.46, s * 0.46, -0.29], [0, 0, a]);
      d.tube(BRASS, [0.075, 0.075, 0.03], [c * 0.3, s * 0.3, -0.32], [H, 0, 0], 14);
      d.box(BRASS, [0.12, 0.1, 0.05], [c * 0.62, s * 0.62, -0.3], [0, 0, a]);
    }
    const leaf = d.bake('set:bankVault:door');
    leaf.position.x = -(HOLE + 0.12);
    const w = new PartKit();
    w.add(paint(BRASS), new THREE.TorusGeometry(0.25, 0.022, 8, 28), [0, 0, 0]);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      w.tube(BRASS, [0.016, 0.016, 0.34], [Math.sin(a) * 0.17, Math.cos(a) * 0.17, 0], [0, 0, -a], 7);
      w.add(paint(BRASS), new THREE.SphereGeometry(0.034, 8, 6), [Math.sin(a) * 0.35, Math.cos(a) * 0.35, 0]);
    }
    w.tube(BRASS, [0.06, 0.07, 0.14], [0, 0, -0.04], [H, 0, 0], 14);
    const wheel = w.bake('set:bankVault:wheel');
    wheel.position.z = 0.29;
    leaf.add(wheel);
    const door = new THREE.Group();
    door.position.set(HOLE + 0.12, MIDDLE, DEEP);
    door.add(leaf);
    group.add(door);
    return {
      group,
      update: (set, since) => {
        const open = set === 'open';
        const spin = open ? Math.min(1, since / 0.9) : 0;
        wheel.rotation.z = -spin * spin * (3 - 2 * spin) * 7;
        const u = open ? Math.max(0, Math.min(1, (since - 0.8) / 2.2)) : 0;
        door.rotation.y = 2.45 * u * u * (3 - 2 * u);
        time.show(open ? 0 : set === 'count' ? Math.max(1, from - since) : from);
      },
    };
  },
};
