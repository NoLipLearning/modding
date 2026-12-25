import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Batch } from './batch';
import type { SetParams, SetView } from './setKit';
import { toon } from './style';
import { done, flat, ground, patch, signMat, tex } from './ticketPlace';

/**
 * The Stillwater Data Center (`content/levels/data-center.json`), seen from its own roof: 0 is the roof and the
 * ground is `LOW`. A long, nearly windowless box in dark grey panels with a taller corner that carries the water
 * tanks, a row of diesel generators in a very green green, and the town it drinks from all around it.
 */
type Make = (p: SetParams) => THREE.Group | SetView;
const num = (v: unknown, or: number) => (typeof v === 'number' ? v : or);
const jit = (i: number, k: number) => {
  const v = Math.sin(i * 91.7 + k * 211.3) * 43758.5453;
  return v - Math.floor(v);
};
const H = Math.PI / 2;
export const LOW = -13;
const [HW, HD] = [32, 22];
/** Greys have the same red, green and blue: anything else turns blue or brown in this light. */
const WALL = 0x4a4a4a;
const WALL_DEEP = 0x3a3a3a;
const SEAM = 0x2c2c2c;
const CAP = 0x6c6c6c;
const STEEL = 0xb4b4b4;
const DARK = 0x222222;
const ROOF = 0x6e6e6e;
const GREEN = 0x3c6e3e;
const GREEN_DEEP = 0x2a4f2d;
const YELLOW = 0xe0b02c;
const TANK = 0xd9dee0;

/** A sign on a flat board, facing the way `ry` turns it (0 is +z). */
function board(
  b: Batch,
  text: string,
  ink: string,
  back: string,
  w: number,
  h: number,
  at: readonly [number, number, number],
  ry = 0,
  px = 1024,
): void {
  b.add(signMat(text, ink, back, px, Math.round((px * h) / w)), new THREE.PlaneGeometry(w, h), ...at, { ry });
}
/** Words painted straight on, no board and no frame: one picture, a row of `h` for each text, the first on top. */
function painted(texts: string[], ink: string, w: number, h: number): THREE.Material {
  const map = tex(`paint ${texts.join('|')} ${ink}`, w, h * texts.length, 0, (c) => {
    c.clearRect(0, 0, w, h * texts.length);
    texts.forEach((text, row) => {
      const lines = text.split('\n');
      let size = (h * 0.8) / lines.length;
      const font = () => (c.font = `900 ${size}px "Arial Black", Impact, sans-serif`);
      font();
      const wide = Math.max(...lines.map((l) => c.measureText(l).width));
      if (wide > w * 0.96) size *= (w * 0.96) / wide;
      font();
      c.fillStyle = ink;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      lines.forEach((l, i) =>
        c.fillText(l, w / 2, h * (row + 0.5) + (i - (lines.length - 1) / 2) * size * 1.08),
      );
    });
  });
  return map ? toon(0xffffff, { raw: true, map, transparent: true, alphaTest: 0.4 }) : toon(0xffffff);
}

/** One long wall in tilt-up panels: seams, a paler band near the top and louvres, but hardly any glass. */
function wall(b: Batch, long: number, x: number, z: number, ry: number, vents: boolean): void {
  const f = { x, y: 0, z, ry };
  const n = Math.round(long / 6.4);
  for (let i = 0; i <= n; i++) b.box(toon(SEAM), 0.14, 13.6, 0.12, -long / 2 + (i * long) / n, -6.2, 0.04, f);
  b.box(toon(CAP), long, 0.5, 0.14, 0, -1.5, 0.05, f);
  b.box(toon(WALL_DEEP), long, 1.6, 0.16, 0, LOW + 0.8, 0.06, f);
  if (!vents) return;
  for (let i = 1; i < n; i += 2) {
    const at = -long / 2 + ((i + 0.5) * long) / n;
    b.box(toon(DARK), 4.2, 3.2, 0.1, at, -5.2, 0.05, f);
    for (let k = 0; k < 8; k++)
      b.add(toon(CAP), new THREE.BoxGeometry(4.2, 0.08, 0.26), at, -6.6 + k * 0.4, 0.14, {
        rx: 0.6,
        frame: f,
      });
  }
}

