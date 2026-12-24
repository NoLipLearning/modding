import * as THREE from 'three';
import { allocGrid, meshGrid } from './sculpt/mesher';
import { cone, ell, rbox, smin } from './sculpt/sdf';
import { toonUnique } from './style';

/**
 * Sculpted first-person hands, made with the same tool as the bodies: a hand is described as a few
 * rounded shapes (palm, finger bones, thumb), sampled on a grid and meshed smooth.
 *
 * Hand space (a right hand, metres): the wrist is at the origin, the fingers point along +y, the
 * thumb is on the +x side and the palm faces +z. A left hand is the mirror image in x.
 *
 * The officer wears fingerless duty gloves: glove over the palm and the first finger bones, a
 * lighter guard over the knuckles, bare fingers beyond. So the hands show the officer's skin.
 */

export type Vec = readonly [number, number, number];
/** How far each of a finger's three joints bends toward the palm, in radians. */
export type Curl = readonly [number, number, number];
export type HandShape = {
  /** Index, middle, ring, little. */
  fingers: readonly [Curl, Curl, Curl, Curl];
  /** Sideways lean of each finger at the knuckle (radians, + toward the thumb). */
  spread?: readonly [number, number, number, number];
  /** Which way each of the thumb's three bones points, in hand space. */
  thumb: readonly [Vec, Vec, Vec];
  /** A wristwatch on the back of the wrist. */
  watch?: boolean;
  /** Fingers stay apart (a pointing hand) instead of melting into one mitten. */
  apart?: boolean;
};

const GLOVE = 0;
const SKIN = 1;
const GUARD = 2;
const WATCH = 3;
const FACE = 4;

export type HandLook = { skin: number; glove: number; guard: number };
export const DEFAULT_HAND_LOOK: HandLook = { skin: 0xc59374, glove: 0x353b4a, guard: 0x69728a };
const WATCH_HEX = 0x15161a;
const FACE_HEX = 0x9fe8c0;
const nail = new THREE.Color();

/** Knuckle positions across the palm, bone lengths and thickness: index, middle, ring, little. */
const KNUCKLE: readonly Vec[] = [
  [0.0285, 0.092, 0],
  [0.0098, 0.097, 0],
  [-0.009, 0.093, 0],
  [-0.027, 0.084, 0],
];
const BONES: readonly Vec[] = [
  [0.04, 0.025, 0.021],
  [0.044, 0.028, 0.022],
  [0.04, 0.026, 0.021],
  [0.031, 0.02, 0.019],
];
/**
 * Chunky like the people in the world (big goofy mitts): fingers and thumb this much thicker than
 * a real hand's, the palm fatter. They merge a little, reading as a cartoon fist on a grip.
 */
const CHUNK = 1.75;
const THICK: readonly number[] = [0.0096, 0.0098, 0.0093, 0.0084].map((t) => t * CHUNK);
const THUMB_ROOT: Vec = [0.031, 0.02, 0.008];
const THUMB_BONES: Vec = [0.04, 0.031, 0.027];

export type Bone = { a: Vec; b: Vec; ra: number; rb: number; slot: number };

/** Lays out the finger and thumb bones of a hand shape (a right hand; mirror x for a left). */
export function bonesOf(shape: HandShape): Bone[] {
  const out: Bone[] = [];
  for (let f = 0; f < 4; f++) {
    const lean = shape.spread?.[f] ?? 0;
    const sx = Math.sin(lean);
    const cx = Math.cos(lean);
    let p: Vec = KNUCKLE[f]!;
    let bend = 0;
    const r0 = THICK[f]!;
    for (let j = 0; j < 3; j++) {
      bend += shape.fingers[f]![j]!;
      const len = BONES[f]![j]!;
      // Along +y, leaning sideways, bending toward the palm (+z).
      const dir: Vec = [sx * Math.cos(bend), cx * Math.cos(bend), Math.sin(bend)];
      const q: Vec = [p[0] + dir[0] * len, p[1] + dir[1] * len, p[2] + dir[2] * len];
      const ra = r0 * (1 - j * 0.08);
      const rb = r0 * (1 - (j + 1) * 0.08);
      if (j === 0) {
        // The glove stops two thirds of the way along the first bone.
        const m: Vec = [p[0] + dir[0] * len * 0.66, p[1] + dir[1] * len * 0.66, p[2] + dir[2] * len * 0.66];
        out.push({ a: p, b: m, ra: ra + 0.0012, rb: ra + 0.0009, slot: GLOVE });
        out.push({ a: m, b: q, ra: ra - 0.0002, rb, slot: SKIN });
      } else out.push({ a: p, b: q, ra, rb, slot: SKIN });
      p = q;
    }
  }
  let p: Vec = THUMB_ROOT;
  const tr = [0.0135, 0.0112, 0.0098, 0.0086].map((t) => t * CHUNK);
  for (let j = 0; j < 3; j++) {
    const d = shape.thumb[j]!;
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    const len = THUMB_BONES[j]!;
    const q: Vec = [p[0] + (d[0] / l) * len, p[1] + (d[1] / l) * len, p[2] + (d[2] / l) * len];
    out.push({ a: p, b: q, ra: tr[j]!, rb: tr[j + 1]!, slot: j === 0 ? GLOVE : SKIN });
    p = q;
  }
  return out;
}

