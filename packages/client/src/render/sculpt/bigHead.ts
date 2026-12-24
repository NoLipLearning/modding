import { Slot } from './palette';
import { cone, ell, smin, sph } from './sdf';

/**
 * The big heads: what everybody turns into when the man at the grill throws his powder at you (see
 * sim/src/trip.ts). A caricature of the same person: today's head pulled out of shape, with a nose,
 * chin, ears and eyes far too large. The face drawn on it, its moods, its lips and its wounds are the
 * everyday ones, so nothing about how they act changes.
 */
export const BIG_KINDS = ['brick', 'pear', 'egg', 'moon', 'spade', 'horse'] as const;
export type BigKind = (typeof BIG_KINDS)[number];

type Shape = {
  /** How wide the head is (1: as today) at the jaw, the cheeks, the brow and the crown; and how deep. */
  wide: readonly [jaw: number, cheek: number, brow: number, crown: number];
  deep: number;
  /** How much further up the crown goes. */
  tall: number;
  nose: { len: number; r: number; drop: number; wide: number };
  /** The chin: how far down and forward it sticks out, and how big it is. */
  chin: { down: number; out: number; r: number };
  jowl: number;
  ears: number;
  ridge: number;
  /** The trunk and hips, and the arms and legs, against the everyday ones. */
  trunk: number;
  limbs: number;
};
const SHAPES: Record<BigKind, Shape> = {
  // All jaw, hardly any forehead.
  brick: {
    wide: [1.62, 1.34, 1.02, 0.86],
    deep: 1.12,
    tall: 0.94,
    nose: { len: 0.055, r: 0.034, drop: 0.024, wide: 0.026 },
    chin: { down: 0.0, out: 0.03, r: 0.062 },
    jowl: 0.03,
    ears: 0.8,
    ridge: 0.026,
    trunk: 1.12,
    limbs: 0.9,
  },
  // Everything has slid down into the jowls.
  pear: {
    wide: [1.66, 1.42, 1, 0.84],
    deep: 1.08,
    tall: 1.02,
    nose: { len: 0.06, r: 0.03, drop: 0.045, wide: 0.012 },
    chin: { down: -0.01, out: 0, r: 0.03 },
    jowl: 0.055,
    ears: 1.1,
    ridge: 0.012,
    trunk: 1.08,
    limbs: 0.78,
  },
  // A great dome over no chin at all.
  egg: {
    wide: [0.8, 0.98, 1.3, 1.42],
    deep: 1.1,
    tall: 1.3,
    nose: { len: 0.05, r: 0.018, drop: 0.012, wide: 0 },
    chin: { down: -0.012, out: 0, r: 0.022 },
    jowl: 0,
    ears: 1.7,
    ridge: 0,
    trunk: 0.8,
    limbs: 0.7,
  },
  moon: {
    wide: [1.42, 1.52, 1.4, 1.2],
    deep: 1.14,
    tall: 1.02,
    nose: { len: 0.022, r: 0.026, drop: 0.004, wide: 0.004 },
    chin: { down: -0.006, out: 0.012, r: 0.034 },
    jowl: 0.034,
    ears: 0.75,
    ridge: 0,
    trunk: 1.12,
    limbs: 0.85,
  },
  // A long hooked nose reaching for a long pointed chin.
  spade: {
    wide: [0.86, 1.14, 1.12, 1.02],
    deep: 1.02,
    tall: 1.12,
    nose: { len: 0.085, r: 0.02, drop: 0.052, wide: 0.004 },
    chin: { down: 0.034, out: 0.052, r: 0.026 },
    jowl: 0,
    ears: 1.15,
    ridge: 0.006,
    trunk: 0.84,
    limbs: 0.72,
  },
  horse: {
    wide: [1.18, 1.02, 0.94, 0.9],
    deep: 1.08,
    tall: 1.26,
    nose: { len: 0.07, r: 0.026, drop: 0.036, wide: 0.016 },
    chin: { down: 0.034, out: 0.022, r: 0.052 },
    jowl: 0,
    ears: 1.6,
    ridge: 0.016,
    trunk: 0.9,
    limbs: 0.78,
  },
};

/** How much bigger the head and the hands are drawn, on top of the everyday chunky body. */
const HEAD_K = 1.3;
const HAND_K = 1.12;

/** How the drawn size of a part changes (width and depth, height). */
export function bigScale(kind: BigKind, part: string): number {
  if (part === 'neck') return HEAD_K;
  if (part.startsWith('hand')) return HAND_K;
  if (part === 'spine' || part === 'hips') return SHAPES[kind].trunk;
  // The feet stay clown sized.
  return part.startsWith('knee') ? (1 + SHAPES[kind].limbs) / 2 : SHAPES[kind].limbs;
}
/** Room for the long chins, big ears and tall domes (pivot space). */
export const BIG_BOX = [-0.27, 0.27, -0.11, 0.54, -0.26, 0.35] as const;