function building(): THREE.Group {
  const b = new Batch();
  // The shell in four slabs, so the roof has its own colour and the parapet stands on it.
  const slab = (w: number, d: number, x: number, z: number) =>
    b.box(toon(WALL), w, 13.95, d, x, LOW + 13.95 / 2, z);
  slab(2 * HW, 0.5, 0, -HD + 0.25);
  slab(2 * HW, 0.5, 0, HD - 0.25);
  slab(0.5, 2 * HD - 1, -HW + 0.25, 0);
  slab(0.5, 2 * HD - 1, HW - 0.25, 0);
  const cap = (w: number, d: number, x: number, z: number) => b.box(toon(CAP), w, 0.1, d, x, 1.0, z);
  cap(2 * HW + 0.16, 0.66, 0, -HD + 0.25);
  cap(2 * HW + 0.16, 0.66, 0, HD - 0.25);
  cap(0.66, 2 * HD - 1.1, -HW + 0.25, 0);
  cap(0.66, 2 * HD - 1.1, HW - 0.25, 0);
  wall(b, 2 * HW, 0, HD, 0, true);
  wall(b, 2 * HW, 0, -HD, Math.PI, true);
  wall(b, 2 * HD, HW, 0, H, false);
  wall(b, 2 * HD, -HW, 0, -H, false);
  // The one place with glass: the lobby, and the name over it.
  b.box(toon(0x25404e), 11, 5.2, 0.3, 0, LOW + 2.6, HD + 0.1);
  for (let i = -3; i <= 3; i++) b.box(toon(STEEL), 0.14, 5.2, 0.4, i * 1.8, LOW + 2.6, HD + 0.12);
  b.box(toon(STEEL), 12.4, 0.35, 2.6, 0, LOW + 5.4, HD + 1.2);
  board(b, 'STILLWATER DATA CENTER', '#ffffff', '#2b2b2b', 22, 2.3, [0, -5.9, HD + 0.36], 0, 2048);
  board(b, 'PAYS 80% OF YOUR TAXES', '#ffe27a', '#2b2b2b', 13, 1.1, [0, -3.6, HD + 0.36]);
  // Loading docks.
  for (let i = 0; i < 3; i++) {
    b.box(toon(STEEL), 0.2, 3.6, 3.4, HW + 0.05, LOW + 3, -9 + i * 5.4);
    b.box(toon(DARK), 0.5, 1.1, 3.8, HW + 0.2, LOW + 0.6, -9 + i * 5.4);
  }
  const g = done(b, 'dcBuilding');
  // The sun's shadows only reach so far from the officer: from the lot, half the front would be in them.
  g.traverse((o) => (o.receiveShadow = false));
  return g;
}