export type HandMesh = {
  position: Float32Array;
  normal: Float32Array;
  /** Per vertex: which part of the hand it belongs to. */
  slot: Uint8Array;
  index: Uint32Array;
  triangles: number;
};

/** Samples and meshes one hand. `cell` is the grid size in metres (smaller = smoother, more triangles). */
export function sculptHand(
  shape: HandShape,
  left: boolean,
  cell = 0.0042,
  /** Left out, the shape's own; none at all gives the bare palm the jointed hand (handRig.ts) is built on. */
  bones: readonly Bone[] = bonesOf(shape),
): HandMesh {
  let x0 = -0.045;
  let x1 = 0.045;
  let y0 = -0.066;
  let y1 = 0.1;
  let z0 = -0.042;
  let z1 = 0.038;
  for (const b of bones)
    for (const [p, r] of [
      [b.a, b.ra],
      [b.b, b.rb],
    ] as const) {
      x0 = Math.min(x0, p[0] - r);
      x1 = Math.max(x1, p[0] + r);
      y0 = Math.min(y0, p[1] - r);
      y1 = Math.max(y1, p[1] + r);
      z0 = Math.min(z0, p[2] - r);
      z1 = Math.max(z1, p[2] + r);
    }
  const pad = 2;
  const nx = Math.ceil((x1 - x0) / cell) + pad * 2 + 1;
  const ny = Math.ceil((y1 - y0) / cell) + pad * 2 + 1;
  const nz = Math.ceil((z1 - z0) / cell) + pad * 2 + 1;
  const g = allocGrid(nx, ny, nz, x0 - pad * cell, y0 - pad * cell, z0 - pad * cell, cell);
  let n = 0;
  for (let j = 0; j < ny; j++)
    for (let k = 0; k < nz; k++)
      for (let i = 0; i < nx; i++, n++) {
        const x = g.ox + i * cell;
        const y = g.oy + j * cell;
        const z = g.oz + k * cell;
        // Palm, the pad at the base of the thumb, and the wrist (a little flattened).
        let d = rbox(x, y, z, 0, 0.049, 0, 0.042, 0.048, 0.019, 0.016);
        d = smin(d, ell(x, y, z, 0.022, 0.03, 0.009, 0.02, 0.03, 0.013), 0.012);
        d = smin(d, cone(x, y, z * 1.1, 0, -0.036, 0, 0, 0.012, 0, 0.034, 0.036) / 1.1, 0.012);
        let slot = GLOVE;
        if (z < -0.005 && y > 0.064 && y < 0.1 && Math.abs(x) < 0.037) slot = GUARD;
        else if (y > -0.024 && y < -0.01) slot = GUARD;
        if (shape.watch) {
          const w = rbox(x, y, z, 0, -0.017, -0.027, 0.0155, 0.0155, 0.006, 0.004);
          if (w < d) {
            d = w;
            slot = z < -0.0305 && Math.hypot(x, y + 0.017) < 0.0115 ? FACE : WATCH;
          }
        }
        // Fingers and thumb: plain union among themselves (no webbing), filleted into the palm.
        let fd = 1;
        let fs = SKIN;
        for (const b of bones) {
          const v = cone(x, y, z, b.a[0], b.a[1], b.a[2], b.b[0], b.b[1], b.b[2], b.ra, b.rb);
          if (v < fd) fs = b.slot;
          // A soft union, so the fingers melt into one mitten like the people's hands.
          fd = fd >= 1 ? v : shape.apart ? Math.min(fd, v) : smin(fd, v, 0.012);
        }
        if (fd < d) slot = fs;
        g.d[n] = smin(d, fd, 0.005);
        g.slot[n] = slot;
      }
  const m = meshGrid(g);
  const slot = new Uint8Array(m.vertexCount);
  for (let v = 0; v < m.vertexCount; v++) slot[v] = m.slots[v * 3]!;
  if (left) {
    for (let v = 0; v < m.vertexCount; v++) {
      m.position[v * 3] = -m.position[v * 3]!;
      m.normal[v * 3] = -m.normal[v * 3]!;
    }
    for (let t = 0; t < m.index.length; t += 3) {
      const a = m.index[t + 1]!;
      m.index[t + 1] = m.index[t + 2]!;
      m.index[t + 2] = a;
    }
  }
  return { position: m.position, normal: m.normal, slot, index: m.index, triangles: m.triangleCount };
}

let handM: THREE.MeshToonMaterial | null = null;
/**
 * One material for every hand: the colours are per vertex. Held things carry a soft self-light so
 * they read at night like a game prop; here it follows the vertex colour too.
 */
