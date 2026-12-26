import * as THREE from 'three';
import { levelGeometry, loadLevel, type Level } from '@ci/shared';
import stationJson from '../../../../content/levels/station-lobby.json';
import { litLevel } from './timeOfDay';
import { toonUnique } from './style';
import { css, fill, H, HAND, HEAVY, PLAIN, paper, selfLit, wob, words, type Draw, type Station, type V3 } from './stationKit'; // prettier-ignore

/** The things the police station is full of, each standing at the origin and facing +z. */
export const OAK = 0x9a683c;
export const DARK = 0x5e3b22;
export const TEAL = 0x2f7f86;
export const GOLD = 0xe8b84a;
export const PINK = 0xe05a92;
export const STEEL = 0x8b96a2;
export const IRON = 0x3a3f4a;
export const BLACK = 0x1b1d24;
export const BEIGE = 0xd8ceb6;
export const WHITE = 0xf2efe6;
export const NAVY = 0x27304a;

// ---- the rooms themselves: paint on every wall, ceiling, carpet -------------------------------------
let plan: Level | undefined;
const station = (): Level => (plan ??= loadLevel(stationJson));
/** The building's walls: the first five are the ones the weather is on. */
export const stationWalls = () => station().interior!;
const roomAt = (x: number, z: number) =>
  station().interior!.rooms.find((r) =>
    r.areas.some((a) => x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ),
  )?.id;

/** Bands of paint up a wall: [top, colour], from the floor. The three stripes are from when it rented films. */
const STORE: [number, number][] = [
  [0.12, 0x3a4252],
  [0.98, 0x3f8c92],
  [1.05, 0xf0e6cc],
  [2.52, 0xe6dcc2],
  [2.62, TEAL],
  [2.72, PINK],
  [2.82, GOLD],
  [3.2, 0xe6dcc2],
];
const PAINT: Record<string, [number, number][]> = {
  holding: [
    [0.12, 0x4a5452],
    [1.3, 0x7f9c8e],
    [1.36, 0x4a5452],
    [3.2, 0xc4cfc2],
  ],
  evidence: [
    [0.12, 0x3c3450],
    [3.2, 0x7a6a9a],
  ],
  chief: [
    [0.16, DARK],
    [1.0, 0x8a5a34],
    [1.07, DARK],
    [3.2, 0x5f8a6a],
  ],
};
const CUTS_X = [-8, 0, 10, 17, 17.6, 20, 23];
const CUTS_Z = [0, 2.9, 3.2, 4.9, 8.5];

/** Paints the inside of every wall of the named rooms, with a ceiling of tiles and lamps over them. */
export function paintRooms(s: Station, ids: readonly string[]): void {
  for (const p of levelGeometry(station()).pieces) {
    if (p.kind === 'furniture') continue;
    const alongX = p.half.x > p.half.z;
    const [mid, half] = alongX ? [p.center.x, p.half.x] : [p.center.z, p.half.z];
    const cuts = [mid - half, ...(alongX ? CUTS_X : CUTS_Z).filter((c) => c > mid - half && c < mid + half), mid + half]; // prettier-ignore
    for (const side of [1, -1]) {
      const off = side * ((alongX ? p.half.z : p.half.x) + 0.004);
      for (let i = 0; i + 1 < cuts.length; i++) {
        const [a, b] = [cuts[i]!, cuts[i + 1]!];
        const m = (a + b) / 2;
        const id = alongX ? roomAt(m, p.center.z + side * 0.25) : roomAt(p.center.x + side * 0.25, m);
        if (!id || !ids.includes(id) || b - a < 0.02) continue;
        let y0 = p.center.y - p.half.y;
        const end = Math.min(3.2, p.center.y + p.half.y);
        for (const [top, hex] of PAINT[id] ?? STORE) {
          const y1 = Math.min(end, top);
          if (y1 - y0 < 0.001) continue;
          s.add(
            hex,
            new THREE.PlaneGeometry(b - a, y1 - y0),
            alongX ? [m, (y0 + y1) / 2, p.center.z + off] : [p.center.x + off, (y0 + y1) / 2, m],
            [0, alongX ? (side > 0 ? 0 : Math.PI) : side * H, 0],
          );
          y0 = y1;
        }
      }
    }
  }
  for (const r of station().interior!.rooms.filter((q) => ids.includes(q.id)))
    for (const a of r.areas) {
      const [w, d] = [a.maxX - a.minX, a.maxZ - a.minZ];
      const [x, z] = [(a.minX + a.maxX) / 2, (a.minZ + a.maxZ) / 2];
      s.add(0xd9d4c6, new THREE.PlaneGeometry(w, d), [x, 3.192, z], [H, 0, 0]);
      for (let u = Math.ceil(a.minX / 1.2) * 1.2; u < a.maxX; u += 1.2)
        s.add(0xa9a598, new THREE.PlaneGeometry(0.03, d), [u, 3.188, z], [H, 0, 0]);
      for (let u = Math.ceil(a.minZ / 1.2) * 1.2; u < a.maxZ; u += 1.2)
        s.add(0xa9a598, new THREE.PlaneGeometry(w, 0.03), [x, 3.186, u], [H, 0, 0]);
    }
}
/** A ceiling lamp set into the tiles; `dead` is one nobody has changed. */
export function lamp(s: Station, x: number, z: number, along = true, dead = false): void {
  const [w, d] = along ? [1.2, 0.36] : [0.36, 1.2];
  s.box(0xb9bcc0, [w + 0.08, 0.03, d + 0.08], [x, 3.155, z]);
  s.glow(dead ? 0x6a6a62 : 0xfff3d6, dead ? 0.7 : 1.15, new THREE.BoxGeometry(w, 0.02, d), [x, 3.145, z]);
}