/** What people walk on: pale membrane in welded strips, walk pads, painted lines, cable trays, small vents. */
function roof(): THREE.Group {
  const b = new Batch();
  b.box(toon(ROOF), 2 * HW - 1, 0.4, 2 * HD - 1, 0, -0.2, 0);
  const g = new Batch();
  for (let x = -HW + 3; x < HW; x += 3.2) g.box(toon(0x606060), 0.09, 0.012, 2 * HD - 1, x, 0.004, 0);
  // Walk pads from the stair hut to the crate, and round to the generators and the corner.
  const pad = (w: number, d: number, x: number, z: number) => {
    g.box(toon(0x4e4e4e), w, 0.016, d, x, 0.008, z);
    const along = w > d;
    for (const s of [-1, 1])
      g.box(
        toon(YELLOW),
        along ? w : 0.08,
        0.02,
        along ? 0.08 : d,
        x + (along ? 0 : (s * (w - 0.08)) / 2),
        0.01,
        z + (along ? (s * (d - 0.08)) / 2 : 0),
      );
  };
  pad(1.6, 32, 12.5, -1);
  pad(28, 1.6, -2.4, -8);
  pad(9, 1.6, 7.2, 7.4);
  // Puddles under the chillers, of all things.
  for (const [x, z, s] of [
    [-13, 14.4, 3],
    [-5.6, 14.6, 2.2],
    [-24.2, 0.4, 2.4],
  ] as const)
    g.add(toon(0x6f8088), patch(s * 1.5, s, s, 0.3), x, 0.02, z);
  const top = done(g, 'dcRoofLines');
  ground(top);
  // Cable trays and pipes, low enough to step over, along the edges where nobody walks.
  for (const [w, d, x, z] of [
    [0.5, 30, 30.2, -3],
    [38, 0.5, 2, -20.6],
  ] as const) {
    b.box(toon(STEEL), w, 0.12, d, x, 0.26, z);
    const n = Math.round(Math.max(w, d) / 3);
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n - 0.5;
      b.box(toon(DARK), 0.5, 0.2, 0.5, x + (w > d ? k * w : 0), 0.1, z + (d > w ? k * d : 0));
    }
  }
  for (const [x, z] of [
    [6, -12.5],
    [-6, -14.5],
    [-9, 3],
    [8.4, -18.4],
  ] as const) {
    b.add(toon(STEEL), new THREE.CylinderGeometry(0.16, 0.2, 0.34, 10), x, 0.17, z);
    b.add(toon(CAP), new THREE.ConeGeometry(0.3, 0.14, 10), x, 0.42, z);
  }
  // Dishes on the parapet, all looking at the same bit of sky.
  for (const x of [-2, 1.4, 4.2]) {
    b.add(toon(STEEL), new THREE.CylinderGeometry(0.05, 0.05, 1, 6), x, 1.5, -HD + 0.25);
    b.add(toon(0xe6e6e6), new THREE.SphereGeometry(0.6, 14, 6, 0, Math.PI * 2, 0, 0.9), x, 1.7, -HD + 0.35, {
      rx: 2.2,
    });
  }
  const out = done(b, 'dcRoof');
  out.add(top);
  return out;
}

/** The taller corner with the tanks on it, and what it says on them. Its middle is (0, 0). */
function corner(): THREE.Group {
  const b = new Batch();
  b.box(toon(WALL), 14, 7, 11, 0, 3.5, 0);
  // On down the outside of the building, a little proud of it.
  b.box(toon(WALL), 14.3, 20, 11.3, -0.65, -3.05, -0.65);
  for (const x of [-4.6, 0, 4.6]) b.box(toon(SEAM), 0.12, 7, 0.1, x, 3.5, 5.5);
  for (const z of [-2.7, 2.7]) b.box(toon(SEAM), 0.1, 7, 0.12, 7, 3.5, z);
  b.box(toon(CAP), 14.7, 0.3, 11.7, -0.5, 7.05, -0.5);
  // The good intentions, facing whoever comes out of the stair hut.
  board(
    b,
    'THIS DATA CENTER TOTALLY TRIES\nTO RECYCLE ITS WATER',
    '#ffffff',
    '#2f6f9a',
    12,
    2.5,
    [0, 4.75, 5.58],
    0,
    2048,
  );
  board(b, '(results may vary)', '#dcecf6', '#2f6f9a', 4.4, 0.62, [3.6, 2.95, 5.58]);
  board(b, 'PLEASE TAKE\nSHORTER SHOWERS', '#2a2a2a', '#ffe27a', 4.6, 1.9, [7.08, 4.3, -1], H);
  // A ladder nobody may climb.
  for (const z of [3.1, 3.7]) b.box(toon(YELLOW), 0.07, 6.6, 0.07, 7.2, 3.9, z);
  for (let y = 1; y < 7; y += 0.42) b.box(toon(YELLOW), 0.06, 0.05, 0.6, 7.2, y, 3.4);
  // The tanks: at the same places as the ones in the level file.
  const says = ['WE\nTOTALLY', 'TRY TO\nRECYCLE', 'OUR\nWATER'];
  const words = painted(says, '#12456b', 1024, 720);
  [
    [-3.9, 0],
    [0.4, -0.6],
    [4.7, 0],
  ].forEach(([x, z], i) => {
    const [tx, tz] = [x!, z!];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      b.box(toon(DARK), 0.2, 1, 0.2, tx + Math.cos(a) * 1.6, 7.6, tz + Math.sin(a) * 1.6);
    }
    b.add(toon(TANK), new THREE.CylinderGeometry(2, 2, 4.4, 28), tx, 10.2, tz);
    for (const y of [8.1, 9, 11.9])
      b.add(toon(0x8fa2ab), new THREE.CylinderGeometry(2.05, 2.05, 0.12, 28), tx, y, tz);
    b.add(toon(0xbac6cb), new THREE.ConeGeometry(2.15, 1, 28), tx, 12.9, tz);
    b.add(toon(STEEL), new THREE.CylinderGeometry(0.2, 0.2, 0.3, 10), tx, 13.45, tz);
    const arc = 1.7;
    const band = new THREE.CylinderGeometry(2.03, 2.03, 2.4, 24, 1, true, -arc / 2, arc);
    const uv = band.attributes.uv!;
    for (let k = 0; k < uv.count; k++) uv.setY(k, (says.length - 1 - i + uv.getY(k)) / says.length);
    b.add(words, band, tx, 10.45, tz, { ry: 0.55 });
    // The way out is thinner than the way in.
    b.add(toon(0x2f6f9a), new THREE.CylinderGeometry(0.42, 0.42, 1.4, 12), tx - 0.9, 7.6, tz);
  });
  return done(b, 'dcCorner');
}

