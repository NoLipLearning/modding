import * as THREE from 'three';
import { SEGMENT_BY_NAME, type Variant } from './sculpt/anatomy';

/**
 * A knitted ski mask (Eric, Dec 24). It is not one size: it is drawn over the very head it is on, nose, ears
 * and jowls included, so it fits men, women and old people alike and bends with their face. The eyes and
 * the mouth show through real holes. All in the neck joint's own space, where the drawn face has its
 * eyes at (±0.061, 0.186) and its mouth at y 0.072 (faceKit.ts).
 */
const AROUND = 76;
const DOWN = 46;
const THICK = 0.0085;
/** Where the lines of sight start: the middle of the head. */
const MIDDLE = 0.17;

/** Middle, half width, half height and tilt of a hole. */
type Hole = readonly [x: number, y: number, w: number, h: number, tilt: number];
export const MASK_CUTS = {
  /** Shop bought: two eyes and a mouth. */
  three: [
    [-0.06, 0.187, 0.042, 0.032, 0],
    [0.06, 0.187, 0.042, 0.032, 0],
    [0, 0.063, 0.054, 0.026, 0],
  ],
  /** One wide slit, no mouth. */
  slit: [
    [0, 0.188, 0.112, 0.036, 0],
  ],
  /** Home made, cut with the mask on. */
  crooked: [
    [-0.061, 0.179, 0.036, 0.03, 0.3],
    [0.06, 0.194, 0.05, 0.039, -0.25],
    [0.01, 0.062, 0.05, 0.029, 0.2],
  ],
} satisfies Record<string, readonly Hole[]>;
export type MaskCut = keyof typeof MASK_CUTS;

/** How far out along a hole's own axes a spot is: under 1 is in the hole. */
const inHole = ([hx, hy, w, h, tilt]: Hole, x: number, y: number): [number, number, number] => {
  const [c, s] = [Math.cos(tilt), Math.sin(tilt)];
  const u = ((x - hx) * c + (y - hy) * s) / w;
  const v = (-(x - hx) * s + (y - hy) * c) / h;
  return [(Math.abs(u) ** 2.5 + Math.abs(v) ** 2.5) ** 0.4, u, v];
};

export function skiMaskGeometry(of: Variant, cut: MaskCut): { knit: THREE.BufferGeometry; rims: THREE.BufferGeometry[] } {
  const seg = SEGMENT_BY_NAME.get('neck')!;
  const bare: Variant = { ...of, beard: false, stache: false };
  delete bare.under;
  delete bare.big;
  /** The spot on the outside of the cloth, looking from the middle of the head. */
  const skin = (dir: THREE.Vector3): THREE.Vector3 => {
    let r = 0.05;
    for (let i = 0; i < 60; i++) {
      const d = seg.sample(dir.x * r, MIDDLE + dir.y * r, 0.01 + dir.z * r, bare) - THICK;
      if (d > -0.0004) break;
      r += Math.max(0.001, -d * 0.7);
    }
    return new THREE.Vector3(dir.x * r, MIDDLE + dir.y * r, 0.01 + dir.z * r);
  };
  /** The spot of the front of the face at this x and y. */
  const front = (x: number, y: number, out = 0): THREE.Vector3 => {
    let z = 0.24;
    for (let i = 0; i < 60; i++) {
      const d = seg.sample(x, y, z, bare) - THICK - out;
      if (d < 0.0004) break;
      z -= Math.max(0.0008, d * 0.7);
    }
    return new THREE.Vector3(x, y, z);
  };
  const holes: readonly Hole[] = MASK_CUTS[cut];
  const spots: THREE.Vector3[] = [];
  const open: boolean[] = [];
  const dir = new THREE.Vector3();
  for (let j = 0; j <= DOWN; j++) {
    // From the crown to under the chin and the nape.
    const up = Math.PI / 2 - (j / DOWN) * (Math.PI / 2 + 1.12);
    for (let i = 0; i < AROUND; i++) {
      const a = (i / AROUND) * Math.PI * 2;
      let p = skin(dir.set(Math.sin(a) * Math.cos(up), Math.sin(up), Math.cos(a) * Math.cos(up)));
      let gone = false;
      if (p.z > 0.05)
        for (const h of holes) {
          const [d, u, v] = inHole(h, p.x, p.y);
          if (d >= 1.35) continue;
          gone = d < 1;
          // Near the edge the cloth is pulled onto it, so the hole is round and not a staircase.
          if (d > 0.72) {
            const [c, s] = [Math.cos(h[4]), Math.sin(h[4])];
            const [uu, vv] = [(u / d) * h[2], (v / d) * h[3]];
            if (d < 1.16) p = front(h[0] + uu * c - vv * s, h[1] + uu * s + vv * c);
            gone = d < 0.86;
          }
        }
      spots.push(p);
      open.push(gone);
    }
  }
  const pos: number[] = [];
  const shade: number[] = [];
  const index: number[] = [];
  spots.forEach((p, n) => {
    pos.push(p.x, p.y, p.z);
    // Ribs up and down, and a turned hem at the neck.
    const j = Math.floor(n / AROUND);
    shade.push(...new Array<number>(3).fill(j > DOWN - 3 ? 0.7 : n % 2 ? 1 : 0.84));
  });
  for (let j = 0; j < DOWN; j++)
    for (let i = 0; i < AROUND; i++) {
      const a = j * AROUND + i;
      const b = j * AROUND + ((i + 1) % AROUND);
      const [c, d] = [a + AROUND, b + AROUND];
      if (!(open[a] || open[c] || open[b])) index.push(a, c, b);
      if (!(open[b] || open[c] || open[d])) index.push(b, c, d);
    }
  const knit = new THREE.BufferGeometry();
  knit.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  knit.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
  knit.setIndex(index);
  knit.computeVertexNormals();
  const rims = holes.map((h) => {
    const [c, s] = [Math.cos(h[4]), Math.sin(h[4])];
    const line: THREE.Vector3[] = [];
    for (let i = 0; i < 28; i++) {
      const a = (i / 28) * Math.PI * 2;
      const [x, y] = [Math.cos(a), Math.sin(a)];
      const k = (Math.abs(x) ** 2.5 + Math.abs(y) ** 2.5) ** -0.4;
      const [u, v] = [x * k * h[2], y * k * h[3]];
      line.push(front(h[0] + u * c - v * s, h[1] + u * s + v * c, -0.002));
    }
    const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line, true), 56, 0.0075, 6, true);
    const n = g.getAttribute('position').count;
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
    return g;
  });
  return { knit, rims };
}