export function handMaterial(): THREE.MeshToonMaterial {
  if (handM) return handM;
  const m = toonUnique({
    color: 0xffffff,
    raw: true,
    smooth: true,
    emissive: 0xffffff,
    emissiveIntensity: 0.32,
  });
  m.vertexColors = true;
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n#ifdef USE_COLOR\n\ttotalEmissiveRadiance *= vColor.rgb;\n#endif',
    );
  };
  m.customProgramCacheKey = () => 'hand';
  return (handM = m);
}

const tmp = new THREE.Color();
/** Paints a hand's vertices for a look. */
export function paintHand(geo: THREE.BufferGeometry, look: HandLook): void {
  const slot = geo.userData.slot as Uint8Array;
  let attr = geo.getAttribute('color') as THREE.BufferAttribute | undefined;
  if (!attr)
    geo.setAttribute('color', (attr = new THREE.BufferAttribute(new Float32Array(slot.length * 3), 3)));
  const hex = [look.glove, look.skin, look.guard, WATCH_HEX, FACE_HEX];
  const rgb = hex.map((h) => tmp.setHex(h).toArray());
  // Fingernails (handRig.ts): the skin, a little paler and pinker.
  rgb.push(tmp.setHex(look.skin).lerp(nail.setHex(0xffd9cf), 0.45).toArray());
  const a = attr.array as Float32Array;
  for (let v = 0; v < slot.length; v++) a.set(rgb[slot[v]!]!, v * 3);
  attr.needsUpdate = true;
}

/** A hand as a three.js geometry, painted in the default look. */
export function handGeometry(shape: HandShape, left: boolean, cell?: number): THREE.BufferGeometry {
  const m = sculptHand(shape, left, cell);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3));
  geo.setIndex(new THREE.BufferAttribute(m.index, 1));
  geo.userData.slot = m.slot;
  paintHand(geo, DEFAULT_HAND_LOOK);
  return geo;
}

// ---- the grips ------------------------------------------------------------------------------------

const D = Math.PI / 180;
const curl = (a: number, b: number, c: number): Curl => [a * D, b * D, c * D];

/** The hand shapes the game uses. */
export const HAND_SHAPES = {
  /** Right hand on a pistol or taser grip: three fingers wrapped, the index straight along the frame. */
  gripRight: {
    fingers: [curl(4, 8, 6), curl(80, 70, 35), curl(81, 62, 35), curl(60, 60, 30)],
    spread: [0.3, 0, 0, 0],
    thumb: [
      [0.35, 0.45, 0.85],
      [-0.05, 0.9, 0.42],
      [-0.1, 1, 0.15],
    ],
  },
  /** Left hand wrapped over the right hand's fingers, thumb forward along the frame. */
  supportLeft: {
    fingers: [curl(62, 84, 34), curl(64, 86, 34), curl(66, 86, 34), curl(68, 84, 32)],
    thumb: [
      [0.5, 0.55, 0.65],
      [0.1, 0.95, 0.3],
      [0, 1, 0.12],
    ],
    watch: true,
  },
  /** Left hand under the front of a long gun, thumb up its near side. */
  foreLeft: {
    fingers: [curl(38, 56, 30), curl(38, 56, 30), curl(40, 56, 30), curl(44, 56, 30)],
    thumb: [
      [0.55, 0.35, 0.75],
      [0.35, 0.3, 0.88],
      [0.15, 0.3, 0.94],
    ],
    watch: true,
  },
  /** Right fist round the spray can, thumb up on the button. */
  can: {
    fingers: [curl(60, 62, 25), curl(60, 62, 25), curl(61, 62, 25), curl(40, 45, 25)],
    thumb: [
      [0.95, 0.35, 0.4],
      [0.75, 0.6, 0.35],
      [0.0, 0.75, 0.75],
    ],
  },
  /** Pointing: the index finger out straight, the rest curled into the palm (it presses the bodycam's button). */
  point: {
    fingers: [curl(2, 5, 3), curl(84, 88, 40), curl(86, 88, 40), curl(86, 86, 38)],
    // The thumb folded across the curled fingers, out of the way.
    thumb: [
      [0.3, 0.4, 0.85],
      [-0.5, 0.3, 0.8],
      [-0.9, 0.2, 0.4],
    ],
    watch: true,
    apart: true,
  },
  /** A clenched fist for the big hook (plan 13): fingers rolled tight, thumb wrapped over them. */
  fist: {
    fingers: [curl(95, 100, 60), curl(97, 102, 60), curl(98, 102, 58), curl(96, 100, 55)],
    thumb: [
      [0.45, 0.45, 0.75],
      [-0.35, 0.45, 0.85],
      [-0.85, 0.25, 0.45],
    ],
    watch: true,
  },
  /** An empty hand, relaxed and a little open. */
  open: {
    fingers: [curl(10, 16, 10), curl(14, 20, 12), curl(18, 24, 14), curl(22, 28, 16)],
    spread: [0.1, 0.02, -0.05, -0.14],
    thumb: [
      [0.8, 0.55, 0.3],
      [0.6, 0.8, 0.15],
      [0.45, 0.9, 0.1],
    ],
    watch: true,
  },
} as const satisfies Record<string, HandShape>;