/** A diesel generator the size of a bus, painted so nobody asks. Its middle is (0, 0), its long side is x. */
function generator(p: SetParams): THREE.Group {
  const b = new Batch();
  const n = num(p.n, 1);
  const [L, W] = [10.5, 3.6];
  b.box(toon(DARK), L, 0.5, W, 0, 0.25, 0);
  b.box(toon(YELLOW), L + 0.04, 0.1, W + 0.04, 0, 0.52, 0);
  b.box(toon(GREEN), L - 0.3, 2.9, W - 0.3, 0, 2, 0);
  b.box(toon(GREEN_DEEP), L - 0.1, 0.16, W - 0.1, 0, 3.5, 0);
  for (const s of [-1, 1]) {
    // Doors with hinges and louvres down both sides.
    for (let i = 0; i < 5; i++) {
      const x = -3.9 + i * 1.95;
      b.box(toon(GREEN_DEEP), 1.75, 2.4, 0.06, x, 2, s * (W / 2 - 0.13));
      for (let k = 0; k < 5; k++) b.box(toon(DARK), 1.3, 0.07, 0.05, x, 1.2 + k * 0.17, s * (W / 2 - 0.08));
      b.box(toon(STEEL), 0.07, 0.3, 0.08, x + 0.7, 2.3, s * (W / 2 - 0.08));
    }
    board(
      b,
      'GREEN ENERGY',
      '#f4fff0',
      '#2d6a33',
      4.4,
      0.62,
      [0.2, 2.85, s * (W / 2 - 0.07)],
      s > 0 ? 0 : Math.PI,
    );
  }
  // The radiator end: a wall of slats and a very big fan behind it.
  b.box(toon(DARK), 0.08, 2.5, 2.9, -L / 2 + 0.13, 2, 0);
  for (let k = 0; k < 9; k++) b.box(toon(STEEL), 0.1, 0.07, 2.9, -L / 2 + 0.09, 0.95 + k * 0.27, 0);
  board(b, `DIESEL ${n}\n(THE GREEN KIND)`, '#f4fff0', '#2d6a33', 2.2, 0.9, [-L / 2 + 0.02, 2.75, 0], -H);
  // Two stacks with rain flaps, a muffler lying between them.
  b.add(toon(0x5a5a5a), new THREE.CylinderGeometry(0.42, 0.42, 3.4, 14), 1.6, 4.05, 0, { rz: H });
  for (const x of [0.6, 3.4]) {
    b.add(toon(0x7a7a7a), new THREE.CylinderGeometry(0.2, 0.24, 2.6, 12), x, 4.9, 0);
    b.add(toon(DARK), new THREE.CylinderGeometry(0.25, 0.25, 0.1, 12), x + 0.1, 6.28, 0, { rz: 0.5 });
  }
  b.add(toon(YELLOW), new THREE.CylinderGeometry(0.16, 0.16, 0.3, 10), -4.2, 3.7, 1);
  return done(b, 'dcGenerator');
}

