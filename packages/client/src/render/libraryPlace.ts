import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Batch } from './batch';
import { signMat, done } from './ticketPlace';
import { toon, toonUnique } from './style';

/**
 * The town library of "Third Time Today": the lobby he lies down in, the room of books behind its glass
 * doors, the office behind the desk's hatch, and the street outside the windows. Everything beyond the
 * lobby is only looked at: the level's walls stop people at the glass. Stood at the lobby's middle, with
 * the front doors on +z.
 */
const [W, D, H] = [8, 7, 2.9];
/** Under a ceiling: colours carry some light of their own. */
const lit = (hex: number, k = 0.28) => toon(hex, { raw: false, emissive: hex, emissiveIntensity: k });
const jit = (i: number, k: number) => {
  const v = Math.sin(i * 73.3 + k * 219.1) * 43758.5453;
  return v - Math.floor(v);
};
const STEEL = 0x3d5f50;
const WOOD = 0x9a6c3c;
const SPINES = [0x8a3a30, 0x3a5a7a, 0xb08a3a, 0x4a6a48, 0x6a4a6a, 0xc8bfa4, 0x2f3a4a] as const;

/** Every plain colour with some light of its own becomes one mesh: colour and light sit in its corners. */
let glowMat: THREE.MeshToonMaterial | undefined;
function glowing(): THREE.Material {
  if (glowMat) return glowMat;
  const m = toonUnique({ color: 0xffffff, raw: true });
  m.vertexColors = true;
  m.onBeforeCompile = (s) => {
    s.vertexShader = `attribute vec3 glow;\nvarying vec3 vGlow;\n${s.vertexShader}`.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vGlow = glow;',
    );
    s.fragmentShader = `varying vec3 vGlow;\n${s.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vGlow;',
    );
  };
  return (glowMat = m);
}
function oneGlow(g: THREE.Group): THREE.Group {
  const lights = g.children.filter((o): o is THREE.Mesh => {
    const m = (o as THREE.Mesh).material as THREE.MeshToonMaterial | undefined;
    return !!m?.emissive?.getHex() && !m.map && !m.transparent && !m.vertexColors;
  });
  const geos = lights.map((o) => {
    const { color, emissive, emissiveIntensity: k } = o.material as THREE.MeshToonMaterial;
    const n = o.geometry.attributes.position!.count;
    const put = (name: string, r: number, gr: number, b: number) => {
      const a = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) a.set([r, gr, b], i * 3);
      o.geometry.setAttribute(name, new THREE.BufferAttribute(a, 3));
    };
    put('color', color.r, color.g, color.b);
    put('glow', emissive.r * k, emissive.g * k, emissive.b * k);
    return o.geometry;
  });
  const mesh = new THREE.Mesh(mergeGeometries(geos, false)!, glowing());
  mesh.castShadow = mesh.receiveShadow = true;
  g.remove(...lights);
  for (const geo of geos) geo.dispose();
  g.add(mesh);
  return g;
}
/** One face of a thing nobody can see the rest of: `w` by `h`, facing +z (or turned). */
const face = (
  b: Batch,
  mat: THREE.Material,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  o: { rx?: number; ry?: number } = {},
) => b.add(mat, new THREE.PlaneGeometry(w, h), x, y, z, o);
const UP = { rx: -Math.PI / 2 };
const DOWN = { rx: Math.PI / 2 };

let glassMat: THREE.Material | undefined;
/** Clear glass with a little sky on it. */
const glass = () =>
  (glassMat ??= toonUnique({
    color: 0xcfe2e8,
    raw: true,
    transparent: true,
    opacity: 0.13,
    depthWrite: false,
  }));
let shineMat: THREE.Material | undefined;
/** The slanted streaks that say there is glass there. */
const shine = () =>
  (shineMat ??= toonUnique({
    color: 0xffffff,
    raw: true,
    transparent: true,
    opacity: 0.2,
    depthWrite: false,
    side: THREE.DoubleSide,
  }));

/**
 * Glazing `w` wide and `h` high, its foot at `y`, in a wall along x (or along z with `side`): a steel
 * frame, `n` lights, a pane in each and streaks across some of them.
 */
function glazed(
  b: Batch,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  n: number,
  side = false,
  rail?: number,
): void {
  const steel = toon(STEEL);
  const put = (mat: THREE.Material, len: number, high: number, deep: number, along: number, up: number) =>
    side
      ? b.box(mat, deep, high, len, x, y + up, z + along)
      : b.box(mat, len, high, deep, x + along, y + up, z);
  for (let i = 0; i <= n; i++) put(steel, 0.09, h, 0.13, -w / 2 + (i * w) / n, h / 2);
  put(steel, w + 0.09, 0.1, 0.13, 0, 0.05);
  put(steel, w + 0.09, 0.1, 0.13, 0, h - 0.05);
  if (rail) put(steel, w, 0.07, 0.11, 0, rail);
  put(glass(), w, h, 0.012, 0, h / 2);
  for (let i = 0; i < n; i++) {
    const c = -w / 2 + ((i + 0.5) * w) / n;
    const lw = w / n;
    for (const [off, wide] of [
      [-0.12, 0.09],
      [0.08, 0.035],
    ] as const) {
      const tilt = 0.35;
      const len = Math.min(h * 0.62, (lw * 0.5) / Math.sin(tilt));
      const streak = new THREE.PlaneGeometry(wide, len);
      const at = c + off * lw;
      if (side) b.add(shine(), streak, x - 0.02, y + h * 0.58, z + at, { ry: Math.PI / 2, rz: tilt });
      else b.add(shine(), streak, x + at, y + h * 0.58, z - 0.02, { rz: tilt });
    }
  }
}

/**
 * A case of books `w` long along x, facing +z (or along z, facing +x, with `side`), its shelves full. They are
 * only ever seen from the front, so that is all there is of a book. `fat`: fewer, thicker ones for the far rows.
 */
function bookcase(
  b: Batch,
  x: number,
  z: number,
  w: number,
  seed: number,
  { side = false, h = 1.95, fat = 1 } = {},
): void {
  const wood = lit(0x7d5632, 0.2);
  const ry = side ? Math.PI / 2 : 0;
  /** `along` the case and `out` of its front. */
  const at = (along: number, up: number, out: number) =>
    side ? ([x + out, up, z - along] as const) : ([x + along, up, z + out] as const);
  const post = (len: number, high: number, deep: number, along: number, up: number) =>
    b.box(wood, side ? deep : len, high, side ? len : deep, ...at(along, up, 0));
  for (const s of [-1, 1]) post(0.05, h, 0.42, (s * w) / 2, h / 2);
  face(b, wood, w, h, ...at(0, h / 2, 0.02), { ry });
  const rows = Math.round(h / 0.4);
  const foot = (r: number) => 0.06 + (r * (h - 0.08)) / rows;
  for (let r = 0; r <= rows; r++) {
    face(b, wood, w, 0.04, ...at(0, foot(r), 0.21), { ry });
    const top = new THREE.PlaneGeometry(w, 0.21).rotateX(-Math.PI / 2);
    b.add(wood, top, ...at(0, foot(r) + 0.02, 0.105), { ry });
  }
  for (let r = 0; r < rows; r++) {
    let from = -w / 2 + 0.05;
    for (let i = 0; from < w / 2 - 0.12 * fat; i++) {
      const k = seed * 97 + r * 31 + i + 500;
      const thick = (0.07 + jit(k, 1) * 0.12) * fat;
      const tall = 0.2 + jit(k, 2) * 0.1;
      const spine = lit(SPINES[Math.floor(jit(k, 4) * SPINES.length)]!, 0.24);
      // A gap here and there, where one is out on loan.
      if (jit(k, 3) > 0.1)
        face(b, spine, thick - 0.012, tall, ...at(from + thick / 2, foot(r) + 0.03 + tall / 2, 0.2), { ry });
      from += thick;
    }
  }
}

const board = (
  b: Batch,
  t: string,
  ink: string,
  paper: string,
  w: number,
  h: number,
  x: number,
  y: number,
  z: number,
  ry: number,
) => b.add(signMat(t, ink, paper, w, h), new THREE.PlaneGeometry(w, h), x, y, z, { ry });

/** The room of books behind the glass doors at the back. */
function stacks(b: Batch): void {
  const [z0, z1] = [-D / 2 - 0.2, -13];
  const mid = (z0 + z1) / 2;
  const len = z0 - z1;
  const wall = lit(0xd6cdb8);
  b.box(lit(0x5f6a62, 0.2), 14, 0.03, len, 0, 0.01, mid);
  b.box(lit(0xd9d6cc, 0.5), 14, 0.1, len, 0, H + 0.05, mid);
  for (const s of [-1, 1]) b.box(wall, 0.2, H, len, s * 7, H / 2, mid);
  b.box(wall, 14, H, 0.2, 0, H / 2, z1);
  for (const x of [-3.6, 0, 3.6])
    for (const z of [-5.6, -8.6, -11.4]) b.box(lit(0xffffff, 1), 1.3, 0.04, 0.5, x, H - 0.01, z);
  // The way down the middle, and rows of cases on both sides of it.
  for (let i = 0; i < 4; i++)
    for (const s of [-1, 1])
      bookcase(b, s * 3.6 - 0.6, -6.6 - i * 1.7, 3.8, i * 2 + (s > 0 ? 1 : 0), { fat: i ? 3.4 : 1.6 });
  bookcase(b, 0, z1 + 0.35, 3.4, 11, { h: 2.3, fat: 1.8 });
  // A reading table with a lamp on it.
  const wood = lit(WOOD, 0.2);
  b.box(wood, 1.7, 0.07, 0.9, 2.6, 0.74, -4.9);
  for (const [x, z] of [
    [1.85, -4.55],
    [3.35, -4.55],
    [1.85, -5.25],
    [3.35, -5.25],
  ] as const)
    b.box(wood, 0.07, 0.72, 0.07, x, 0.36, z);
  b.box(lit(0x2f6a4a, 0.5), 0.42, 0.12, 0.2, 2.6, 1.14, -4.9);
  b.box(toon(0xa88a3c), 0.04, 0.32, 0.04, 2.6, 0.93, -4.9);
  b.box(lit(0xf0ead6), 0.44, 0.03, 0.3, 2.1, 0.79, -4.85, undefined, 0.2);
}

/** The office behind the hatch: shelves of returns, a screen, a lamp, a calendar. */
function office(b: Batch, hz: number): void {
  const x0 = -W / 2 - 0.2;
  const [w, d] = [2.9, 5];
  const x = x0 - w / 2;
  const wall = lit(0xb9c0b0);
  b.box(lit(0x5d5a55, 0.2), w, 0.03, d, x, 0.01, hz);
  b.box(lit(0xd9d6cc, 0.5), w, 0.1, d, x, H + 0.05, hz);
  b.box(lit(0xffffff, 1), 0.6, 0.04, 1.2, x, H - 0.01, hz);
  b.box(wall, 0.2, H, d, x0 - w, H / 2, hz);
  for (const s of [-1, 1]) b.box(wall, w, H, 0.2, x, H / 2, hz + (s * d) / 2);
  bookcase(b, x0 - w + 0.35, hz - 0.9, 2.6, 21, { side: true, h: 2.2, fat: 1.3 });
  // A filing cabinet with a kettle on it, and a door that says so.
  b.box(lit(0x7c8a84, 0.2), 0.6, 1.3, 0.55, x0 - w + 0.42, 0.65, hz + 0.85);
  for (const y of [0.3, 0.7, 1.1]) b.box(toon(0x3b4440), 0.02, 0.03, 0.2, x0 - w + 0.73, y, hz + 0.85);
  b.add(toon(0xc8ccd0), new THREE.CylinderGeometry(0.09, 0.12, 0.22, 10), x0 - w + 0.42, 1.41, hz + 0.85);
  b.box(lit(0x6d4a30, 0.2), 0.06, 2.05, 0.9, x0 - w + 0.13, 1.03, hz + 1.8);
  board(b, 'STAFF', '#efe9dc', '#3d5f50', 0.44, 0.16, x0 - w + 0.17, 1.6, hz + 1.8, Math.PI / 2);
  // On the counter: the screen's back, a stack of returns, the bell.
  b.box(toon(0x2a2e33), 0.05, 0.3, 0.44, x0 - 0.02, 1.32, hz + 0.72);
  b.box(toon(0x2a2e33), 0.14, 0.08, 0.14, x0 - 0.02, 1.13, hz + 0.72);
  for (let i = 0; i < 4; i++)
    b.box(
      lit(SPINES[(i * 3) % 7]!, 0.2),
      0.2,
      0.045,
      0.28,
      x0 + 0.24,
      1.115 + i * 0.047,
      hz - 0.82,
      undefined,
      i * 0.13,
    );
  b.add(
    toon(0xc9a24a),
    new THREE.SphereGeometry(0.055, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2),
    x0 + 0.38,
    1.09,
    hz + 0.3,
  );
}

export function libraryLobby(): THREE.Group {
  const b = new Batch();
  const wall = lit(0xcbc3b2);
  const skirt = lit(0x6f5a44, 0.2);
  const wood = lit(WOOD, 0.18);
  const z = D / 2;
  const x1 = W / 2;
  // Carpet tiles, two greys by turns, and a ceiling of panels.
  b.box(lit(0x75726c, 0.2), W, 0.03, D, 0, 0.015, 0);
  for (let i = 0; i < 8; i++)
    for (let k = 0; k < 7; k++)
      if ((i + k) % 2) face(b, lit(0x6c6963, 0.2), 1, 1, -3.5 + i, 0.032, -3 + k, UP);
  b.box(lit(0xd9d6cc, 0.5), W, 0.1, D, 0, H + 0.05, 0);
  for (let i = 1; i < 8; i++) face(b, lit(0xb9b6ac, 0.45), 0.025, D, -4 + i, H - 0.01, 0, DOWN);
  for (let k = 0; k < 6; k++) face(b, lit(0xb9b6ac, 0.45), W, 0.025, 0, H - 0.01, -2.5 + k, DOWN);
  for (const x of [-1.5, 1.5])
    for (const c of [-2, 1]) b.box(lit(0xffffff, 1), 0.95, 0.03, 0.95, x, H - 0.012, c);

  // The back: glass doors to the books, between two stretches of wall.
  const [g0, g1] = [-1.8, 0.5];
  b.box(wall, g0 + x1, H, 0.2, (g0 - x1) / 2, H / 2, -z - 0.1);
  b.box(wall, x1 - g1, H, 0.2, (g1 + x1) / 2, H / 2, -z - 0.1);
  b.box(wall, g1 - g0, H - 2.25, 0.2, (g0 + g1) / 2, (H + 2.25) / 2, -z - 0.1);
  glazed(b, (g0 + g1) / 2, 0, -z - 0.06, g1 - g0, 2.25, 2, false, 1);
  for (const s of [-1, 1]) b.box(toon(0xb8bcc0), 0.05, 0.4, 0.07, (g0 + g1) / 2 + s * 0.12, 1.1, -z + 0.04);
  board(b, 'READING ROOM', '#efe9dc', '#3d5f50', 1.5, 0.24, (g0 + g1) / 2, 2.5, -z + 0.01, 0);
  stacks(b);

  // The desk's side, with the hatch in it.
  const hz = -0.4;
  b.box(wall, 0.2, 1.05, D, -x1 - 0.1, 0.525, 0);
  b.box(wall, 0.2, H - 2.05, D, -x1 - 0.1, (H + 2.05) / 2, 0);
  b.box(wall, 0.2, 1, z + hz - 1.1, -x1 - 0.1, 1.55, (-z + hz - 1.1) / 2);
  b.box(wall, 0.2, 1, z - hz - 1.1, -x1 - 0.1, 1.55, (z + hz + 1.1) / 2);
  for (const s of [-1, 1]) b.box(wood, 0.3, 1.1, 0.1, -x1 - 0.05, 1.55, hz + s * 1.1);
  b.box(wood, 0.3, 0.1, 2.3, -x1 - 0.05, 2.08, hz);
  b.box(wood, 0.55, 0.08, 2.3, -x1 + 0.05, 1.05, hz);
  // Panels under the counter.
  for (let i = 0; i < 3; i++) b.box(wood, 0.03, 0.75, 0.66, -x1 + 0.015, 0.55, hz - 0.75 + i * 0.75);
  office(b, hz);

  // The street side: two glass leaves and a side light each side of them.
  b.box(wall, 1.6, H, 0.2, -x1 + 0.8, H / 2, z + 0.1);
  b.box(wall, 1.6, H, 0.2, x1 - 0.8, H / 2, z + 0.1);
  b.box(wall, W, H - 2.3, 0.2, 0, (H + 2.3) / 2, z + 0.1);
  glazed(b, 0, 0, z + 0.06, 4.8, 2.3, 4, false, 1);
  for (const s of [-1, 1]) b.box(toon(0xb8bcc0), 0.7, 0.05, 0.06, s * 0.6, 1.0, z - 0.03);
  board(b, 'WAY OUT', '#ffffff', '#3d5f50', 0.8, 0.2, 0, 2.5, z - 0.01, Math.PI);

  // The long window on the right, over a low wall.
  const [w0, w1, sill, top] = [-0.9, 3.2, 0.95, 2.4];
  b.box(wall, 0.2, H, w0 + z, x1 + 0.1, H / 2, (w0 - z) / 2);
  b.box(wall, 0.2, H, z - w1, x1 + 0.1, H / 2, (z + w1) / 2);
  b.box(wall, 0.2, sill, w1 - w0, x1 + 0.1, sill / 2, (w0 + w1) / 2);
  b.box(wall, 0.2, H - top, w1 - w0, x1 + 0.1, (H + top) / 2, (w0 + w1) / 2);
  glazed(b, x1 + 0.08, sill, (w0 + w1) / 2, w1 - w0, top - sill, 3, true);
  b.box(wood, 0.3, 0.05, w1 - w0 + 0.2, x1 - 0.03, sill, (w0 + w1) / 2);
  // A heater under it.
  b.box(lit(0xd8d6cc, 0.2), 0.12, 0.5, 1.5, x1 - 0.08, 0.42, 2.45);
  for (let i = 0; i < 9; i++) b.box(toon(0x9c9a92), 0.02, 0.42, 0.03, x1 - 0.145, 0.42, 1.8 + i * 0.16);

  // Skirting where there is wall.
  b.box(skirt, g0 + x1, 0.12, 0.03, (g0 - x1) / 2, 0.08, -z + 0.015);
  b.box(skirt, x1 - g1, 0.12, 0.03, (g1 + x1) / 2, 0.08, -z + 0.015);
  for (const s of [-1, 1]) {
    b.box(skirt, 0.03, 0.12, D, s * (x1 - 0.015), 0.08, 0);
    b.box(skirt, 1.6, 0.12, 0.03, s * (x1 - 0.8), 0.08, z - 0.015);
  }

  board(b, 'HARLOW COUNTY\nPUBLIC LIBRARY', '#24483a', '#ece7d8', 2.2, 0.7, 2.25, 2.2, -z + 0.01, 0);
  board(
    b,
    'QUIET PLEASE\nPEOPLE ARE\nLOOKING THINGS UP',
    '#1f2a3a',
    '#e6d9a8',
    0.9,
    0.7,
    -2.75,
    1.95,
    -z + 0.01,
    0,
  );
  board(
    b,
    'NO SHOES\nNO SHIRT\nNO SLEEPING',
    '#5a1f1a',
    '#efe9dc',
    0.7,
    0.9,
    x1 - 0.01,
    1.7,
    -2.9,
    -Math.PI / 2,
  );
  board(b, 'ASK HERE', '#ffffff', '#3d5f50', 0.9, 0.24, -x1 + 0.02, 2.32, hz, Math.PI / 2);
  board(b, 'OPEN\nMON TO SAT\n9 TO 5', '#24483a', '#ece7d8', 0.7, 0.8, -3.2, 1.6, z - 0.01, Math.PI);
  // The notice board, with papers pinned on it.
  b.box(wood, 0.05, 1.0, 1.3, x1 - 0.03, 1.6, -1.75);
  b.box(lit(0xb08a5a, 0.2), 0.055, 0.88, 1.18, x1 - 0.03, 1.6, -1.75);
  for (let i = 0; i < 7; i++)
    b.box(
      lit([0xe8e2cc, 0xd8c070, 0xb8ccd4, 0xd89a8a][i % 4]!),
      0.02,
      0.26 + jit(i, 5) * 0.06,
      0.2,
      x1 - 0.06,
      1.38 + (i % 2) * 0.42,
      -2.2 + Math.floor(i / 2) * 0.3,
    );
  // A clock over the way out.
  const clock = new THREE.CylinderGeometry(0.17, 0.17, 0.04, 14);
  b.add(toon(0x2a2e33), clock, 3.2, 2.3, z - 0.02, { rx: Math.PI / 2 });
  b.add(lit(0xf4f1e6, 0.5), new THREE.CylinderGeometry(0.145, 0.145, 0.05, 14), 3.2, 2.3, z - 0.025, {
    rx: Math.PI / 2,
  });
  b.box(toon(0x1c1f22), 0.012, 0.11, 0.012, 3.2, 2.35, z - 0.055);
  b.add(toon(0x1c1f22), new THREE.BoxGeometry(0.012, 0.09, 0.012), 3.24, 2.28, z - 0.055, { rz: 1 });
  // A wet mat in front of the doors, and a plant that has given up.
  b.box(toon(0x3b3a38), 2.4, 0.02, 1.1, 0, 0.042, z - 0.75);
  b.add(toon(0x7a4a38), new THREE.CylinderGeometry(0.22, 0.17, 0.4, 10), -3.4, 0.22, 2.9);
  for (let i = 0; i < 9; i++)
    b.add(
      toon(i % 3 ? 0x5c6b3c : 0x8a7a44),
      new THREE.ConeGeometry(0.05, 0.75, 4),
      -3.4 + Math.cos(i) * 0.12,
      0.72,
      2.9 + Math.sin(i) * 0.12,
      { rz: Math.cos(i) * -0.45, rx: Math.sin(i) * 0.45 },
    );
  // The late box, chairs with a low table of magazines, and a rack of leaflets.
  b.box(toon(0x4a6f8a), 0.7, 1.1, 0.6, x1 - 0.45, 0.55, 1.2);
  b.box(toon(0x1f2a33), 0.05, 0.12, 0.42, x1 - 0.81, 0.92, 1.2);
  board(b, 'LATE BOOKS', '#ffffff', '#35546b', 0.5, 0.16, x1 - 0.815, 0.68, 1.2, -Math.PI / 2);
  for (let i = 0; i < 3; i++) {
    const cx = 1.2 + i * 0.62;
    b.box(toon(0x54697a), 0.52, 0.09, 0.5, cx, 0.44, -z + 0.45);
    b.box(toon(0x54697a), 0.52, 0.45, 0.07, cx, 0.78, -z + 0.2);
    for (const s of [-1, 1])
      for (const d of [0.25, 0.65]) b.box(toon(0x8f9498), 0.035, 0.4, 0.035, cx + s * 0.22, 0.2, -z + d);
  }
  b.box(wood, 0.95, 1.45, 0.16, -2.75, 0.73, -z + 0.1);
  for (let r = 0; r < 3; r++) {
    b.box(wood, 0.95, 0.05, 0.3, -2.75, 0.32 + r * 0.42, -z + 0.2);
    for (let i = 0; i < 4; i++)
      b.box(
        lit([0xe8e2cc, 0x9ab8c4, 0xd8a070, 0x9ab08a, 0xc88a8a][(r * 2 + i) % 5]!),
        0.17,
        0.26,
        0.03,
        -3.1 + i * 0.23,
        0.48 + r * 0.42,
        -z + 0.25,
      );
  }
  return oneGlow(done(b, 'libraryLobby'));
}

/** Main Street, as it is seen through the glass: a paved forecourt, the road, and the shops across it. */
export function libraryStreet(): THREE.Group {
  const b = new Batch();
  const paving = toon(0xa9a79f);
  const joint = toon(0x8b8982);
  const z0 = D / 2 + 0.2;
  b.box(paving, 46, 0.03, 6, 0, 0.005, z0 + 3);
  for (let x = -22; x <= 22; x += 2) b.box(joint, 0.03, 0.032, 6, x, 0.006, z0 + 3);
  for (let k = 1; k < 3; k++) b.box(joint, 46, 0.032, 0.03, 0, 0.006, z0 + k * 2);
  b.box(toon(0xc4c1b6), 60, 0.05, 0.25, 0, 0.02, z0 + 6.1);
  b.box(toon(0x4d4f52), 70, 0.02, 7.6, 0, 0.004, z0 + 10);
  for (let x = -33; x < 34; x += 3) b.box(toon(0xd8c25a), 1.4, 0.024, 0.12, x, 0.006, z0 + 10);
  b.box(toon(0xc4c1b6), 60, 0.05, 0.25, 0, 0.02, z0 + 13.9);
  b.box(paving, 60, 0.04, 2.6, 0, 0.01, z0 + 15.3);
  const shops: [number, number, number, string, string, string][] = [
    [8.5, 5.2, 0x8a5a48, 'FARMERS SAVINGS BANK', '#ece7d8', '#2d3b4a'],
    [6.5, 4.2, 0xb9ab8c, 'LAUNDRY', '#24405a', '#dfe8ea'],
    [7.5, 5.6, 0x6f7d78, 'HARDWARE & FEED', '#f0e6c8', '#5a2d24'],
    [6, 4.4, 0x9c7a5a, 'DINER', '#fff4dc', '#8a2f2a'],
    [8, 5, 0x7a5f56, 'SHOES REPAIRED', '#ece7d8', '#38443a'],
  ];
  let x = -18.5;
  const fz = z0 + 16.6;
  for (const [w, h, brick, name, ink, paper] of shops) {
    const c = x + w / 2;
    b.box(toon(brick), w - 0.1, h, 5, c, h / 2, fz + 2.5);
    b.box(toon(0xd8d2c0), w, 0.3, 5.2, c, h, fz + 2.4);
    // The shop window, a door, the sign over them and the windows upstairs.
    b.box(toon(0xe4dfd0), w * 0.6 + 0.2, 1.9, 0.1, c - w * 0.12, 1.4, fz - 0.02);
    b.box(toon(0x33434c), w * 0.6, 1.7, 0.12, c - w * 0.12, 1.4, fz - 0.03);
    b.box(toon(0xf0dca0, { raw: true }), w * 0.5, 0.5, 0.13, c - w * 0.12, 1.75, fz - 0.03);
    b.box(toon(0x4a3a30), 1, 2.1, 0.12, c + w * 0.34, 1.05, fz - 0.03);
    b.box(toon(0x8fa4ac), 0.7, 1.1, 0.14, c + w * 0.34, 1.4, fz - 0.03);
    board(b, name, ink, paper, w * 0.8, 0.55, c, 2.75, fz - 0.06, Math.PI);
    if (h > 4.5)
      for (const s of [-1, 0, 1]) {
        b.box(toon(0xe4dfd0), 1.1, 1.2, 0.1, c + s * w * 0.29, 3.95, fz - 0.02);
        b.box(toon(0x33434c), 0.92, 1.02, 0.12, c + s * w * 0.29, 3.95, fz - 0.03);
      }
    x += w;
  }
  // Out front: street lamps, a bench, a bin and somewhere to leave a bike.
  for (const s of [-1, 1]) {
    b.box(toon(0x2f3a36), 0.12, 4.2, 0.12, s * 7.5, 2.1, z0 + 5.4);
    b.box(toon(0x2f3a36), 0.1, 0.1, 1.2, s * 7.5, 4.2, z0 + 5.9);
    b.box(toon(0xf4eccc, { raw: true }), 0.26, 0.1, 0.5, s * 7.5, 4.12, z0 + 6.3);
  }
  for (let i = 0; i < 3; i++) b.box(toon(0x8a6238), 1.8, 0.05, 0.13, -4.4, 0.46, z0 + 2.6 + i * 0.16);
  for (let i = 0; i < 2; i++) b.box(toon(0x8a6238), 1.8, 0.13, 0.05, -4.4, 0.68 + i * 0.18, z0 + 2.48);
  for (const s of [-1, 1]) b.box(toon(0x2f3a36), 0.07, 0.86, 0.5, -4.4 + s * 0.8, 0.43, z0 + 2.72);
  b.add(toon(0x3d5f50), new THREE.CylinderGeometry(0.27, 0.24, 0.85, 12), -2.9, 0.43, z0 + 2.8);
  for (let i = 0; i < 4; i++)
    b.add(toon(0x9aa0a4), new THREE.TorusGeometry(0.32, 0.03, 6, 14, Math.PI), 4 + i * 0.6, 0.4, z0 + 2.2, {
      ry: Math.PI / 2,
    });
  return done(b, 'libraryStreet');
}