/** The heights the four widths belong to (pivot space), the neck below them left alone. */
const AT = [0.035, 0.115, 0.215, 0.33] as const;
const NECK = -0.05;
const ease = (t: number) => t * t * (3 - 2 * t);
function widthAt(s: Shape, y: number): number {
  const w = s.wide;
  if (y <= NECK) return 1;
  if (y < AT[0]) return 1 + (w[0] - 1) * ease((y - NECK) / (AT[0] - NECK));
  for (let i = 1; i < 4; i++)
    if (y < AT[i]!) return w[i - 1]! + (w[i]! - w[i - 1]!) * ease((y - AT[i - 1]!) / (AT[i]! - AT[i - 1]!));
  return w[3];
}

const deepAt = (s: Shape, y: number) => (y < NECK ? 1 : 1 + (s.deep - 1) * Math.min(1, (y - NECK) / 0.08));
/** Where a spot on or round the everyday head goes on a big one: how its hat gets the same shape. */
export function bigPoint<T extends { x: number; y: number; z: number }>(kind: BigKind, p: T): T {
  const s = SHAPES[kind];
  if (p.y > 0.2) p.y = 0.2 + (p.y - 0.2) * s.tall;
  p.x *= widthAt(s, p.y);
  p.z *= deepAt(s, p.y);
  return p;
}

const EYE = { x: 0.061, y: 0.183 };
/**
 * `head` is the everyday head at a point of the same space. Leaves the slot in `out`, as it does.
 */
export function bigHead(
  x: number,
  y: number,
  z: number,
  kind: BigKind,
  hairy: boolean,
  head: (x: number, y: number, z: number) => number,
  out: { slot: number; over: number; skin: number },
): number {
  const s = SHAPES[kind];
  const w = widthAt(s, y);
  const up = y > 0.2 ? 0.2 + (y - 0.2) / s.tall : y;
  const dz = deepAt(s, y);
  const k = Math.min(1, w, s.tall, dz);
  let d = head(x / w, up, z / dz) * k;
  let slot = out.slot;
  out.over *= k;
  out.skin *= k;
  const ax = Math.abs(x);
  if (d > 0.14) return d;
  // Hair and beards in thick locks, combed down from the crown.
  if (hairy && (slot === Slot.hair || slot === Slot.hairDim)) {
    const turn = Math.atan2(x, y < 0.12 ? z + 0.12 : z);
    const lock = 0.0042 * Math.sin(turn * 21 + Math.sin(y * 34) * 1.3) * Math.min(1, Math.hypot(x, z) / 0.06);
    d += lock;
    out.over += lock;
  }

  // Skin that grows out of the head: jowls, chin, brow ridge, eyeballs behind the lids, ears.
  const front = 0.1 * s.deep;
  let skin = cone(
    ax,
    y,
    z,
    0,
    0.03,
    front - 0.035,
    0,
    0.022 - s.chin.down,
    front - 0.03 + s.chin.out,
    s.chin.r,
    s.chin.r * 0.9,
  );
  if (s.jowl)
    skin = smin(
      skin,
      ell(ax, y, z, 0.098 * s.wide[0]!, 0.045, 0.055, 0.045, 0.05 + s.jowl * 0.4, 0.06),
      0.03,
    );
  if (s.ridge)
    skin = smin(
      skin,
      cone(ax, y, z, 0.012, 0.226, front + 0.03, 0.088, 0.232, front + 0.004, s.ridge, s.ridge * 0.8),
      0.02,
    );
  skin = smin(skin, ell(ax, y, z, EYE.x, EYE.y, front + 0.006, 0.046, 0.043, 0.042), 0.012);
  const ex = 0.122 * widthAt(s, 0.16);
  const e = s.ears;
  const ear = Math.max(
    ell(ax, y, z, ex, 0.165, -0.012, 0.026 + 0.012 * e, 0.052 * e, 0.034 * e),
    -ell(ax, y, z, ex + 0.02, 0.168, 0.026 * e, 0.018 * e, 0.032 * e, 0.024 * e),
  );
  skin = smin(skin, ear, 0.01);
  out.skin = Math.min(out.skin, skin);
  // A mouth cannot open through a wall of cheek: the drawn one sits in a slight hollow.
  if (slot === Slot.hair || slot === Slot.hairDim || slot === Slot.hat) {
    if (skin < d) {
      d = skin;
      slot = Slot.skin;
    }
  } else d = smin(d, skin, 0.022);

  // The nose is its own redder colour, and stands in front of the drawn face.
  const n = s.nose;
  const nz = front + 0.036;
  let nose = cone(
    ax,
    y,
    z,
    0,
    0.188,
    nz - 0.022,
    0,
    0.142 - n.drop * 0.4,
    nz + n.len * 0.75,
    n.r * 0.5,
    n.r * 0.85,
  );
  nose = smin(nose, sph(ax, y, z, 0, 0.136 - n.drop, nz + n.len * 0.8, n.r), 0.022);
  nose = smin(
    nose,
    sph(ax, y, z, n.r * 0.7 + n.wide, 0.128 - n.drop * 0.7, nz + n.len * 0.45, n.r * 0.62),
    0.014,
  );
  if (nose < d) {
    d = nose;
    slot = Slot.nose;
  }
  out.slot = slot;
  return d;
}