/** The carpet the video shop had: navy, with every shape the nineties owned. One tile is 2.4 m. */
export function carpet(areas: readonly (readonly [number, number, number, number])[]): THREE.Mesh {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const x = c.getContext('2d')!;
  fill(x, 512, 512, 0x2b3354);
  const COLORS = ['#3fb0b0', '#d8568e', '#e0b040', '#7a68c0', '#4a5a90'];
  x.lineCap = 'round';
  for (let i = 0; i < 64; i++) {
    const [u, v] = [wob(i, 1) * 512, wob(i, 2) * 512];
    x.strokeStyle = x.fillStyle = COLORS[i % 5]!;
    // Drawn again over each edge, so the pattern runs on from tile to tile.
    for (const du of [-512, 0, 512])
      for (const dv of [-512, 0, 512]) {
        x.save();
        x.translate(u + du, v + dv);
        x.rotate(wob(i, 3) * 6.3);
        x.lineWidth = 5;
        x.beginPath();
        if (i % 4 === 0) {
          x.moveTo(-22, 0);
          for (let k = 1; k < 6; k++) x.lineTo(-22 + k * 9, k % 2 ? -9 : 9);
          x.stroke();
        } else if (i % 4 === 1) {
          x.moveTo(0, -11);
          x.lineTo(11, 9);
          x.lineTo(-11, 9);
          x.fill();
        } else if (i % 4 === 2) {
          x.arc(0, 0, 10, 0, 4.4);
          x.stroke();
        } else {
          x.arc(0, 0, 4, 0, 6.3);
          x.fill();
        }
        x.restore();
      }
  }
  const map = new THREE.CanvasTexture(c);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  const pos: number[] = [];
  const uv: number[] = [];
  for (const [x0, x1, z0, z1] of areas)
    for (const [px, pz] of [
      [x0, z0],
      [x0, z1],
      [x1, z1],
      [x0, z0],
      [x1, z1],
      [x1, z0],
    ] as const) {
      pos.push(px, 0.012, pz);
      uv.push(px / 2.4, -pz / 2.4);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.computeVertexNormals();
  const m = new THREE.Mesh(
    g,
    selfLit(toonUnique({ map, color: 0xffffff, raw: true }), litLevel() >= 1 ? 0.28 : 0.5),
  );
  m.receiveShadow = true;
  return m;
}

// ---- signs -------------------------------------------------------------------------------------------
/** What sort of film stood here: the shop's own boards, never taken down. */
const genreArt =
  (text: string): Draw =>
  (x, w, h) => {
    fill(x, w, h, 0x2b2f7a);
    x.fillStyle = css(PINK);
    x.fillRect(0, h * 0.8, w, h * 0.07);
    x.fillStyle = css(TEAL);
    x.fillRect(0, h * 0.88, w, h * 0.06);
    x.save();
    x.transform(1, 0, -0.16, 1, h * 0.08, 0);
    words(x, text, [w * 0.07 + h * 0.03, h * 0.13, w * 0.86, h * 0.64], '#0c0e2a');
    words(x, text, [w * 0.07, h * 0.1, w * 0.86, h * 0.64], '#ffd23a');
    x.restore();
  };
/** A shop board on two chains, lettered both sides, with the police's own bit of paper taped to it. */
export function genre(
  s: Station,
  text: string,
  at: V3,
  ry: number,
  now?: string,
  w = 1.7,
  both = true,
): void {
  s.put(at, ry, () => {
    const h = 0.4;
    s.box(GOLD, [w + 0.06, h + 0.06, 0.05], [0, -h / 2 - 0.03, 0]);
    for (const x of [-w * 0.4, w * 0.4]) s.rod(STEEL, 0.008, [x, h / 2, 0], [x, 3.19 - at[1], 0], 4);
    s.pic([0, 0, 0.028], [w, h], 0, genreArt(text), 200);
    if (both) s.pic([0, 0, -0.028], [w, h], Math.PI, genreArt(text), 200);
    if (!now) return;
    const pw = 0.17 * Math.max(3, now.length * 0.75);
    for (const f of both ? [0, Math.PI] : [0])
      s.put([0, 0, 0], f, () => {
        s.box(WHITE, [pw, 0.22, 0.006], [0.1, -h / 2 - 0.16, 0.034], [0, 0, 0.03]);
        s.pic([0.1, -h / 2 - 0.05, 0.039], [pw * 0.96, 0.2], 0, paper(now), 260);
        s.box(0xd9cf9a, [0.1, 0.05, 0.004], [0.1, -h / 2 + 0.03, 0.04], [0, 0, 0.1]);
      });
  });
}
/** A bit of paper stuck to a wall, a little crooked. */
export function note(
  s: Station,
  at: V3,
  size: readonly [number, number],
  ry: number,
  text: string,
  ink = 0x22242c,
  hand = false,
  back = 0xf6f3ea,
): void {
  s.pic(at, size, ry, paper(text, ink, hand ? HAND : HEAVY, back), 300);
}

// ---- furniture and clutter ---------------------------------------------------------------------------
/** An old monitor on a table top at height `y`: `screen` is what is on it. */
export function crt(s: Station, [x, y, z]: V3, ry: number, screen: Draw, size = 1): void {
  s.put([x, y, z], ry, () => {
    const k = size;
    s.box(BEIGE, [0.3 * k, 0.05 * k, 0.26 * k], [0, 0, -0.04 * k]);
    s.box(BEIGE, [0.46 * k, 0.4 * k, 0.12 * k], [0, 0.05 * k, 0.1 * k]);
    s.box(0xc6bca4, [0.38 * k, 0.33 * k, 0.26 * k], [0, 0.07 * k, -0.08 * k]);
    s.box(BLACK, [0.38 * k, 0.3 * k, 0.012], [0, 0.11 * k, 0.158 * k]);
    s.pic([0, 0.26 * k, 0.168 * k], [0.35 * k, 0.27 * k], 0, screen, 320);
  });
}
export function keyboard(s: Station, [x, y, z]: V3, ry: number): void {
  s.put([x, y, z], ry, () => {
    s.box(0xcfc5ad, [0.44, 0.025, 0.16], [0, 0, 0]);
    for (let r = 0; r < 3; r++) s.box(WHITE, [0.4, 0.014, 0.034], [0, 0.022, -0.045 + r * 0.045]);
  });
}
export function mug(s: Station, [x, y, z]: V3, hex: number): void {
  s.tube(hex, [0.04, 0.036, 0.095], [x, y, z], [0, 0, 0], 10);
  s.tube(0x3a2214, [0.033, 0.033, 0.004], [x, y + 0.093, z], [0, 0, 0], 10);
  s.box(hex, [0.03, 0.05, 0.014], [x + 0.05, y + 0.022, z]);
}
/** A stack of paper and folders, `n` thick, never square. */
export function stack(s: Station, [x, y, z]: V3, n: number, seed = 0, lean = 0.02): number {
  let top = y;
  for (let i = 0; i < n; i++) {
    const t = 0.018 + 0.03 * wob(i, seed + 1);
    s.box(
      wob(i, seed + 2) < 0.62 ? 0xf1ebda : [0xe0be6a, 0xc98a5a, 0x8fb0c4][i % 3]!,
      [0.3, t, 0.22],
      [x + (wob(i, seed + 3) - 0.5) * lean * 2, top, z + (wob(i, seed + 4) - 0.5) * lean * 2],
      [0, (wob(i, seed + 5) - 0.5) * 0.35, 0],
    );
    top += t;
  }
  return top;
}
/** A row of tapes on a shelf, `len` along x, spines to +z. */
export function tapes(s: Station, [x, y, z]: V3, len: number, seed = 0, full = 0.85): void {
  const COLORS = [0x23262e, 0x8e2f2f, 0x2f5f8e, 0xd8b04a, 0x3f7a52, 0xe6e0d0, 0x6a4a8a, 0x23262e];
  let u = -len / 2;
  for (let i = 0; u < len / 2 - 0.06; i++) {
    // Several of a kind in one box: it costs a sixth of the shapes.
    const w = 0.06 + 0.16 * wob(i, seed);
    if (wob(i, seed + 7) < full)
      s.box(
        COLORS[Math.floor(wob(i, seed + 3) * 8)]!,
        [Math.min(w, len / 2 - u) - 0.008, 0.19 + 0.03 * wob(i, seed + 5), 0.13],
        [x + u + w / 2, y, z],
      );
    u += w;
  }
}
/** An office chair: seat, back, stem and five toes. `coat` hangs over the back. */
export function chair(
  s: Station,
  [x, z]: readonly [number, number],
  ry: number,
  hex = 0x3a4866,
  coat?: number,
): void {
  // prettier-ignore
  s.put([x, 0, z], ry, () => {
    for (let i = 0; i < 5; i++) s.box(BLACK, [0.05, 0.05, 0.27], [Math.sin(i * 1.257) * 0.13, 0.03, Math.cos(i * 1.257) * 0.13], [0, i * 1.257, 0]); // prettier-ignore
    s.tube(STEEL, [0.03, 0.03, 0.34], [0, 0.07, 0]);
    s.box(hex, [0.47, 0.09, 0.46], [0, 0.4, 0]);
    s.box(BLACK, [0.06, 0.3, 0.04], [0, 0.42, -0.24]);
    s.box(hex, [0.43, 0.46, 0.08], [0, 0.6, -0.24], [-0.08, 0, 0]);
    if (coat) {
      s.box(coat, [0.5, 0.5, 0.14], [0, 0.56, -0.25], [-0.08, 0, 0]);
      for (const e of [-1, 1]) s.tube(coat, [0.06, 0.05, 0.42], [e * 0.28, 0.42, -0.26], [0, 0, e * 0.12], 7);
    }
  });
}
/** A steel desk 1.5 by 0.75; the person sits on the +z side. */
export function desk(s: Station): void {
  s.box(OAK, [1.5, 0.05, 0.75], [0, 0.72, 0]);
  s.box(0x66727e, [0.44, 0.7, 0.66], [-0.5, 0.02, 0]);
  for (let i = 0; i < 3; i++) {
    s.box(0x7d8a96, [0.38, 0.19, 0.015], [-0.5, 0.08 + i * 0.21, 0.335]);
    s.box(BLACK, [0.14, 0.02, 0.02], [-0.5, 0.18 + i * 0.21, 0.345]);
  }
  s.box(0x66727e, [0.05, 0.72, 0.66], [0.7, 0, 0]);
  s.box(0x66727e, [1.1, 0.4, 0.03], [0.1, 0.3, -0.33]);
}
/** A filing cabinet, `open` how far its second drawer is out. */
export function cabinet(s: Station, x: number, z: number, hex: number, open = 0): void {
  s.box(hex, [0.5, 1.28, 0.52], [x, 0, z]);
  for (let i = 0; i < 4; i++) {
    const out = i === 2 ? open : 0;
    s.box(0x9aa6b0, [0.44, 0.27, 0.03 + out], [x, 0.05 + i * 0.31, z + 0.265 + out / 2]);
    s.box(BLACK, [0.13, 0.025, 0.02], [x, 0.21 + i * 0.31, z + 0.29 + out]);
    s.box(WHITE, [0.12, 0.05, 0.01], [x, 0.26 + i * 0.31, z + 0.283 + out]);
    if (out) stack(s, [x, 0.98, z + 0.3], 3, x, 0.05);
  }
}
/** A flat pink box of donuts, lid up; `left` donuts in it. */
export function donuts(s: Station, at: V3, ry: number, left: number): void {
  s.put(at, ry, () => {
    s.box(0xf09ac0, [0.44, 0.07, 0.32], [0, 0, 0]);
    s.box(WHITE, [0.4, 0.005, 0.28], [0, 0.07, 0]);
    s.box(0xf09ac0, [0.44, 0.3, 0.015], [0, 0.07, -0.18], [-0.25, 0, 0]);
    for (let i = 0; i < left; i++)
      donut(s, [-0.13 + (i % 3) * 0.13, 0.095, i < 3 ? -0.07 : 0.07], [0xe05a92, 0x6a3a20, 0xf0e2c0][i % 3]!);
  });
}
export function donut(s: Station, at: V3, icing: number): void {
  s.add(0xd09a55, new THREE.TorusGeometry(0.038, 0.022, 6, 10), at, [H, 0, 0]);
  s.add(icing, new THREE.TorusGeometry(0.038, 0.02, 6, 10), [at[0], at[1] + 0.008, at[2]], [H, 0, 0]);
}
/** The yellow tent with a number that stands by a thing that matters. */
export function marker(s: Station, [x, y, z]: V3, n: number, ry = 0): void {
  s.put([x, y, z], ry, () => {
    s.box(0xf2c21a, [0.11, 0.13, 0.008], [0, 0, 0.025], [-0.35, 0, 0]);
    s.box(0xf2c21a, [0.11, 0.13, 0.008], [0, 0, -0.025], [0.35, 0, 0]);
    s.pic([0, 0.068, 0.032], [0.1, 0.11], 0, (c, w, h) => {
      fill(c, w, h, 0xf2c21a);
      words(c, String(n), [0, 0, w, h], '#15161a');
    }, 400, -0.35); // prettier-ignore
  });
}
/** Paper balls on the floor round somewhere. */
export function balls(s: Station, x: number, z: number, n: number, r: number, seed = 0): void {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + seed;
    const d = r * Math.sqrt(wob(i, seed + 1));
    s.add(WHITE, new THREE.IcosahedronGeometry(0.045, 0), [x + Math.cos(a) * d, 0.05, z + Math.sin(a) * d], [a, i, 0]); // prettier-ignore
  }
}
export function plant(s: Station, [x, y, z]: V3, alive: boolean, seed = 0): void {
  s.tube(0xb8653a, [0.13, 0.095, 0.2], [x, y, z], [0, 0, 0], 12);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4 + seed;
    const len = 0.34 + 0.2 * wob(i, seed);
    const leaf = new THREE.OctahedronGeometry(0.5).scale(0.14, len, 0.03).translate(0, len / 2, 0);
    s.add(alive ? (i % 2 ? 0x3f9a4a : 0x2f7a3a) : 0x8a7440, leaf, [x, y + 0.18, z], [alive ? 0.35 + 0.4 * wob(i, 3) : 1.5 + 0.35 * wob(i, 3), a, 0]); // prettier-ignore
  }
}
/** A green terminal with lines of something on it. */
export const terminal =
  (head: string, rows = 6): Draw =>
  (x, w, h) => {
    fill(x, w, h, 0x0c2a1e);
    words(x, head, [w * 0.05, h * 0.06, w * 0.9, h * 0.24], '#7dffb0', PLAIN);
    x.fillStyle = '#3fbf7a';
    for (let i = 0; i < rows; i++) x.fillRect(w * 0.08, h * (0.38 + i * 0.09), w * (0.3 + 0.5 * wob(i, 9)), h * 0.035); // prettier-ignore
  };