/** An evaporative chiller: coils down the sides, two fans on top, and it never stops dripping. */
function chiller(): THREE.Group {
  const b = new Batch();
  b.box(toon(DARK), 5.3, 0.4, 2.9, 0, 0.2, 0);
  b.box(toon(0xc2c6c8), 5.4, 1.9, 3, 0, 1.35, 0);
  for (const s of [-1, 1]) {
    b.box(toon(0x4c5458), 4.9, 1.4, 0.06, 0, 1.3, s * 1.5);
    for (let i = 0; i < 16; i++) b.box(toon(0x8a9296), 0.06, 1.4, 0.1, -2.3 + i * 0.306, 1.3, s * 1.5);
  }
  for (const x of [-1.35, 1.35]) {
    b.add(toon(0x9aa0a2), new THREE.CylinderGeometry(1.15, 1.25, 0.4, 22, 1, true), x, 2.5, 0);
    b.add(toon(0x3a3e40), new THREE.CylinderGeometry(1.14, 1.14, 0.06, 22), x, 2.4, 0);
    for (let k = 0; k < 5; k++)
      b.add(
        toon(0x707678),
        new THREE.BoxGeometry(1.05, 0.05, 0.34),
        x + Math.cos(k * 1.257) * 0.55,
        2.5,
        Math.sin(k * 1.257) * 0.55,
        {
          ry: -k * 1.257,
          rx: 0.3,
        },
      );
    b.add(toon(DARK), new THREE.TorusGeometry(1.16, 0.05, 6, 22), x, 2.7, 0, { rx: H });
  }
  // The water comes in here.
  b.add(toon(0x2f6f9a), new THREE.CylinderGeometry(0.22, 0.22, 1.2, 12), 2.5, 0.75, 1.2, { rz: 0 });
  return done(b, 'dcChiller');
}

/** The way up: a stair hut with a door that says what it thinks of visitors. It faces -z. */
function hut(): THREE.Group {
  const b = new Batch();
  b.box(toon(WALL), 4.4, 3.2, 3.6, 0, 1.6, 0);
  b.box(toon(CAP), 4.7, 0.16, 3.9, 0, 3.28, 0);
  b.box(toon(0x7a2f2a), 1.2, 2.3, 0.08, -0.6, 1.17, -1.82);
  b.box(toon(STEEL), 0.24, 0.07, 0.1, -0.2, 1.1, -1.9);
  board(b, 'ROOF ACCESS\nNO DRINKING', '#ffffff', '#7a2f2a', 1.5, 0.62, [1.1, 2.05, -1.83], Math.PI, 512);
  board(b, 'DAYS SINCE\nLAST DROUGHT\n0', '#2a2a2a', '#ffe27a', 1.4, 1.1, [1.1, 1.1, -1.83], Math.PI, 512);
  b.add(
    toon(0xfff2c0, { emissive: 0xfff2c0, emissiveIntensity: 0.8 }),
    new THREE.SphereGeometry(0.12, 8, 6),
    -0.6,
    2.65,
    -1.86,
  );
  return done(b, 'dcHut');
}

function crate(): THREE.Group {
  const b = new Batch();
  const [GREEN, EDGE] = [0x4c5634, 0x3c4528];
  // A long army box with its lid pushed half off, and boxes of rounds beside it.
  b.box(toon(GREEN), 2, 0.62, 0.9, 0, 0.4, 0);
  for (const x of [-0.8, 0.8]) b.box(toon(EDGE), 0.12, 0.72, 0.98, x, 0.38, 0);
  for (const z of [-0.3, 0.3]) b.box(toon(0x8a6f4a), 1.9, 0.1, 0.16, 0, 0.05, z);
  for (let i = 0; i < 9; i++)
    b.add(toon(0xc6a23a), new THREE.CylinderGeometry(0.05, 0.05, 0.62, 8), -0.72 + i * 0.12, 0.74, 0, {
      rx: H,
    });
  b.add(toon(EDGE), new THREE.BoxGeometry(2.04, 0.09, 0.96), 0.62, 0.83, 0.06, { rz: -0.1 });
  for (const [x, z, y] of [
    [-1.45, 0.1, 0.17],
    [-1.5, -0.3, 0.17],
    [-1.46, -0.1, 0.51],
  ] as const) {
    b.box(toon(EDGE), 0.5, 0.33, 0.3, x, y, z);
    b.box(toon(STEEL), 0.26, 0.04, 0.05, x, y + 0.19, z);
  }
  board(b, 'NOT AMMO', '#f2efd8', '#3c4528', 1.3, 0.32, [0, 0.42, -0.5], Math.PI, 512);
  board(b, 'NOT AMMO', '#f2efd8', '#3c4528', 1.3, 0.32, [0, 0.42, 0.5], 0, 512);
  return done(b, 'dcCrate');
}

/** A parked car from above: nobody ever sees one closer than ten metres. */
function car(b: Batch, x: number, z: number, ry: number, hex: number): void {
  const f = { x, y: LOW, z, ry };
  b.box(toon(hex), 1.8, 0.62, 4.3, 0, 0.62, 0, f);
  b.box(toon(0x26323a), 1.6, 0.5, 2.3, 0, 1.15, -0.1, f);
  b.box(toon(hex), 1.5, 0.08, 1.9, 0, 1.42, -0.1, f);
  for (const s of [-1, 1])
    for (const k of [-1.35, 1.35])
      b.add(toon(DARK), new THREE.CylinderGeometry(0.33, 0.33, 0.22, 10), s * 0.85, 0.33, k, {
        rz: H,
        frame: f,
      });
}

/** Everything thirteen metres down: the lot, the fence, the road, the lake that was, the pool that was, the town. */
/**
 * Flat layers of ground as one mesh: painted one after the other, the higher `lift` later, each in the colour of its
 * corners. Eleven colours used to be eleven drawings.
 */
class Layers {
  private all: { lift: number; geo: THREE.BufferGeometry }[] = [];
  add(hex: number, lift: number, from: THREE.BufferGeometry, x: number, y: number, z: number): void {
    const geo = (from.index ? from.toNonIndexed() : from).translate(x, y, z);
    const c = flat(hex, lift) as THREE.MeshToonMaterial;
    const n = geo.attributes.position!.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) c.color.toArray(col, i * 3);
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.all.push({ lift, geo });
  }
  done(): THREE.Group {
    const g = new THREE.Group();
    const geos = this.all.sort((a, b) => a.lift - b.lift).map((l) => l.geo);
    const mat = flat(0xffffff, 0, { raw: true, vertexColors: true });
    const m = new THREE.Mesh(mergeGeometries(geos, false)!, mat);
    m.renderOrder = mat.userData.order as number;
    g.add(m);
    return ground(g);
  }
}
/** A tree nobody gets near: a stick and three lumps, a tenth of a street tree. */
function farTree(b: Batch, x: number, z: number, s: number, seed: number): void {
  const f = { x, y: LOW, z, ry: seed * 6 };
  const leaf = [0x7f8f4a, 0x9a8f4c, 0x6d8a4c, 0xa8874a][Math.floor(seed * 100) % 4]!;
  b.add(toon(0x5a3d26), new THREE.CylinderGeometry(0.14 * s, 0.24 * s, 2.6 * s, 5, 1, true), 0, 1.3 * s, 0, {
    frame: f,
  });
  for (const [lx, ly, lz, r] of [
    [0, 3.4, 0, 1.45],
    [0.9, 2.9, 0.3, 1.05],
    [-0.8, 3.1, -0.4, 1.1],
  ] as const)
    b.add(toon(leaf), new THREE.IcosahedronGeometry(r * s, 0), lx * s, ly * s, lz * s, { frame: f, ry: r });
}

function grounds(): THREE.Group {
  const g = new Layers();
  const lay = (hex: number, lift: number, w: number, d: number, x: number, z: number) =>
    g.add(hex, lift, new THREE.PlaneGeometry(w, d).rotateX(-H), x, LOW + lift * 0.004, z);
  // Nothing in this town has been watered for a while.
  lay(0xa6997a, 1, 760, 760, 0, 0);
  for (let i = 0; i < 26; i++) {
    const [a, r] = [jit(i, 1) * 6.283, 70 + jit(i, 2) * 220];
    g.add(
      i % 3 ? 0x988a68 : 0xb3a688,
      2,
      patch(26 + jit(i, 3) * 40, 20 + jit(i, 4) * 30, i, 0.35),
      Math.cos(a) * r,
      LOW + 0.008,
      Math.sin(a) * r,
    );
  }
  const TAR = 0x4c4c4c;
  lay(TAR, 3, 92, 34, 0, 42);
  lay(TAR, 3, 26, 62, 46, 6);
  lay(TAR, 3, 760, 9, 0, 78);
  lay(TAR, 3, 9, 24, 0, 66);
  lay(0xe0c23c, 5, 760, 0.2, 0, 78);
  for (let i = 0; i < 28; i++) for (const z of [36, 51]) lay(0xd6d6d6, 5, 0.14, 5.4, -40.5 + i * 3, z);
  // The lake: a bed of cracked mud and what is left in the middle.
  g.add(0x9a7f58, 3, patch(190, 96, 5, 0.22, 40), -10, LOW + 0.012, -108);
  g.add(0x86694a, 4, patch(130, 62, 8, 0.25, 34), -8, LOW + 0.016, -108);
  g.add(0x5d8794, 5, patch(17, 9, 3, 0.2), -4, LOW + 0.02, -106);
  // The town pool, just over the fence.
  lay(0xcfd0cc, 4, 26, 18, 84, 20);
  lay(0x9fc3cc, 5, 19, 11, 84, 20);
  const out = g.done();

  const b = new Batch();
  const LOT = [0xb23a34, 0xd8d8d8, 0x3a5a86, 0x2e2e2e, 0x8c9096, 0xd8a53a, 0x4c7a58];
  for (let i = 0; i < 26; i++)
    if (jit(i, 9) < 0.62) car(b, -39 + i * 3, i % 2 ? 36 : 51, i % 4 > 1 ? 0 : Math.PI, LOT[i % LOT.length]!);
  // The fence, with wire along the top.
  const post = (x: number, z: number) => b.box(toon(0x8a8a8a), 0.12, 2.6, 0.12, x, LOW + 1.3, z);
  const rail = (x0: number, z0: number, x1: number, z1: number) => {
    const long = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.round(long / 6);
    for (let i = 0; i <= n; i++) post(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n);
    for (const y of [0.4, 1.4, 2.5])
      b.box(
        toon(0x9a9a9a),
        Math.abs(x1 - x0) || 0.05,
        0.05,
        Math.abs(z1 - z0) || 0.05,
        (x0 + x1) / 2,
        LOW + y,
        (z0 + z1) / 2,
      );
  };
  rail(-62, -44, 64, -44);
  rail(-62, -44, -62, 62);
  rail(64, -44, 64, 62);
  rail(-62, 62, -6, 62);
  rail(6, 62, 64, 62);
  // The pipe: from the lake to the corner with the tanks, as thick as a van.
  b.add(toon(0x2f6f9a), new THREE.CylinderGeometry(1.1, 1.1, 74, 16), -24, LOW + 1.5, -62, { rx: H });
  for (let z = -96; z < -26; z += 9) b.box(toon(0x7a7a7a), 3, 0.9, 0.8, -24, LOW + 0.45, z);
  b.add(toon(0x2f6f9a), new THREE.CylinderGeometry(1.1, 1.1, 9, 16), -24, LOW + 4.4, -25);
  // Boats, waiting for it to come back. The dock too.
  b.box(toon(0x8a6a44), 2.4, 0.2, 26, 24, LOW + 1.5, -72);
  for (let i = 0; i < 6; i++)
    b.box(toon(0x6a5034), 0.3, 1.6, 0.3, 24 + (i % 2 ? 1 : -1), LOW + 0.8, -83 + i * 4.4);
  for (const [x, z, ry, hex] of [
    [30, -84, 0.4, 0xe8e4da],
    [12, -92, 2.1, 0xc7463c],
    [44, -96, 1.2, 0x4a78a8],
  ] as const) {
    const f = { x, y: LOW, z, ry };
    b.add(toon(hex), new THREE.BoxGeometry(2, 0.9, 5), 0, 0.6, 0, { rz: 0.3, frame: f });
    b.add(toon(hex), new THREE.ConeGeometry(1.2, 2, 4), 0, 0.6, 3.3, { rx: H, ry: 0, frame: f });
    b.add(toon(0x9a8a6a), new THREE.BoxGeometry(1.3, 0.4, 3.4), -0.1, 1, -0.2, { rz: 0.3, frame: f });
  }
  // Signs big enough to read from up here.
  const hoarding = (
    text: string,
    ink: string,
    back: string,
    x: number,
    z: number,
    ry: number,
    w: number,
    h: number,
  ) => {
    const f = { x, y: LOW, z, ry };
    for (const s of [-1, 1]) b.box(toon(0x5a4a38), 0.4, 6, 0.4, s * w * 0.36, 3, -0.3, f);
    b.box(toon(0x5a5a5a), w + 0.4, h + 0.4, 0.2, 0, 5 + h / 2, -0.12, f);
    b.add(
      signMat(text, ink, back, 1024, Math.round((1024 * h) / w)),
      new THREE.PlaneGeometry(w, h),
      0,
      5 + h / 2,
      0,
      {
        frame: f,
      },
    );
  };
  hoarding('LAKE STILLWATER\nBOAT RAMP', '#ffffff', '#3a6a4a', 6, -58, 0, 15, 5);
  hoarding('TOWN POOL\nCLOSED (SEE DATA CENTER)', '#ffffff', '#2f6f9a', 72, 6, -H, 13, 4.6);
  hoarding('YOUR WATER BILL\nHELPS AI DRAW HANDS', '#2a2a2a', '#ffe27a', -74, -8, H, 16, 5.6);
  // Houses across the road and behind the fence: brown lawns, all of them.
  const ROOFS = [0x7a4a3c, 0x5a5e66, 0x6a5a48, 0x84604a];
  const SIDES = [0xd8cfba, 0xb8c4c8, 0xcfb8a0, 0xc4cdb4, 0xe0d8d0];
  let n = 0;
  const house = (x: number, z: number, ry: number) => {
    const i = n++;
    const f = { x, y: LOW, z, ry };
    const w = 9 + jit(i, 21) * 3;
    b.box(toon(SIDES[i % SIDES.length]!), w, 3.4, 7.6, 0, 1.7, 0, f);
    b.add(toon(ROOFS[i % ROOFS.length]!), new THREE.CylinderGeometry(0.02, 4.9, 2.6, 4, 1), 0, 4.7, 0, {
      ry: Math.PI / 4,
      frame: f,
    });
    for (const s of [-1, 1]) {
      b.add(toon(ROOFS[i % ROOFS.length]!), new THREE.BoxGeometry(w + 0.8, 0.22, 4.9), 0, 4.2, s * 2.05, {
        rx: s * 0.5,
        frame: f,
      });
      b.box(toon(0x3a4a54), 1.3, 1.2, 0.1, s * w * 0.28, 1.9, 3.82, f);
    }
    b.box(toon(0x6a4634), 1.1, 2.2, 0.1, 0, 1.1, 3.83, f);
  };
  for (let i = 0; i < 13; i++) house(-114 + i * 19, 92 + jit(i, 22) * 4, Math.PI);
  for (let i = 0; i < 8; i++) house(108 + jit(i, 23) * 5, -74 + i * 18, -H);
  for (let i = 0; i < 8; i++) house(-112 - jit(i, 24) * 5, -60 + i * 18, H);
  // Trees, most of them on their last leaves.
  for (let i = 0; i < 44; i++) {
    const a = (i / 44) * Math.PI * 2;
    const r = 118 + jit(i, 11) * 60;
    farTree(b, Math.cos(a) * r, Math.sin(a) * r * 0.95 - 6, 1.6 + jit(i, 12) * 1.3, jit(i, 13));
  }
  // The rest of the hills, a long way off.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.2;
    const s = 34 + jit(i, 15) * 38;
    b.add(
      toon(i % 2 ? 0x8a9080 : 0x949484),
      new THREE.SphereGeometry(s, 12, 6, 0, 6.2832, 0, H),
      Math.cos(a) * 330,
      LOW - s * 0.45,
      Math.sin(a) * 330,
    );
  }
  const all = done(b, 'dcGrounds');
  all.add(out);
  return all;
}

export const DATA_CENTER_PIECES: Record<string, Make> = {
  dcGrounds: grounds,
  dcBuilding: building,
  dcRoof: roof,
  dcCorner: corner,
  dcGenerator: generator,
  dcChiller: chiller,
  dcHut: hut,
  dcCrate: crate,
};
