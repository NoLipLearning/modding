import { pressed, type Cover } from './hatLine';
import type { Outfit } from '@ci/shared';
import { BIG_BOX, bigHead, type BigKind } from './bigHead';
import { Slot } from './palette';
import { cone, ell, rbox, smin, sph, vnoise } from './sdf';

/**
 * The sculpted anatomy: one signed-distance function per rig segment, written in rest-pose rig space
 * (the box rig's authored units, 1.96 m tall; the root group scales it by BODY_SCALE). Each segment
 * only contains its own parts, and every part ends in a rounded cap that overlaps its neighbour, so
 * no gap opens when a joint bends. The head, torso and legs were tuned in a 1.83 m mockup and are
 * mapped onto the rig's proportions below.
 */
export type HairStyle = 'short' | 'long' | 'buzz' | 'cap' | 'bald' | 'bun' | 'curly' | 'set' | 'crop' | 'bob';
/** How a woman's top is cut at the neck (missing: the plain round collar). */
export const NECKLINES = ['v', 'scoop', 'square', 'blouse', 'tank', 'off'] as const;
export type Neckline = (typeof NECKLINES)[number];
export type Variant = {
  vest: boolean;
  longSleeves: boolean;
  hair: HairStyle;
  /** There is a hat on it: the hair under it is pressed flat (hatLine.ts). */
  under?: Cover;
  beard: boolean;
  /** A moustache without the beard. */
  stache: boolean;
  /** 0 lean, 1 average, 2 round belly. */
  belly: 0 | 1 | 2;
  /** Shirt: 0 plain, 1 striped, 2 zip jacket. */
  shirt: 0 | 1 | 2;
  /** A woman: her own chest, a nipped waist and wider hips. */
  fem?: boolean;
  /** A woman's chest: 0 small, 1 medium, 2 large (missing: medium). */
  bust?: 0 | 1 | 2;
  neckline?: Neckline;
  /** The shirt hangs loose over the waistband instead of being tucked into a belt. */
  loose?: boolean;
  /** In their sixties or more: softer and rounder, jowls, and on a woman a lower, plainer chest. */
  old?: boolean;
  /** What is worn over the shirt, sculpted into the trunk so it fits every body (missing: a plain tee). */
  wear?: Outfit;
  /** What is on their feet (missing: sneakers). */
  shoe?: Shoe;
  /** The call has put something else on this one foot (a sock, a sandal). */
  shoeL?: Shoe;
  shoeR?: Shoe;
  /** Seen through the powder: which caricature they are (bigHead.ts). */
  big?: BigKind;
  /** No clothes on, and cut by broken glass. Smooth as a doll: nothing more is ever sculpted. */
  bare?: boolean;
  /** No trousers: underpants to the middle of the thigh, and their own legs under them. */
  noTrousers?: boolean;
};

export type SegmentName =
  | 'hips'
  | 'spine'
  | 'neck'
  | 'shoulderL'
  | 'shoulderR'
  | 'elbowL'
  | 'elbowR'
  | 'handL'
  | 'handR'
  | 'hipL'
  | 'hipR'
  | 'kneeL'
  | 'kneeR';

/** Slot of the last sample (set as a side effect so sampling never allocates). */
export const out = {
  slot: 0,
  /** How far this spot is from the hair, beard or neckline here, and from the skin: their edge is where they meet. */
  over: 1,
  skin: 1,
  /** On a shoe: which of its other colours that nearest edge belongs to (sole, lace, or the bare top of the foot). */
  near: 0,
};
/** On while the clothes' picture is made (paint.ts): threads and edges too thin for the sculpt show then. */
export const fine = { on: false };
/** Is `d` (from the middle of a seam) on one of its two rows of stitches? `along` breaks them into threads. */
const twin = (d: number, along: number, gap = 0.006) =>
  Math.abs(Math.abs(d) - gap) < 0.0022 && Math.abs(((along * 62) % 1) + 1) % 1 < 0.72;

/** Checked cloth: broad dark stripes both ways, and a thin pale one between them. */
function plaid(u: number, w: number): void {
  const [a, b] = [(u * 17 + 50) % 1, (w * 17 + 50) % 1];
  if (Math.abs(a - 0.75) < 0.035 || Math.abs(b - 0.75) < 0.035) out.slot = Slot.wearLight;
  else if (a < 0.4 || b < 0.4) out.slot = Slot.topDark;
  if (a < 0.4 && b < 0.4) out.slot = Slot.topStitch;
}

type Eval = (x: number, y: number, z: number, v: Variant) => number;
export type SegmentDef = {
  name: SegmentName;
  /** Pivot position in rest-pose rig space. */
  origin: readonly [number, number, number];
  /** +1 for the left side (+x), -1 for the right; evaluators see mirrored coordinates. */
  side: 1 | -1;
  /** Half-extent box around the origin in pivot space: [minX, maxX, minY, maxY, minZ, maxZ]. */
  box: readonly [number, number, number, number, number, number];
  /** The box of a big head. */
  bigBox?: readonly [number, number, number, number, number, number];
  head: boolean;
  /** Distance of a point given in pivot space (x mirrored for the right side). */
  sample: Eval;
  /**
   * The pale bone core, in the same space as `sample`. It sits well inside the flesh and can never
   * be carved away, so a limb can be chewed down to the bone but not cut in two.
   */
  bone(x: number, y: number, z: number): number;
  /** Which variant fields change this segment's shape. */
  variantKey(v: Variant): string;
};

// ---- head ------------------------------------------------------------------------------------

const HK = 1.22; // the rig head is a fifth bigger than the mockup head: a toy head that reads at distance
/** How far the head sits above where the 1.96 m mockup mapping put it: a short neck shows. */
const HEAD_UP = 0.013;
/** Head centre, eye line and brow line in the neck pivot's space (rig units; the neck pivot is at y 1.65). */
export const HEAD_CENTER_Y = 1.82 + HEAD_UP - 1.65;
export const HEAD_EYE_Y = HEAD_CENTER_Y - 0.003 * HK;
const EYE_X = 0.042;
const EYE_Y = 1.7;

function headSdf(x: number, y: number, z: number, v: Variant): number {
  // Rig space to mockup space (uniform scale about the head centre).
  const mx = x / HK;
  const my = 1.7 + (y - 1.82 - HEAD_UP) / HK;
  const mz = -0.004 + (z - 0.01) / HK;
  const ax = Math.abs(mx);
  // A woman (Eric, Dec 20: "make them actually women"): a smaller rounder chin, a small button nose
  // and no heavy brow ridge.
  const f = !!v.fem;
  let head = smin(
    ell(mx, my, mz, 0, 1.7, -0.004, 0.098, 0.112, 0.106),
    f
      ? ell(mx, my, mz, 0, 1.628, 0.024, 0.066, 0.054, 0.076)
      : ell(mx, my, mz, 0, 1.618, 0.026, 0.078, 0.06, 0.082),
    0.045,
  );
  head = f
    ? smin(head, cone(mx, my, mz, 0, 1.698, 0.098, 0, 1.662, 0.118, 0.011, 0.017), 0.014) // button nose
    : smin(head, cone(mx, my, mz, 0, 1.702, 0.098, 0, 1.65, 0.128, 0.015, 0.026), 0.016); // nose
  // A soft brow, no bulging eyeballs or lips: a toy face, not a realistic one (playtest: the
  // realistic eyes and lips sat in the uncanny valley and read as creepy).
  if (!f) {
    // The ridge follows the skull round and sinks into the temple: a blunt end sticks out like a shelf.
    head = smin(head, cone(ax, my, mz, 0.01, 1.742, 0.096, 0.05, 1.74, 0.088, 0.016, 0.013), 0.016);
    head = smin(head, cone(ax, my, mz, 0.05, 1.74, 0.088, 0.075, 1.738, 0.058, 0.013, 0.006), 0.012);
  }
  const skull = head; // what a hat sits on: no cheeks, no ears
  head = smin(head, sph(ax, my, mz, 0.052, 1.662, 0.082, 0.024), 0.02); // cheeks
  if (v.old) {
    head = smin(head, sph(ax, my, mz, 0.058, 1.622, 0.052, 0.032), 0.02); // jowls
    head = smin(head, ell(mx, my, mz, 0, 1.588, 0.02, 0.05, 0.03, 0.055), 0.03); // a soft second chin
    head = smin(head, sph(mx, my, mz, 0, 1.66, 0.118, 0.022), 0.012); // noses keep growing
  }
  // Ears; long hair hides them, or their tips stick out of it.
  if (!(f && v.hair === 'long'))
    head = smin(head, ell(ax, my, mz, 0.1, 1.682, -0.006, 0.016, 0.033, 0.024), 0.008);

  // Hair, hat and beard share the head's frame.
  let hair = 1e9;
  // A clear hairline: low at the temples and the back, high over the forehead.
  const line = 1.758 - ax * ax * 7;
  const over = line - my;
  const cut = Math.min(over, Math.max(over - 0.06, mz - 0.045), Math.max(over - 0.12, mz + 0.02));
  if (v.hair === 'short' || v.hair === 'long' || v.hair === 'bun')
    hair = Math.max(ell(mx, my, mz, 0, 1.732, -0.016, 0.111, 0.116, 0.123), cut);
  else if (v.hair === 'buzz') hair = Math.max(ell(mx, my, mz, 0, 1.708, -0.006, 0.103, 0.118, 0.113), cut);
  else if (v.hair === 'curly') hair = Math.max(ell(mx, my, mz, 0, 1.742, -0.02, 0.124, 0.124, 0.128), cut);
  // A big set perm: the round of it stands well out from the head, down to the jaw, knobbly all over.
  if (v.hair === 'curly' && f) {
    const knobs = 0.007 * Math.sin(mx * 95) * Math.sin(my * 95) * Math.sin(mz * 95 + 1);
    const puff = ell(mx, my, mz, 0, 1.735, -0.03, 0.138, 0.13, 0.13) + knobs;
    const open = Math.max(ell(mx, my, mz, 0, 1.672, 0.115, 0.096, 0.096, 0.13), -(mz - 0.005)); // the face
    hair = Math.max(puff, -open);
  }
  // Older women's short hair: a set (rollers, once a week), a plain crop, and a chin-length bob.
  if (v.hair === 'set') {
    const waves = 0.0045 * Math.sin(my * 120 + ax * 40) * Math.cos(mx * 70) * (mz > -0.12 ? 1 : 0.6);
    const puff = ell(mx, my, mz, 0, 1.752, -0.022, 0.122, 0.112, 0.12) + waves;
    const open = Math.max(ell(mx, my, mz, 0, 1.672, 0.11, 0.094, 0.098, 0.13), -(mz - 0.012));
    hair = Math.max(puff, -open, 1.655 - my);
  } else if (v.hair === 'crop') {
    hair = Math.max(ell(mx, my, mz, 0, 1.728, -0.016, 0.109, 0.112, 0.119), cut);
    hair = smin(hair, ell(mx, my, mz, -0.03, 1.79, 0.062, 0.062, 0.022, 0.04), 0.02); // brushed across
    hair = Math.min(hair, Math.max(ell(ax, my, mz, 0.094, 1.7, 0.03, 0.014, 0.035, 0.022), 1.672 - my)); // by the ears
  } else if (v.hair === 'bob') {
    hair = Math.max(ell(mx, my, mz, 0, 1.732, -0.016, 0.114, 0.114, 0.123), cut);
    const sides = ell(mx, my, mz, 0, 1.672, -0.012, 0.13, 0.115, 0.112);
    const face = Math.max(ax - 0.088, -(mz - 0.0), my - 1.77);
    hair = Math.min(hair, Math.max(sides, -face, 1.612 - my, mz - 0.062));
    hair = smin(hair, ell(mx, my, mz, 0.022, 1.786, 0.046, 0.06, 0.03, 0.05), 0.02); // swept across
  }
  // Short hair is swept up and to one side at the front, so it reads as hair and not as paint.
  if (v.hair === 'short') hair = smin(hair, ell(mx, my, mz, 0.022, 1.806, 0.058, 0.062, 0.03, 0.05), 0.02);
  if (v.hair === 'long' && f) {
    // Hair down past the jaw to the shoulders, framing the face: a curtain round the back and sides,
    // cut away in front of the face and under the chin.
    const fall = ell(mx, my, mz, 0, 1.63, -0.03, 0.128, 0.175, 0.112);
    const face = mz - 0.04; // only behind the cheeks
    const chin = Math.max(ax - 0.072, -0.045 - mz, my - 1.672); // the throat and chin
    hair = Math.min(hair, Math.max(fall, face, -chin));
  } else if (v.hair === 'long') hair = Math.min(hair, ell(mx, my, mz, 0, 1.655, -0.072, 0.1, 0.092, 0.05));
  if (v.hair === 'bun')
    hair = f
      ? // A big round bun at the back; under a hat it is tied low, at the nape.
        smin(
          hair,
          v.under ? sph(mx, my, mz, 0, 1.655, -0.125, 0.052) : sph(mx, my, mz, 0, 1.79, -0.135, 0.062),
          0.02,
        )
      : v.under
        ? smin(hair, sph(mx, my, mz, 0, 1.662, -0.118, 0.036), 0.012)
        : Math.min(hair, sph(mx, my, mz, 0, 1.79, -0.125, 0.05));
  if (v.under) hair = -smin(-hair, pressed(v.under, y - 1.65, z) / HK - skull, 0.012);
  let hat = 1e9;
  if (v.hair === 'cap') {
    hat = Math.min(
      Math.max(ell(mx, my, mz, 0, 1.724, -0.01, 0.11, 0.118, 0.122), -(my - 1.748)),
      rbox(mx, my, mz, 0, 1.752, 0.12, 0.068, 0.005, 0.06, 0.004),
    );
  }
  let beard = 1e9;
  if (v.beard) {
    beard = Math.max(
      Math.min(
        ell(ax, my, mz, 0, 1.598, 0.047, 0.082, 0.056, 0.072),
        cone(ax, my, mz, 0.004, 1.634, 0.106, 0.036, 1.629, 0.096, 0.01, 0.008), // moustache
      ),
      -ell(ax, my, mz, 0, 1.606, 0.1, 0.034, 0.016, 0.04), // the mouth stays bare
    );
  } else if (v.stache) {
    beard = cone(ax, my, mz, 0.004, 1.634, 0.107, 0.04, 1.627, 0.096, 0.011, 0.009);
  }
  // Neck (native rig space): long enough to show above the collar.
  // It ends just under its joint: a longer root swung out of the collar when the head tipped far over,
  // and showed through chest wounds.
  const neck = cone(x, y, z, 0, 1.622, 0.008, 0, 1.78, 0, 0.052, 0.062);

  const dHead = head * HK;
  const skin = smin(dHead, neck, 0.02);
  const dHair = hair * HK;
  const dHat = hat * HK;
  const dBeard = beard * HK;
  const d = Math.min(skin, dHair, dHat, dBeard);
  out.over = Math.min(dHair, dHat, dBeard);
  out.skin = skin;
  if (d > 0.05) {
    out.slot = Slot.skin;
    return d;
  }
  if (dHat <= dHair && dHat <= dBeard && dHat < skin) out.slot = Slot.hat;
  else if (dHair < skin && dHair <= dBeard) out.slot = mz > 0.06 && my < 1.74 ? Slot.hairDim : Slot.hair;
  else if (dBeard < skin) out.slot = Slot.hair;
  else if (neck < dHead)
    // The underside of its root is inside the chest: only a wound shows it. Its back is skin, for that
    // comes out of the collar when somebody bows their head right down.
    out.slot = y > 1.6 || (z < -0.004 && Math.hypot(x, z - 0.008) > 0.03) ? Slot.skin : Slot.flesh;
  else {
    out.slot = Slot.skin;
    if (mz > 0.06) {
      // Bean eyes: one dark, slightly tall oval each, set a touch wider apart. Cartoon faces stay
      // friendly at any distance; the old white-iris-pupil eyes smeared into a stare at this grid size.
      const ex = ax - EYE_X - 0.004;
      const ey = my - EYE_Y + 0.002;
      const e = (ex * ex) / (0.0175 * 0.0175) + (ey * ey) / (0.024 * 0.024);
      const browY = 1.75 - (0.07 - ax) * 0.08; // nearly level: calm, not glaring
      if (e < 1) out.slot = Slot.pupil;
      else if (Math.abs(my - browY) < 0.009 && ax > 0.018 && ax < 0.078) out.slot = Slot.brow;
      else if (mz > 0.07 && ax < 0.036 && Math.abs(my - (1.608 + ax * ax * 4)) < 0.0095)
        out.slot = Slot.mouth; // a small, easy smile
    }
  }
  return d;
}

// ---- bare skin, cut by glass -------------------------------------------------------------------

/** One cut: where (across the skin, height), half its length, how it slants, and how far it has run down. */
type Cut = readonly [u: number, y: number, half: number, slant: number, run: number];
const CUTS = {
  front: [
    [-0.1, 1.46, 0.05, 0.5, 0.2],
    [0.07, 1.36, 0.06, -0.35, 0.24],
    [-0.04, 1.22, 0.045, 0.2, 0.14],
    [0.14, 1.24, 0.03, 0.8, 0.13],
  ],
  back: [
    [0.08, 1.45, 0.06, 0.4, 0.22],
    [-0.09, 1.3, 0.045, -0.5, 0.16],
  ],
  hips: [[0.13, 1.02, 0.03, 0.4, 0.12]],
  upper: [
    [0.03, -0.12, 0.035, 0.6, 0.14],
    [-0.1, -0.2, 0.03, -0.4, 0.1],
  ],
  fore: [
    [0.02, -0.06, 0.04, -0.5, 0.2],
    [0.09, -0.12, 0.035, 0.5, 0.15],
    [-0.09, -0.16, 0.03, 0.3, 0.12],
  ],
  thigh: [
    [0.03, -0.14, 0.05, 0.4, 0.24],
    [-0.12, -0.26, 0.03, -0.3, 0.14],
  ],
  shin: [
    [0.02, -0.08, 0.04, 0.3, 0.28],
    [0.1, -0.16, 0.03, -0.5, 0.18],
  ],
} satisfies Record<string, readonly Cut[]>;
/** Skin at `u` across and `y` up: bare, a fresh cut with the blood running from it, or a dried smear. */
function skinAt(cuts: readonly Cut[], u: number, y: number): number {
  for (const [cu, cy, half, slant, run] of cuts) {
    const du = u - cu;
    if (Math.abs(du) < half && Math.abs(y - cy - du * slant) < 0.011) return Slot.wear;
    const down = cy - y;
    if (down > 0 && down < run && Math.abs(du - 0.007 * Math.sin(y * 38)) < 0.013 - 0.006 * (down / run))
      return Slot.wear;
    if (Math.hypot(du, (y - cy + 0.03) * 0.8) + vnoise(u * 45, y * 45, 1) * 0.03 < half * 0.95)
      return Slot.wearDark;
  }
  return Slot.skin;
}
/** The same on a limb, where across is round it. */
const limbSkin = (cuts: readonly Cut[], x: number, y: number, z: number) =>
  skinAt(cuts, Math.atan2(x, z) * 0.07, y);

// ---- torso and pelvis ------------------------------------------------------------------------

/** Where the shirt ends: at the belt, or hanging over the waistband. */
const HEM_TUCKED = 1.045;
const HEM_LOOSE = 0.99;
/** A rounded oval outline (half sizes `hx`, `hz`): straight only for a little in the middle. */
function oval(x: number, z: number, hx: number, hz: number): number {
  const r = hz * 0.94;
  const qx = Math.abs(x) - hx + r;
  const qz = Math.abs(z) - hz + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - r;
}
const HALF: [number, number] = [0, 0];
/** Half width and depth of the waist at height `y` (trunk space): narrowest above the belt. */
function waistHalf(y: number, v: Variant): [number, number] {
  const b = v.belly;
  const down = Math.min(1, Math.max(0, (1.17 - y) / 0.13));
  const flare = down * down * (3 - 2 * down);
  const girl = v.fem && !v.old;
  HALF[0] = 0.168 + 0.014 * b - (girl ? 0.028 : 0) + (girl ? 0.018 : 0.004) * flare;
  // A round belly is fullest at the navel and tucks back in at the belt.
  HALF[1] = 0.106 + 0.026 * b - 0.006 * b * flare;
  return HALF;
}

/** A woman's chest, by size: the fullest point's distance from the middle, height, depth and roundness. */
const BUST = [
  [0.082, 1.36, 0.066, 0.076],
  [0.084, 1.352, 0.08, 0.081],
  [0.086, 1.344, 0.094, 0.086],
] as const;
const BUST_OLD = [0.082, 1.3, 0.076, 0.084] as const;

/** The folds of a gown: how many go round it, and how far out one is at an angle (0 in front), -1 to 1. */
export const GOWN_FOLDS = 9;
export const foldAt = (a: number, folds: number): number => Math.sin(a * folds + 1.3 * Math.sin(a * 3));

/** The bare trunk (shirt surface), without anything worn over it. */
function trunk(x: number, y: number, z: number, v: Variant): number {
  const ax = Math.abs(x);
  const b = v.belly;
  // The waist is a soft oval that runs on down into the hips, not a box: `waistHalf` is shared with
  // the pelvis, so shirt, belt and trousers meet flush.
  const [wx, wz] = waistHalf(y, v);
  const hem = v.loose ? HEM_LOOSE : HEM_TUCKED;
  const hang = v.loose ? 0.017 * Math.min(1, Math.max(0, (1.16 - y) / 0.1)) : 0; // cloth stands off the hips
  const waist = Math.max(oval(x, z - 0.012 * b, wx, wz) - hang, hem - y, y - 1.3);
  let t = smin(
    rbox(x, y, z, 0, 1.44, 0, v.fem ? 0.212 : 0.234, 0.15, 0.128, 0.09), // a woman's narrower shoulders
    waist,
    0.08,
  );
  if (v.loose && y < 1.12) {
    // The hem falls over the hips, wherever those are wider than the waist.
    const k = TRUNK_TO_HIPS;
    const over =
      hipShape(ax * k, BELT_Y + (y - 1.061) * 0.9, z * k, v, oval(x, z - 0.012 * b, wx, wz) * k) / k - 0.018;
    t = smin(t, Math.max(over, hem - y, y - 1.1), 0.03);
  }
  t = smin(t, cone(ax, y, z, 0.035, 1.575, -0.015, 0.215, 1.55, -0.01, 0.062, 0.056), 0.06); // traps
  if (v.old) t = smin(t, ell(x, y, z, 0, 1.5, -0.085, 0.15, 0.1, 0.075), 0.06); // a rounded back
  if (v.fem) {
    // The chest slopes out from under the collarbone to its fullest point and runs softly back into the
    // ribs, and the cloth spans the middle. It used to be two balls stuck on the front, which stood out as
    // knobs when she bent over or lay down (Eric, Dec 25). It stays inside the shoulders' width and the
    // sim's torso hit zone. An older woman's is lower and softer.
    const [bx, by, bz, r] = v.old ? BUST_OLD : BUST[v.bust ?? 1];
    const side = (sx: number) => cone(sx, y, z, bx * 0.8, by + 0.11, 0.055, bx, by, bz + 0.01 * b, 0.055, r);
    t = smin(t, smin(side(x), side(-x), 0.07), 0.07);
  }
  return t;
}

/** One shape in front of `at`, another behind it, with a clean edge where the two meet. */
const frontBack = (z: number, at: number, front: number, back: number) =>
  Math.min(Math.max(front, at - z), Math.max(back, z - at));

/**
 * The neck opening of a woman's top: negative inside it (bare skin), else the distance to its edge
 * (Eric, Dec 23: "women's shirts being more women like").
 */
function opening(ax: number, y: number, z: number, cut: Neckline): number {
  switch (cut) {
    case 'v':
      return frontBack(z, -0.03, Math.max((ax - 0.012 - (y - 1.425) * 0.72) * 0.81, 1.42 - y), 1.565 - y);
    case 'blouse':
      return frontBack(z, -0.03, Math.max((ax - 0.008 - (y - 1.45) * 0.62) * 0.85, 1.445 - y), 1.58 - y);
    case 'scoop':
      return frontBack(z, -0.03, (Math.hypot(ax / 0.125, (y - 1.6) / 0.165) - 1) * 0.125, 1.56 - y);
    case 'square':
      return frontBack(z, -0.03, Math.max(ax - 0.118, 1.462 - y), 1.55 - y);
    case 'tank':
      // Straps: the neck and the arm holes are both cut away.
      return Math.min(
        frontBack(z, -0.02, (Math.hypot(ax / 0.105, (y - 1.6) / 0.15) - 1) * 0.105, 1.53 - y),
        Math.max(0.158 + Math.max(0, 1.5 - y) * 0.9 - ax, 1.4 - y),
      );
    case 'off':
      return 1.468 + (z < 0 ? 0.02 : 0) - y;
  }
}
/** The band sewn round each opening: how wide, and how far it stands off the shirt. */
const TRIM: Record<Neckline, readonly [number, number]> = {
  v: [0.018, 0.007],
  scoop: [0.018, 0.007],
  square: [0.018, 0.007],
  tank: [0.018, 0.007],
  blouse: [0.036, 0.013],
  off: [0.045, 0.012],
};

/** The shirt itself: its surface and colour slot, with the neckline cut out of it. */
function shirtSdf(x: number, y: number, z: number, v: Variant, t: number): number {
  const ax = Math.abs(x);
  const cut = v.neckline;
  if (cut) {
    const o = opening(ax, y, z, cut);
    out.over = -o;
    out.skin = 0;
    if (o < 0) {
      out.slot = Slot.skin;
      return t + Math.min(0.008, -o); // skin lies a little under the cloth
    }
    const [wide, th] = TRIM[cut];
    if (o < wide) {
      out.slot = Slot.topDark;
      return t - th - (cut === 'off' ? 0.005 * Math.sin(Math.atan2(x, z) * 26) : 0); // a ruffle
    }
    if (cut === 'blouse' && z > 0 && ax < 0.011) {
      out.slot = Slot.topDark; // the button line
      return t - 0.004;
    }
  }
  const hem = v.loose ? HEM_LOOSE : HEM_TUCKED;
  if (!cut && y > 1.585 && ax < 0.078)
    out.slot = Slot.topRing; // crew collar ring
  else if (v.shirt === 1 && Math.floor((y + 1) * 14) % 2 === 0 && y > 1.1 && y < 1.55)
    out.slot = Slot.topRing; // stripes
  else if (v.shirt === 2 && v.wear !== 'hoodie' && z > 0 && ax < 0.008 && y < 1.585)
    out.slot = Slot.topDark; // zip
  else if (v.loose && y < hem + (v.shirt === 2 ? 0.05 : 0.02))
    out.slot = v.shirt === 2 ? Slot.topDark : Slot.topRing; // the hem
  else if (!v.vest && Math.abs(ax - 0.205) < 0.006 && y < 1.5 && Math.abs(z) < 0.04)
    out.slot = Slot.topRing; // side seams
  else out.slot = Slot.top;
  if (fine.on && !v.vest) {
    const stitched = !['turnout', 'robe', 'judge'].includes(v.wear ?? '');
    // Two rows of stitches over the hem and round the neck, as on a real shirt.
    if (stitched && v.loose && v.shirt !== 2 && twin(y - hem - 0.026, x, 0.004)) out.slot = Slot.topStitch;
    else if (v.shirt === 2 && v.wear !== 'hoodie' && z > 0 && ax < 0.011 && y < 1.585)
      out.slot = ax < 0.004 && Math.floor(y * 130) % 2 ? Slot.wearLight : Slot.topDark; // zip teeth
    // A checked work shirt under the quilted vest.
    else if (v.wear === 'quilted') plaid(x, y);
  }
  return t;
}

function spineSdf(x: number, y: number, z: number, v: Variant): number {
  const t = trunk(x, y, z, v);
  if (v.bare) {
    // The belly tucks in under itself, so no hem shows where the trunk meets the hips.
    out.slot = skinAt(z > 0 ? CUTS.front : CUTS.back, x, y);
    return t + 0.02 * Math.max(0, Math.min(1, (1.12 - y) / 0.07));
  }
  if (v.vest) {
    // The plates are flat, and where a belly is rounder than they are the vest goes over it.
    const plate = rbox(x, y, 0, 0, 1.41, 0, 0.243, 0.19, 1, 0.075);
    const over = plate < 0 ? t - 0.016 * Math.min(1, 0.3 - plate / 0.012) : 1;
    const vd = Math.min(rbox(x, y, z, 0, 1.41, 0, 0.243, 0.19, 0.14, 0.075), over);
    if (vd < t) {
      out.slot = Slot.vest;
      // Rows of webbing sewn down every few centimetres, and the edge of the front plate.
      if (fine.on) {
        const row = (y - 1.235) % 0.042;
        const web = y > 1.235 && y < 1.4 && Math.abs(x) < 0.18 && row < 0.02;
        if (web && (row < 0.0035 || row > 0.0165 || Math.abs((Math.abs(x) % 0.045) - 0.0225) < 0.0022))
          out.slot = Slot.wearDark;
        if (Math.abs(rbox(x, y, 0, 0, 1.4, 0, 0.196, 0.172, 1, 0.05)) < 0.0028) out.slot = Slot.wearDark;
      }
      return vd;
    }
    if (fine.on && z > 0) {
      const d = shirtSdf(x, y, z, v, t);
      if (Math.abs(Math.abs(x) - 0.017) < 0.0018) out.slot = Slot.topStitch; // the button strip
      if (Math.hypot(x, ((y + 0.02) % 0.062) - 0.03) < 0.006) out.slot = Slot.wearLight;
      return d;
    }
  }
  // A tucked shirt goes in behind the belt, or its front comes down over the buckle as they lean.
  const tuck = v.loose || z < 0 ? 0 : 0.015 * Math.max(0, Math.min(1, (1.115 - y) / 0.06));
  // (Pulled in from the front only: taken off all round, its hem ended above the belt.)
  const d = shirtSdf(x, y, z, v, tuck ? trunk(x, y, z + tuck, v) : t);
  return v.wear && v.wear !== 'tee' ? wearOver(x, y, z, v, t, d) : d;
}

/**
 * Clothes worn over the shirt are part of the trunk's sculpt, not flat boards stuck on: each piece
 * is the body's own surface pushed out a few millimetres inside its outline, so it fits a big belly,
 * a woman's chest or a slim build alike, and a round tears through it like through the shirt
 * (Eric, Dec 20: "more detail and fitting to their body").
 */
const shape = (v: Variant) =>
  `${v.belly}${v.fem ? `f${v.bust ?? 1}` : ''}${v.old ? 'o' : ''}${v.loose ? 'l' : ''}`;
/** The tiers of a judge's lace, from the lowest up: where each starts and ends, and half its width. */
const LACE = [
  [1.47, 1.34, 0.058],
  [1.53, 1.41, 0.05],
  [1.57, 1.48, 0.04],
] as const;
const FRONT = new Map<string, Map<number, number>>();
/** The body being sampled and its fronts: naming it afresh for each of 100,000 points cost more than the maths. */
let frontOf: Variant | null = null;
let fronts = new Map<number, number>();
/** The height of the arm in the arm hole of a vest. */
const ARM_Y = 1.47;
/**
 * Letters written on a uniform, as the strokes of a pen four units high from the bottom left: painted into the
 * cloth, so they fold and tear with it. The last number is how wide the letter is.
 */
const LETTERS: Record<string, readonly [readonly (readonly number[])[], number]> = {
  A: [
    [
      [0, 0, 1, 4, 2, 0],
      [0.4, 1.3, 1.6, 1.3],
    ],
    2,
  ],
  C: [[[2, 3.3, 1.4, 4, 0.6, 4, 0, 3.3, 0, 0.7, 0.6, 0, 1.4, 0, 2, 0.7]], 2],
  D: [[[0, 0, 0, 4, 1.2, 4, 2, 3.1, 2, 0.9, 1.2, 0, 0, 0]], 2],
  E: [
    [
      [1.9, 4, 0, 4, 0, 0, 1.9, 0],
      [0, 2, 1.6, 2],
    ],
    2,
  ],
  I: [[[0, 0, 0, 4]], 0],
  L: [[[0, 4, 0, 0, 1.9, 0]], 2],
  M: [[[0, 0, 0, 4, 1.6, 1.4, 3.2, 4, 3.2, 0]], 3.2],
  P: [[[0, 0, 0, 4, 1.3, 4, 2, 3.4, 2, 2.4, 1.3, 1.8, 0, 1.8]], 2],
  S: [
    [[2, 3.4, 1.4, 4, 0.6, 4, 0, 3.4, 0, 2.6, 0.6, 2.1, 1.4, 1.9, 2, 1.4, 2, 0.6, 1.4, 0, 0.6, 0, 0, 0.6]],
    2,
  ],
  V: [[[0, 4, 1, 0, 2, 4]], 2],
  ' ': [[], 0.6],
};
/** From one letter to the next, and half as thick as a stroke is. */
const [SPACED, STROKE] = [1.9, 0.5];
const written = new Map<string, { lines: number[][]; wide: number }>();
/** Whether a spot is on `text`, written round (0, 0) with x to the reader's right; `w` and `h` are one unit of a letter. */
export function lettered(text: string, x: number, y: number, w: number, h: number): boolean {
  let t = written.get(text);
  if (!t) {
    t = { lines: [], wide: -SPACED };
    for (const l of text) {
      const [strokes, wide] = LETTERS[l]!;
      const from = t.wide + SPACED;
      for (const s of strokes)
        for (let i = 0; i + 3 < s.length; i += 2)
          t.lines.push([from + s[i]!, s[i + 1]!, from + s[i + 2]!, s[i + 3]!]);
      t.wide = from + wide;
    }
    written.set(text, t);
  }
  const px = x / w + t.wide / 2;
  const py = y / h + 2;
  if (py < -STROKE || py > 4 + STROKE || px < -STROKE || px > t.wide + STROKE) return false;
  return t.lines.some(([ax, ay, bx, by]) => {
    const [dx, dy] = [bx! - ax!, by! - ay!];
    const k = Math.max(0, Math.min(1, ((px - ax!) * dx + (py - ay!) * dy) / (dx * dx + dy * dy)));
    return Math.hypot(px - ax! - dx * k, py - ay! - dy * k) < STROKE;
  });
}
/** The six-armed star on the ambulance's doors (ambulance.ts). */
function sixArms(x: number, y: number, r: number): boolean {
  for (const a of [0, Math.PI / 3, -Math.PI / 3]) {
    const [c, s] = [Math.cos(a), Math.sin(a)];
    if (Math.abs(x * c + y * s) < r * 0.27 && Math.abs(y * c - x * s) < r) return true;
  }
  return false;
}
function wearOver(x: number, y: number, z: number, v: Variant, t: number, shirt: number): number {
  const ax = Math.abs(x);
  let d = shirt;
  // A piece: inside `region` (negative inside) the surface stands `th` proud of the body.
  // It rises over its last centimetre, so an edge is a clean line in the clothes' picture and not a step the
  // sculpt's grid cuts into teeth (Eric, Dec 26: vests had ragged, pointed edges).
  const put = (region: number, th: number, slot: number) => {
    if (region >= 0) return;
    const g = d + (t - th - d) * Math.min(1, 0.3 - region / 0.012);
    if (g < d) {
      d = g;
      out.slot = slot;
    }
  };
  // A small bump sculpted on (buttons, knots, the hood).
  const lump = (g: number, slot: number) => {
    if (g < d) {
      d = g;
      out.slot = slot;
    }
  };
  const front = -z;
  // Where the trunk's front is at height `y` near the middle, so buttons sit on the cloth.
  const frontAt = (yy: number) => {
    if (v !== frontOf) {
      frontOf = v;
      const key = shape(v);
      fronts = FRONT.get(key) ?? new Map();
      FRONT.set(key, fronts);
    }
    const known = fronts.get(yy);
    if (known !== undefined) return known;
    let zz = 0.35;
    for (let i = 0; i < 40 && zz > 0; i++) {
      const s = trunk(0.03, yy, zz, v);
      if (s < 0.002) break;
      zz -= s;
    }
    fronts.set(yy, zz + 0.004);
    return zz + 0.004;
  };
  const band = (y0: number, y1: number) => Math.max(y - y1, y0 - y);
  /** Something flat on the front that only the picture shows, over whatever is there. */
  const draw = (on: boolean, slot: number) => {
    if (on && fine.on && z > 0 && out.slot !== Slot.skin) out.slot = slot;
  };
  /** The outline of a patch pocket: `w` by `h` from its middle, a little rounded. */
  const pocket = (cx: number, cy: number, w: number, h: number) => rbox(x, y, 0, cx, cy, 0, w, h, 1, 0.012);
  // A sleeveless vest: the whole trunk from the belt up, cut away round the arms and the neck.
  // The arm holes go round the arm: a flat cut down to the side left a point sticking out under each one.
  // One curve from the shoulder down to the side: two shapes put together left a step in it.
  const armhole = (0.188 + 5 * Math.max(0, ARM_Y - y) ** 2 - ax) * 0.8;
  const vest = Math.max(band(1.1, 1.575), -armhole, y > 1.52 ? 0.11 - Math.hypot(x, z) : -1);
  /** Bare skin in the neck of a woman's top: nothing that is sewn on the shirt runs on over it. */
  const skinHere = v.neckline ? 0.004 - opening(ax, y, z, v.neckline) : -1;
  switch (v.wear) {
    case 'hivis':
      put(vest, 0.012, Slot.wear);
      if (!v.neckline) [out.over, out.skin] = [vest, 0]; // for a clean edge (edges.ts)
      for (const y0 of [1.2, 1.34]) put(Math.max(vest, band(y0, y0 + 0.035)), 0.017, Slot.wearLight);
      draw(ax < 0.007 && y > 1.1 && y < 1.53, Slot.wearDark); // zip
      draw(Math.abs(pocket(0.1, 1.44, 0.036, 0.04)) < 0.0025, Slot.wearDark);
      draw(d === shirt ? false : Math.abs(vest + 0.009) < 0.004, Slot.wearDark); // bound edges
      break;
    case 'turnout': {
      // A firefighter's coat: thick, with two rings of tape, a storm flap shut with clasps, a stand-up collar.
      put(Math.max(band(HEM_LOOSE, 1.6), y > 1.5 ? 0.09 - Math.hypot(x, z) : -1), 0.017, Slot.top);
      for (const y0 of [1.15, 1.4]) {
        put(band(y0, y0 + 0.058), 0.021, Slot.wear);
        put(band(y0 + 0.021, y0 + 0.037), 0.023, Slot.wearLight);
      }
      put(Math.max(front, ax - 0.034, band(HEM_LOOSE, 1.56)), 0.024, Slot.topDark);
      for (const by of [1.27, 1.34, 1.49])
        put(Math.max(front, ax - 0.048, band(by, by + 0.022)), 0.033, Slot.wearDark);
      put(Math.max(band(1.545, 1.635), Math.hypot(x, z + 0.01) - 0.15), 0.03, Slot.topDark);
      break;
    }
    case 'bartender':
    case 'biker': {
      // Open down the front in a V that shows the shirt.
      const open = (v.wear === 'biker' ? 0.05 : 0.03) + Math.max(0, y - 1.3) * 0.45 - ax;
      put(Math.max(vest, z > 0 ? open : -1), 0.012, Slot.wear);
      if (!v.neckline) [out.over, out.skin] = [Math.max(vest, z > 0 ? open : -1), 0];
      if (v.wear === 'bartender')
        for (const by of [1.17, 1.24, 1.31]) lump(sph(x, y, z, 0.06, by, frontAt(y), 0.013), Slot.wearAccent);
      else {
        put(Math.max(z, Math.hypot(x, y - 1.36) - 0.085), 0.016, Slot.wearAccent); // the club patch
        if (fine.on && z < 0) {
          const [r, up] = [Math.hypot(x, y - 1.36), y - 1.36];
          const wing = Math.abs(up - 0.012 + ax * 0.25) < 0.02 - ax * 0.2 && ax > 0.018;
          if (r < 0.085 && (Math.abs(r - 0.072) < 0.005 || wing || Math.hypot(x, (up + 0.006) * 0.8) < 0.022))
            out.slot = Slot.wearDark;
        }
      }
      const own = out.slot === Slot.wear;
      draw(own && Math.abs(vest + 0.01) < 0.0022, Slot.wearDark);
      draw(own && z > 0 && Math.abs(open + 0.011) < 0.0022, Slot.wearDark);
      draw(own && Math.abs(ax - 0.1) < 0.034 && Math.abs(y - 1.2 - ax * 0.12) < 0.0035, Slot.wearDark); // pockets
      draw(
        own && v.wear === 'biker' && Math.abs(ax - 0.1) < 0.03 && Math.abs(y - 1.42) < 0.004,
        Slot.wearLight,
      );
      break;
    }
    case 'apron':
      put(Math.max(front, ax - 0.13, band(1.03, 1.42)), 0.01, Slot.wear); // the bib
      // Straps over the shoulders, that cross behind and end in the strings tied round the waist.
      put(Math.max(Math.abs(ax - 0.1) - 0.014, 1.42 - y, -z - 0.06), 0.008, Slot.wear);
      for (const s of [1, -1])
        put(Math.max(z + 0.03, Math.abs(s * x - 0.1 + (1.56 - y) * 0.42) - 0.014, 1.1 - y), 0.008, Slot.wear);
      put(Math.max(z - 0.09, band(1.092, 1.116)), 0.009, Slot.wear);
      if (z < 0) {
        const back = -waistHalf(1.1, v)[1] + 0.012 * v.belly - 0.012;
        for (const s of [1, -1]) lump(ell(x, y, z, s * 0.036, 1.112, back, 0.034, 0.018, 0.012), Slot.wear);
        lump(sph(x, y, z, 0, 1.105, back - 0.004, 0.014), Slot.wearDark);
      }
      put(Math.max(front, Math.abs(x - 0.075) - 0.03, band(1.3, 1.35)), 0.016, Slot.wearLight); // name tag
      draw(Math.abs(x - 0.075) < 0.02 && Math.abs(y - 1.322) < 0.0035, Slot.wearDark);
      if (out.slot === Slot.wear) {
        draw(ax < 0.13 && Math.abs(Math.max(ax - 0.118, y - 1.408)) < 0.0022, Slot.wearDark); // its hem
        draw(
          Math.abs(pocket(0, 1.15, 0.075, 0.05)) < 0.003 || (ax < 0.0022 && y > 1.1 && y < 1.2),
          Slot.wearDark,
        );
      }
      break;
    case 'suit': {
      const vee = ax - Math.max(0, y - 1.34) * 0.42; // the open neck of the jacket
      put(Math.max(front, vee, 1.34 - y), 0.004, Slot.wearLight); // the white shirt
      put(Math.max(front, ax - 0.016 - (1.56 - y) * 0.04, band(1.22, 1.575)), 0.012, Slot.wearAccent); // tie
      put(Math.max(front, Math.abs(vee - 0.028) - 0.022, 1.3 - y), 0.01, Slot.topDark); // lapels
      for (const by of [1.15, 1.23]) lump(sph(x, y, z, 0, by, frontAt(y), 0.015), Slot.wearDark);
      if (out.slot === Slot.wearAccent)
        draw((y * 38 + x * 38) % 1 < 0.28, Slot.wearLight); // a striped tie
      else if (out.slot === Slot.top || out.slot === Slot.topRing) {
        draw(y < 1.32 && Math.abs(x + 0.004) < 0.0022, Slot.wearDark); // where it closes
        draw(Math.abs(ax - 0.112) < 0.042 && Math.abs(y - 1.17) < 0.0035, Slot.wearDark); // pockets
        draw(Math.abs(ax - 0.112) < 0.042 && Math.abs(y - 1.15) < 0.0018, Slot.topStitch);
        // The breast pocket and its handkerchief.
        draw(Math.abs(x - 0.115) < 0.026 && Math.abs(y - 1.405) < 0.004, Slot.wearDark);
        draw(Math.abs(x - 0.115) < 0.02 - (y - 1.409) * 0.5 && y > 1.409 && y < 1.43, Slot.wearLight);
      }
      if (fine.on && z < 0 && ax < 0.0025 && y < 1.2) out.slot = Slot.wearDark; // the vent
      break;
    }
    case 'cardigan':
      put(
        Math.max(front, Math.abs(ax - 0.035) - 0.014, band(HEM_LOOSE, 1.585), skinHere),
        0.009,
        Slot.topDark,
      ); // the button bands
      put(Math.max(front, Math.abs(ax - 0.11) - 0.045, band(1.11, 1.19)), 0.008, Slot.topDark); // pockets
      draw(Math.abs(ax - 0.11) < 0.045 && Math.abs(y - 1.176) < 0.0025, Slot.topStitch);
      for (let i = v.neckline && opening(0.035, 1.455, 0.1, v.neckline) < 0 ? 1 : 0; i < 4; i++)
        lump(sph(x, y, z, 0.035, 1.47 - i * 0.09, frontAt(1.47 - i * 0.09), 0.013), Slot.wearLight);
      break;
    case 'western': {
      // A dark yoke dipping to a point over each side of the chest, pale piping, pearl snaps.
      const yoke = (yy: number) => 1.475 + Math.abs(ax - 0.1) * 0.4 - yy;
      put(Math.max(yoke(y), y - 1.585), 0.007, Slot.wear);
      put(Math.abs(yoke(y)) - 0.007, 0.01, Slot.wearLight);
      put(Math.max(front, ax - 0.016, band(HEM_LOOSE, 1.56)), 0.008, Slot.topDark);
      for (let i = 0; i < 5; i++)
        lump(sph(x, y, z, 0, 1.52 - i * 0.09, frontAt(1.52 - i * 0.09), 0.013), Slot.wearLight);
      draw(
        Math.abs(ax - 0.1) < 0.034 && Math.abs(y - 1.4 + Math.abs(ax - 0.1) * 0.3) < 0.004,
        Slot.wearLight,
      ); // smile pockets
      // A red neckerchief, knotted.
      put(Math.max(band(1.545, 1.62), Math.hypot(x, z + 0.01) - 0.14), 0.022, Slot.wearAccent);
      lump(ell(x, y, z, 0.03, 1.535, frontAt(1.53) + 0.008, 0.026, 0.034, 0.018), Slot.wearAccent);
      break;
    }
    case 'quilted': {
      // A padded sleeveless vest, open down the middle over the shirt: stitched in fat rows.
      const row = 0.004 * Math.abs(Math.sin((y - 1.1) * 40));
      const gap = z > 0 ? 0.022 + Math.max(0, y - 1.42) * 0.5 - ax : -1;
      put(Math.max(vest, gap), (v.fem ? 0.007 : 0.017) + row, Slot.wear);
      if (fine.on && out.slot === Slot.wear && Math.abs((((y - 1.1) * 40) / Math.PI) % 1) < 0.07)
        out.slot = Slot.wearDark; // the stitching between the rows
      put(Math.max(vest, Math.abs(gap) - 0.006, front), v.fem ? 0.01 : 0.02, Slot.wearDark);
      put(Math.max(front, ax - 0.012, band(HEM_LOOSE, 1.56)), 0.006, Slot.topDark);
      put(Math.max(band(1.55, 1.61), Math.hypot(x, z + 0.01) - 0.13), 0.018, Slot.topDark); // the shirt's collar
      break;
    }
    case 'sweatshirt':
      put(Math.max(band(1.565, 1.615), Math.hypot(x, z + 0.01) - 0.135), 0.018, Slot.topDark); // ribbed neck
      put(band(HEM_LOOSE, HEM_LOOSE + 0.045), 0.01, Slot.topDark); // and hem
      put(Math.max(front, Math.abs(x) - 0.09, band(1.545, 1.565)), 0.006, Slot.topDark);
      // The little V sewn under the neck, and the slanted seams of the sleeves.
      draw(Math.abs(1.545 - y - (0.03 - ax)) < 0.003 && ax < 0.03, Slot.topStitch);
      break;
    case 'workwear':
      put(Math.max(front, ax - 0.014, band(HEM_LOOSE, 1.57)), 0.007, Slot.topDark);
      for (let i = 0; i < 4; i++)
        lump(sph(x, y, z, 0, 1.5 - i * 0.1, frontAt(1.5 - i * 0.1), 0.01), Slot.wearDark);
      put(Math.max(front, Math.abs(ax - 0.1) - 0.045, band(1.31, 1.42)), 0.009, Slot.wearDark); // pockets
      put(Math.max(front, Math.abs(ax - 0.1) - 0.047, band(1.385, 1.42)), 0.013, Slot.top); // their flaps
      draw(
        Math.abs(pocket(ax > 0 ? Math.sign(x) * 0.1 : 0, 1.365, 0.04, 0.05)) < 0.002 && y < 1.385,
        Slot.topStitch,
      );
      for (const s of [1, -1]) draw(Math.hypot(x - s * 0.1, y - 1.395) < 0.0055, Slot.wearDark);
      draw(Math.abs(x + 0.1) < 0.034 && Math.abs(y - 1.442) < 0.012, Slot.wearLight); // a name patch
      draw(
        Math.abs(x + 0.1) < 0.022 && Math.abs(y - 1.442 - 0.003 * Math.sin(x * 420)) < 0.0028,
        Slot.wearDark,
      );
      put(Math.max(band(1.55, 1.61), Math.hypot(x, z + 0.01) - 0.13), 0.018, Slot.topDark); // the collar
      break;
    case 'medic': {
      // A pressed uniform shirt: button strip, two pockets with flaps, a seam over the shoulder blades.
      put(Math.max(front, ax - 0.014, band(HEM_LOOSE, 1.57)), 0.007, Slot.top);
      for (let i = 0; i < 5; i++)
        lump(sph(x, y, z, 0, 1.5 - i * 0.085, frontAt(1.5 - i * 0.085), 0.009), Slot.wearDark);
      put(Math.max(front, Math.abs(ax - 0.1) - 0.045, band(1.3, 1.41)), 0.009, Slot.top);
      put(Math.max(front, Math.abs(ax - 0.1) - 0.047, band(1.375, 1.41)), 0.013, Slot.topDark);
      draw(Math.abs(ax - 0.0165) < 0.0022 && y < 1.55, Slot.topStitch);
      draw(Math.abs(pocket(Math.sign(x) * 0.1, 1.355, 0.041, 0.051)) < 0.0022 && y < 1.375, Slot.topStitch);
      for (const s of [1, -1]) draw(Math.hypot(x - s * 0.1, y - 1.388) < 0.0055, Slot.wearDark);
      if (fine.on && z < 0 && Math.abs(y - 1.5) < 0.0022) out.slot = Slot.topStitch;
      // Over each shoulder a navy strap with two gold bars.
      put(Math.max(Math.abs(z) - 0.036, 0.1 - ax, 1.5 - y), 0.012, Slot.wear);
      if (fine.on && out.slot === Slot.wear && (Math.abs(ax - 0.155) < 0.005 || Math.abs(ax - 0.175) < 0.005))
        out.slot = Slot.wearAccent;
      // Name plate on the right, gold shield with a navy star on the left.
      put(Math.max(front, Math.abs(x + 0.1) - 0.056, band(1.425, 1.465)), 0.012, Slot.wear);
      draw(lettered('EMS', x + 0.1, y - 1.445, 0.0068, 0.0066), Slot.wearLight);
      put(
        Math.max(front, Math.abs(x - 0.1) - 0.027, y - 1.488, 1.418 - y + Math.abs(x - 0.1) * 0.9),
        0.014,
        Slot.wearAccent,
      );
      draw(sixArms(x - 0.1, y - 1.46, 0.017), Slot.wear);
      // Across the back, to be read from the far side of a road.
      if (fine.on && z < 0) {
        if (lettered('MEDIC', -x, y - 1.385, 0.0145, 0.0205)) out.slot = Slot.wear;
        else if (lettered('PAID LEAVE', -x, y - 1.47, 0.0068, 0.0078)) out.slot = Slot.wear;
        else if (ax < 0.138 && Math.abs(y - 1.315) < 0.006) out.slot = Slot.wearAccent;
      }
      put(Math.max(band(1.55, 1.61), Math.hypot(x, z + 0.01) - 0.13), 0.018, Slot.topDark); // the collar
      // A stethoscope: down from the neck on both sides, together at the breastbone, the disc at its end.
      const tube = y > 1.4 ? Math.abs(ax - 0.062 * Math.min(1, (y - 1.4) / 0.1)) : ax;
      put(Math.max(front, tube - 0.0085, band(1.29, 1.6)), 0.024, Slot.wearDark);
      lump(ell(x, y, z, 0, 1.275, frontAt(1.275) + 0.012, 0.024, 0.026, 0.014), Slot.wearLight);
      draw(Math.hypot(x, y - 1.275) < 0.011, Slot.wearDark);
      break;
    }
    case 'polo':
      put(Math.max(front, ax - 0.014, band(1.44, 1.6)), 0.007, Slot.topDark); // the placket
      for (let i = 0; i < 3; i++)
        lump(sph(x, y, z, 0, 1.56 - i * 0.045, frontAt(1.56 - i * 0.045), 0.011), Slot.wearLight);
      put(Math.max(band(1.55, 1.62), Math.hypot(x, z + 0.01) - 0.13), 0.02, Slot.topRing); // the collar
      draw(Math.hypot(x - 0.1, (y - 1.42) * 0.8) < 0.009, Slot.wearLight); // a little crest
      break;
    case 'hoodie':
      lump(ell(x, y, z, 0, 1.58, -0.11, 0.15, 0.06, 0.07), Slot.topDark); // the hood, down
      put(Math.max(front, ax - 0.12, band(1.1, 1.21)), 0.012, Slot.topDark); // the front pocket
      put(Math.max(front, Math.abs(ax - 0.035) - 0.006, band(1.42, 1.575)), 0.01, Slot.wearLight); // strings
      // The slanted mouths of the pocket, stitched.
      draw(Math.abs(ax - 0.112 + (y - 1.12) * 0.35) < 0.003 && y > 1.11 && y < 1.205, Slot.topStitch);
      draw(ax < 0.085 && Math.abs(y - 1.203) < 0.002, Slot.topStitch);
      break;
    case 'robe': {
      // A wrap-over front: one flap's edge runs from the neck down across the chest.
      const edge = x - (1.6 - y) * 0.32 + 0.03;
      put(Math.max(front, Math.abs(edge) - 0.016, 1.15 - y), 0.01, Slot.topDark);
      draw(edge > 0.02 && Math.abs(edge - 0.03) < 0.0025 && y > 1.15, Slot.topStitch);
      draw(Math.abs(pocket(0.11, 1.38, 0.036, 0.036)) < 0.0028, Slot.topDark);
      put(band(1.1, 1.15), 0.016, Slot.topDark); // the sash
      lump(ell(x, y, z, 0.1, 1.12, 0.14 + 0.02 * v.belly, 0.04, 0.03, 0.03), Slot.topDark); // the knot
      break;
    }
    case 'judge': {
      // A judge's gown: gathered into a yoke, it hangs from the chest without a waist. Open at the neck.
      const vee = (ax - 0.014 - Math.max(0, y - 1.385) * 0.62) * 0.85;
      const neck = Math.hypot(x, z + 0.01);
      const shirtHere = z > 0 && vee < 0 && y > 1.36;
      put(Math.max(front, vee - 0.02, 1.34 - y), 0.004, Slot.wearLight); // the white shirt
      put(Math.max(band(1.545, 1.625), neck - 0.135), 0.02, Slot.wearLight); // and its collar
      const collar = d;
      // From the belly down it goes in under the skirt (skirt.ts), at so flat an angle that no edge shows.
      const yoke = 1.475 - y;
      const fall = Math.min(1, Math.max(0, yoke / 0.26));
      const fold = foldAt(Math.atan2(x, z), GOWN_FOLDS);
      const gown = Math.max(1.03 - y, y - 1.6, shirtHere ? -vee : -1, y > 1.5 ? 0.112 - neck : -1);
      const deep = 0.003 + 0.006 * fall;
      put(gown, 0.012 + 0.031 * fall + deep * fold * Math.min(1, Math.max(0, yoke / 0.05)), Slot.top);
      put(Math.max(gown, front, vee - 0.022), 0.017, Slot.top); // the facing round the opening
      // Which is which goes by the outline: where the two are equally high the edge came out in teeth.
      if (shirtHere) out.slot = Slot.wearLight;
      else if (d < collar || y < 1.5) {
        out.slot = Slot.top;
        if (fine.on) {
          if (yoke > 0.004 && fold < -0.6) out.slot = Slot.topRing;
          if (Math.abs(yoke) < 0.0024 && (z < 0 || vee > 0.03)) out.slot = Slot.topStitch;
          if (z > 0 && ((ax < 0.0026 && y < 1.36) || Math.abs(vee - 0.024) < 0.0024))
            out.slot = Slot.topStitch;
        }
      }
      if (v.fem) {
        // Three falls of white lace from the collar, each scalloped at its edge.
        for (const [top, low, half] of LACE) {
          const k = Math.min(1, Math.max(0, (top - y) / (top - low)));
          const frill = Math.cos(x * 260);
          const edge = low - 0.006 * frill + 0.25 * ax - y;
          const lace = Math.max(front, ax - half * (0.45 + 0.55 * k), y - top, edge);
          put(lace, 0.024 + 0.02 * k + 0.0025 * frill, Slot.wearLight);
          draw(
            lace < 0 && (edge > -0.0055 || (Math.abs(edge + 0.016) < 0.003 && frill > 0.3)),
            Slot.wearAccent,
          );
        }
      } else {
        // A tie, and the two points of the collar over it.
        const tie = Math.max(
          front,
          ax - 0.018 - Math.max(0, 1.53 - y) * 0.06,
          band(1.362, 1.57),
          vee - 0.004,
        );
        put(tie, 0.013, Slot.wearAccent);
        put(Math.max(front, ax - 0.02, band(1.525, 1.565)), 0.021, Slot.wearAccent); // its knot
        const point = Math.max(
          front,
          0.014 + (1.58 - y) * 0.5 - ax,
          ax - 0.085,
          1.5 + (0.085 - ax) * 0.2 - y,
          y - 1.6,
        );
        put(point, 0.022, Slot.wearLight);
        draw(point < 0 && point > -0.004, Slot.wearDark);
      }
      break;
    }
    case 'tank':
      // "A stained tank top": blotches a shade darker, part of the cloth.
      if (z > 0)
        for (const [cx, cy, r] of [
          [0.05, 1.22, 0.045],
          [0.09, 1.19, 0.03],
          [0.015, 1.26, 0.025],
          [-0.07, 1.38, 0.03],
          [-0.045, 1.405, 0.02],
        ] as const)
          if (out.slot !== Slot.skin && Math.hypot(x - cx, y - cy) + vnoise(x * 60, y * 60, 0) * 0.012 < r)
            out.slot = Slot.wearDark;
      break;
    default:
      break;
  }
  return d;
}

/**
 * The waistband and pelvis (Eric, Dec 23: "the blockyness of the waist and belt"). The waist oval of the
 * trunk runs on through a slim belt and swells into two round hips that sit over the tops of the legs,
 * so there is no box and no ledge. The hips are drawn wider than the trunk (`CHUNK` in body.ts: 1.5
 * against 1.36), which `TRUNK_TO_HIPS` undoes.
 */
const TRUNK_TO_HIPS = 1.36 / 1.5;
const BELT_Y = 1.06;
/** One round hip over each leg, a seat behind, and the waist (`round`) blended into them. */
function hipShape(ax: number, y: number, z: number, v: Variant, round: number): number {
  const girl = v.fem ? 0.012 : 0;
  let pelvis = ell(ax, y, z, 0.082 + girl * 0.4, 0.925, 0.002, 0.099 + girl, 0.13, 0.1);
  pelvis = smin(pelvis, ell(ax, y, z, 0.06, 0.95, -0.036, 0.085 + girl, 0.085, 0.076 + girl), 0.03);
  return smin(pelvis, Math.max(round, 0.96 - y, y - 1.085), 0.07);
}
function hipsSdf(x: number, y: number, z: number, v: Variant): number {
  const ax = Math.abs(x);
  const b = v.belly;
  const [wx, wz] = waistHalf(1.05 + (y - BELT_Y) / 0.9 + 0.011, v);
  const waistZ = wz * TRUNK_TO_HIPS;
  const round = oval(x, z - 0.011 * b, wx * TRUNK_TO_HIPS, waistZ);
  let pelvis = hipShape(ax, y, z, v, round);
  // Under a loose shirt they draw in, so they stay inside it when it leans or turns with the chest.
  if (v.loose) pelvis += 0.03 * Math.min(1, Math.max(0, (y - 0.965) / 0.045));
  if (v.bare) {
    out.slot = skinAt(CUTS.hips, x, y);
    return pelvis;
  }
  /** Trousers: the front fly and pockets, and behind the yoke and two patch pockets, all sewn in thread. */
  const trousers = () => {
    out.slot = Slot.bottom;
    if (!fine.on) return;
    if (v.wear === 'robe' || v.wear === 'judge') {
      if (y > 0.94) out.slot = Slot.top; // no strip of trousers between the sash and the skirt
      return;
    }
    if (z > 0) {
      const fly =
        y > 0.945 ? Math.abs(x - 0.022) : Math.abs(Math.hypot(x, y - 0.945) - 0.022) + (x < 0 ? 1 : 0);
      const mouth = Math.hypot((ax - 0.19) / 0.085, (y - 1.055) / 0.075) - 1;
      if (Math.abs(x) < 0.0018 && y < 1.045) out.slot = Slot.bottomSeam;
      else if (fly < 0.0022) out.slot = Slot.stitch;
      else if (Math.abs(mouth) < 0.03) out.slot = Slot.bottomSeam;
      else if (Math.abs(mouth - 0.1) < 0.025) out.slot = Slot.stitch;
    } else {
      const patch = Math.max(Math.abs(ax - 0.085) - 0.042, y - 1.0, 0.915 + Math.abs(ax - 0.085) * 0.35 - y);
      if (ax < 0.002) out.slot = Slot.bottomSeam;
      else if (Math.abs(patch) < 0.0025) out.slot = Slot.bottomSeam;
      else if (Math.abs(patch + 0.007) < 0.0019) out.slot = Slot.stitch;
      else if (Math.abs(y - 1.022 + (0.1 - ax) * 0.12) < 0.0022) out.slot = Slot.stitch;
    }
  };
  if (v.loose) {
    trousers(); // the shirt hangs over the waistband: no belt to see
    return pelvis;
  }
  // A rodeo buckle the size of a saucer.
  if (v.wear === 'western') {
    const plate = ell(x, y, z, 0, BELT_Y, waistZ + 0.014 + 0.011 * b, 0.052, 0.036, 0.016);
    if (plate < pelvis) {
      out.slot = Slot.buckle;
      return plate;
    }
  }
  const half = v.vest ? 0.026 : 0.017; // the duty belt is broader
  const belt = Math.max(Math.min(round, pelvis) - 0.01 - 0.003 * b, Math.abs(y - BELT_Y) - half);
  if (belt < pelvis) {
    const mid = z > 0.06 && ax < 0.021;
    out.slot = mid ? Slot.buckle : Slot.belt;
    if (fine.on && !v.vest) {
      // A buckle is a frame with a tongue, and the belt goes through loops.
      if (mid && ax < 0.013 && Math.abs(y - BELT_Y) < 0.009 && Math.abs(y - BELT_Y) > 0.0022)
        out.slot = Slot.belt;
      else if (!mid && (Math.abs(ax - 0.095) < 0.007 || (z < 0 && ax < 0.007))) out.slot = Slot.bottom;
    }
    return belt;
  }
  trousers();
  return pelvis;
}

// ---- arms (side-local: x grows outward) ------------------------------------------------------

function shoulderSdf(x: number, y: number, z: number, v: Variant): number {
  const skin = cone(x, y, z, 0, -0.055, 0, 0, -0.3, 0, 0.072, 0.064);
  if (v.bare) {
    out.slot = limbSkin(CUTS.upper, x, y, z);
    return skin;
  }
  const gown = v.wear === 'judge';
  const sleeve = gown
    ? // Gathered at the shoulder: the folds start under the seam.
      cone(x, y, z, 0, -0.025, 0, 0, -0.3, 0, 0.083, 0.081) -
      0.003 * Math.sin(Math.atan2(x, z) * 8) * Math.min(1, Math.max(0, (-0.02 - y) / 0.06))
    : v.longSleeves
      ? cone(x, y, z, 0, -0.025, 0, 0, -0.3, 0, 0.08, 0.071)
      : cone(x, y, z, 0, -0.03, 0, 0, -0.17, 0, 0.076, 0.071);
  // A tank top has no sleeve; an off-the-shoulder one starts below the bare shoulder.
  const bare = !v.longSleeves && (v.neckline === 'tank' || (v.neckline === 'off' && y > -0.075));
  if (!bare && sleeve <= skin) {
    out.slot = !v.longSleeves && y < -0.15 ? Slot.topDark : Slot.top;
    if (fine.on && gown && y < -0.02 && Math.sin(Math.atan2(x, z) * 8) < -0.8) out.slot = Slot.topRing;
    if (fine.on && v.wear === 'quilted') {
      // Round the arm and down it; over the round top straight across, or the checks meet there in a star.
      if (y > -0.03) plaid(x, z);
      else plaid(Math.atan2(x, z) * 0.075, y * 0.8);
    }
    if (fine.on && v.wear === 'medic') {
      // The service's round patch on both sleeves, as it is drawn: arms are widened and shortened.
      const [px, py] = [(Math.atan2(x, z) - Math.PI / 2) * 0.112, (y + 0.125) * 0.72];
      const r = Math.hypot(px, py);
      if (r < 0.0665) out.slot = Slot.wearAccent;
      if (r < 0.059) out.slot = sixArms(px, py, 0.047) ? Slot.wearLight : Slot.wear;
    }
    if (fine.on && !v.longSleeves) {
      if (v.wear !== 'polo')
        out.slot = twin(y + 0.146, Math.atan2(x, z) * 0.07, 0.004) ? Slot.topStitch : Slot.top;
      else if (Math.abs(y + 0.158) < 0.003) out.slot = Slot.wearLight;
    }
    return sleeve;
  }
  out.slot = Slot.skin;
  return skin;
}

/** A judge's sleeve: a wide bell that stops short of the hand, hollow, with the shirt's white cuff in it. */
const BELL = -0.238;
function bellSdf(x: number, y: number, z: number): number {
  const a = Math.atan2(x, z);
  const down = Math.min(1, Math.max(0, y / BELL));
  const ripple = Math.sin(a * 6 + 0.8);
  const cloth = Math.max(
    cone(x, y, z, 0, 0, 0, 0.004, -0.26, -0.004, 0.077, 0.099) - 0.003 * down * ripple,
    BELL - y,
  );
  const inside = cone(x, y, z, 0.004, BELL - 0.02, -0.004, 0.002, BELL + 0.05, 0, 0.086, 0.05);
  const bell = Math.max(cloth, -inside);
  const cuff = cone(x, y, z, 0, -0.1, 0.003, 0, -0.255 - CUFF, 0.009, 0.062, 0.057);
  if (bell <= cuff) {
    out.slot = y < BELL + 0.012 ? Slot.topRing : Slot.top;
    if (fine.on && ripple < -0.75) out.slot = Slot.topRing;
    return bell;
  }
  out.slot = y < BELL ? Slot.wearLight : Slot.topRing;
  return cuff;
}
/** How much further down a sleeve goes than its cuff was first drawn. */
const CUFF = 0.026;
function elbowSdf(x: number, y: number, z: number, v: Variant): number {
  const fore = cone(x, y, z, 0, 0.0, 0, 0, -0.29, 0.01, 0.063, 0.05);
  if (v.bare) {
    out.slot = limbSkin(CUTS.fore, x, y, z);
    return fore;
  }
  if (v.wear === 'judge') {
    const bell = bellSdf(x, y, z);
    if (bell <= fore) return bell;
    out.slot = Slot.skin;
    return fore;
  }
  if (v.longSleeves) {
    const cy = y + CUFF; // the cuff's own height
    // Down to the hand: a ring of bare wrist showed between a fire coat and its glove.
    const sleeve = cone(x, y, z, 0, 0.0, 0, 0, -0.255 - CUFF, 0.009, 0.069, 0.058);
    if (sleeve <= fore) {
      out.slot =
        v.wear === 'turnout' && cy < -0.15 && cy > -0.2 ? Slot.wear : cy < -0.222 ? Slot.topDark : Slot.top;
      if (fine.on) {
        const a = Math.atan2(x, z) * 0.065; // round the arm; the outside is at 0.1
        if (v.wear === 'suit') {
          out.slot = cy < -0.247 ? Slot.wearLight : Slot.top; // the shirt's cuff looks out
          if (Math.hypot(a - 0.1, ((cy + 0.247) % 0.02) + 0.01) < 0.0058 && cy < -0.18 && cy > -0.244)
            out.slot = Slot.wearDark;
        } else if (v.wear === 'turnout' && cy < -0.166 && cy > -0.184) out.slot = Slot.wearLight;
        else if (
          v.vest ||
          v.wear === 'western' ||
          v.wear === 'workwear' ||
          v.wear === 'medic' ||
          v.wear === 'quilted'
        ) {
          if (Math.hypot(a - 0.1, cy + 0.238) < 0.0065)
            out.slot = Slot.wearLight; // the cuff's button
          else if (Math.abs(a - 0.116) < 0.002 && cy < -0.17) out.slot = Slot.topStitch;
        } else if (v.wear === 'robe' && Math.abs(cy + 0.212) < 0.0025) out.slot = Slot.topStitch;
        if (v.wear === 'quilted' && cy > -0.222) plaid(a, y * 0.8);
      }
      return sleeve;
    }
  }
  out.slot = Slot.skin;
  return fore;
}

/** How much bigger the mitten is than the mockup hand. */
const HAND_K = 1.18;
function handSdf(xs: number, y: number, z: number): number {
  // Mockup hand frame: the arm axis sits at x 0.268, the wrist at y 0.93. Scaled about the wrist.
  const qx = 0.268 + xs / HAND_K;
  const qy = y / HAND_K + 0.93;
  const qz = z / HAND_K + 0.03;
  const palm = rbox(qx, qy, qz, 0.268, 0.872, 0.04, 0.022, 0.048, 0.043, 0.016);
  // A mitten: the four fingers are one rounded block, curled a little toward the palm side.
  const fing = rbox(qx, qy, qz, 0.265, 0.808, 0.044, 0.019, 0.036, 0.04, 0.017);
  const thumb = cone(qx, qy, qz, 0.25, 0.89, 0.072, 0.24, 0.838, 0.098, 0.015, 0.013);
  out.slot = Slot.hand;
  return Math.min(smin(palm, fing, 0.012), smin(palm, thumb, 0.012)) * HAND_K;
}

// ---- legs ------------------------------------------------------------------------------------

/** The outer seam with its thread, the crease pressed into good trousers, and the big pocket on work ones. */
function legSeams(xs: number, y: number, z: number, v: Variant): void {
  const a = Math.atan2(xs, z) * 0.09; // round the leg: the outside is at 0.141, the front at 0
  const out0 = a - 0.141;
  const dressy = v.wear === 'suit' || v.wear === 'judge' || v.wear === 'bartender';
  out.slot = Math.abs(out0) < 0.0022 ? Slot.bottomSeam : Slot.bottom;
  if (v.wear === 'robe') return;
  if (v.wear === 'jogger') {
    if (Math.abs(Math.abs(out0) - 0.011) < 0.004) out.slot = Slot.wearLight; // two stripes down the side
  } else if (dressy) {
    if (Math.abs(a) < 0.0026) out.slot = Slot.bottomSeam;
  } else if (twin(out0 + 0.008, y, 0.0045)) out.slot = Slot.stitch;
  if (v.vest || v.wear === 'workwear' || v.wear === 'medic' || v.wear === 'hivis') {
    const box = Math.max(Math.abs(out0) - 0.05, y + 0.2, -0.38 - y);
    if (Math.abs(box) < 0.0032 || (box < 0 && Math.abs(y + 0.25) < 0.0032)) out.slot = Slot.bottomSeam;
    else if (box < 0 && Math.abs(y + 0.258) < 0.0025) out.slot = Slot.stitch;
    else if (box < 0 && Math.hypot(out0, (y + 0.235) * 0.6) < 0.006) out.slot = Slot.stitch;
  }
}

/** How far down the thigh underpants go. */
const SHORTS = -0.24;
function hipLegSdf(xs: number, y: number, z: number, v: Variant): number {
  const d = cone(xs, y, z, 0, 0, 0, 0, -0.45, 0.012, 0.097, 0.076);
  if (v.bare) {
    out.slot = limbSkin(CUTS.thigh, xs, y, z);
    return d;
  }
  if (v.noTrousers) {
    const thigh = cone(xs, y, z, 0, 0, 0, 0, -0.45, 0.004, 0.086, 0.062);
    const shorts = Math.max(cone(xs, y, z, 0, 0, 0, 0, -0.3, 0.004, 0.097, 0.092), SHORTS - y);
    out.slot = shorts < thigh ? (y < SHORTS + 0.022 ? Slot.bottomSeam : Slot.bottom) : Slot.skin;
    return Math.min(shorts, thigh);
  }
  out.slot = xs > 0.02 && Math.abs(z) < 0.006 ? Slot.bottomSeam : Slot.bottom; // outer seam
  if (fine.on) legSeams(xs, y, z, v);
  return d;
}

const SOLE_Y = -0.501; // knee pivot to the bottom of the shoe
/** How wide and how squashed the lower leg is drawn (`CHUNK` in body.ts): shoes are shaped as they are seen. */
const LEG_W = 1.85;
const LEG_H = 0.58;
/** Trousers stop here, over the shoe (as drawn, above the ground). */
const HEM = 0.098;
/** Feet are a size too big for them, like their hands. */
const SHOE = 1.17;
export type Shoe =
  'sneaker' | 'boot' | 'dress' | 'flat' | 'slipper' | 'bare' | 'sock' | 'sandal' | 'flipflop';
/** Half width at the heel and at the ball, where the ball is, toe height, and how far the sole sticks out. */
const LAST: Record<
  Shoe,
  { heel: number; ball: number; at: number; toe: number; welt: number; sole: number }
> = {
  sneaker: { heel: 0.084, ball: 0.098, at: 0.158, toe: 0.056, welt: 0.012, sole: 0.034 },
  boot: { heel: 0.088, ball: 0.1, at: 0.165, toe: 0.062, welt: 0.022, sole: 0.036 },
  dress: { heel: 0.076, ball: 0.084, at: 0.172, toe: 0.044, welt: 0.02, sole: 0.03 },
  flat: { heel: 0.072, ball: 0.082, at: 0.155, toe: 0.04, welt: 0.002, sole: 0.014 },
  slipper: { heel: 0.088, ball: 0.104, at: 0.15, toe: 0.062, welt: 0.012, sole: 0.024 },
  bare: { heel: 0.074, ball: 0.09, at: 0.13, toe: 0.044, welt: 0, sole: 0 },
  sock: { heel: 0.08, ball: 0.092, at: 0.152, toe: 0.05, welt: 0, sole: 0 },
  // The slab under a bare foot (see `strapped`).
  sandal: { heel: 0.09, ball: 0.106, at: 0.174, toe: 0.044, welt: 0.006, sole: 0.036 },
  flipflop: { heel: 0.088, ball: 0.106, at: 0.174, toe: 0.044, welt: 0.004, sole: 0.028 },
};
/** A bare foot on a slab, held on by straps that follow the foot. */
function strapped(x: number, h: number, z: number, kind: 'sandal' | 'flipflop'): number {
  const l = LAST[kind];
  const foot = Math.max(shoeSdf(x, h - l.sole, z, 'bare'), l.sole - 0.004 - h);
  const bend = x + 0.01 * Math.max(0, z / 0.2);
  const slab = Math.max(cone(bend, 0, z, 0, 0, -0.035, 0, 0, l.at, l.heel, l.ball) - l.welt, h - l.sole, -h);
  // How far along the foot from the middle of the nearest strap.
  let band: number;
  if (kind === 'sandal') {
    const wrap = Math.abs(h - 0.098 - 0.25 * z); // round the back of the heel
    band = Math.min(Math.abs(z - 0.142) - 0.026, Math.abs(z - 0.045 + 0.3 * (h - 0.1)) - 0.019);
    band = Math.min(band, Math.max(wrap - 0.013, z - 0.03));
  } else {
    // A V from between the first two toes back to both sides.
    const along = Math.min(1, Math.max(0, (0.205 - z) / 0.15));
    band = Math.max(Math.abs(x + 0.024 - (x < -0.024 ? -0.066 : 0.112) * along) - 0.013, 0.05 - z, z - 0.212);
  }
  const strap = Math.max(foot - 0.011, band, l.sole - 0.01 - h);
  const d = Math.min(foot, slab, strap);
  out.slot = d === strap ? Slot.strap : d === slab ? Slot.slab : Slot.skin;
  return d;
}
/** One shoe as drawn: `h` above the ground, z forward. The left foot; the inside of it is at -x. */
function shoeSdf(x: number, h: number, z: number, kind: Shoe): number {
  if (kind === 'sandal' || kind === 'flipflop') return strapped(x, h, z, kind);
  const l = LAST[kind];
  const ax = Math.abs(x);
  // The outline of the sole: a rounder heel, a wider ball, bent a little inward like a real foot.
  const bend = x + 0.01 * Math.max(0, z / 0.2);
  const plan = cone(bend, 0, z, 0, 0, -0.035, 0, 0, l.at, l.heel, l.ball);
  const toe = ell(bend, h, z, 0, l.toe * 0.72, l.at + 0.008, l.ball - 0.002, l.toe, l.ball);
  const heel = ell(x, h, z, 0, 0.05, -0.034, l.heel - 0.003, 0.068, l.heel - 0.004);
  const instep = cone(x, h, z, 0, l.toe + 0.052, -0.012, 0, l.toe * 0.8, l.at, 0.066, l.toe * 0.62);
  let upper = smin(smin(toe, instep, 0.035), heel, 0.04);
  if (kind !== 'flat' && kind !== 'slipper')
    upper = smin(upper, cone(x, h, z, 0, 0.07, -0.024, 0, 0.16, -0.022, 0.074, 0.076), 0.025); // up into the trousers
  if (kind === 'boot')
    upper = smin(upper, ell(bend, h, z, 0, 0.036, l.at + 0.006, l.ball - 0.004, 0.056, l.ball - 0.002), 0.02);
  if (kind === 'slipper') upper += 0.003 * Math.sin(x * 130) * Math.sin(h * 130) * Math.sin(z * 130); // fluff
  if (kind === 'bare') {
    // Four chunky toes, the big one on the inside.
    const toes = Math.min(
      ell(x, h, z, -0.054, 0.034, l.at + 0.098, 0.036, 0.036, 0.05),
      ell(x, h, z, 0.004, 0.027, l.at + 0.1, 0.026, 0.028, 0.042),
      ell(x, h, z, 0.048, 0.025, l.at + 0.084, 0.024, 0.026, 0.04),
      ell(x, h, z, 0.086, 0.024, l.at + 0.054, 0.022, 0.025, 0.036),
    );
    upper = smin(upper, toes, 0.004);
  }
  const lip = l.sole;
  upper = Math.max(upper, -h);
  if (!lip) {
    out.slot = kind === 'sock' ? Slot.strap : Slot.skin;
    return upper;
  }
  // The sole: a slab with a proud edge.
  const sole = Math.max(plan - l.welt, h - lip, -h);
  out.skin = 0;
  out.over = sole < upper ? sole - upper : sole;
  out.near = Slot.sole;
  if (sole < upper) {
    out.slot = Slot.sole;
    return sole;
  }
  out.slot = Slot.shoe;
  const top = h > l.toe * 0.8;
  // How far each other colour is from here (less than nothing: inside it), for a clean edge (edges.ts).
  const mark = (d: number, slot: number) => {
    if (d < out.over) {
      out.over = d;
      out.near = slot;
    }
  };
  const laces = Math.max(
    l.toe * 0.8 - h,
    0.03 - z,
    z - 0.156,
    ax - (kind === 'boot' ? 0.04 : 0.05),
    Math.abs(((z - 0.03) % 0.042) - 0.011) - 0.011,
  );
  if (kind === 'sneaker' || kind === 'boot') mark(laces, Slot.lace);
  if (kind === 'sneaker') mark(Math.max(l.at + 0.052 - z, h - 0.062), Slot.sole);
  if (kind === 'flat') mark(Math.max(0.05 - h, z - 0.13), Slot.skin);
  if (kind === 'sneaker') {
    if (z > l.at + 0.052 && h < 0.062)
      out.slot = Slot.sole; // the rubber toe
    else if (top && z > 0.03 && z < 0.156 && ax < 0.05 && (z - 0.03) % 0.042 < 0.022) out.slot = Slot.lace;
  } else if (kind === 'boot') {
    if (top && z > 0.03 && z < 0.156 && ax < 0.04 && (z - 0.03) % 0.042 < 0.02) out.slot = Slot.lace;
  } else if (kind === 'flat') {
    // Cut low: the top of the foot is bare.
    if (h > 0.05 && z < 0.13) out.slot = Slot.skin;
  }
  return upper;
}

export const footwear = (v: Variant, side: 1 | -1): Shoe =>
  (side === 1 ? v.shoeL : v.shoeR) ?? v.shoe ?? 'sneaker';
function kneeSdf(xs: number, y: number, z: number, v: Variant, side: 1 | -1 = 1): number {
  const h = (y - SOLE_Y) * LEG_H;
  const hem = SOLE_Y + HEM / LEG_H;
  // A straight leg that breaks over the shoe: a little wider at the hem, and cut off level. At the knee it is
  // as wide as the thigh is drawn there, or the trousers had a ledge like a second pair of cuffs.
  const leg = cone(xs, y, z, 0, 0, 0.004, 0, -0.415, -0.008, 0.0665, 0.0635);
  const cuff = Math.max(cone(xs, y, z, 0, hem + 0.012, -0.004, 0, hem + 0.05, -0.006, 0.068, 0.064), hem - y);
  const shin = Math.max(smin(leg, cuff, 0.012), hem - y);
  let foot = 1e9;
  if (h < 0.2) {
    // Between the squashed height and the stretched width: near enough a distance to mesh and to carve.
    foot = (shoeSdf((xs * LEG_W) / SHOE, h / SHOE, (z * LEG_W) / SHOE, footwear(v, side)) * SHOE) / 1.3;
  }
  const slot = out.slot;
  if (v.bare) {
    out.slot = foot < leg ? slot : limbSkin(CUTS.shin, xs, y, z);
    return smin(foot, Math.max(leg, 0.06 / LEG_H + SOLE_Y - y), 0.02);
  }
  if (v.noTrousers) {
    // A calf that narrows to an ankle, down into the shoe.
    const calf = smin(
      cone(xs, y, z, 0, 0, 0.004, 0, -0.415, 0, 0.054, 0.036),
      ell(xs, y, z, 0, -0.15, -0.014, 0.05, 0.13, 0.05),
      0.02,
    );
    out.slot = foot < calf ? slot : Slot.skin;
    return Math.min(foot, calf);
  }
  if (foot < shin) {
    out.slot = slot;
    return foot;
  }
  out.slot =
    v.wear === 'turnout' && y > hem + 0.07 && y < hem + 0.16
      ? Slot.wear
      : y < hem + 0.045
        ? Slot.bottomHem
        : Slot.bottom;
  if (fine.on && out.slot !== Slot.wear) {
    legSeams(xs, y - 0.45, z, {
      ...v,
      vest: false,
      wear: v.wear === 'workwear' || v.wear === 'medic' || v.wear === 'hivis' ? 'tee' : v.wear,
    });
    if (v.wear !== 'suit' && v.wear !== 'judge' && v.wear !== 'robe' && Math.abs(y - hem - 0.05) < 0.0035)
      out.slot = Slot.stitch;
  }
  if (fine.on && v.wear === 'turnout' && y > hem + 0.1 && y < hem + 0.13) out.slot = Slot.wearLight;
  return shin;
}

// ---- segment table ---------------------------------------------------------------------------

// ---- bone cores (pivot space) ----------------------------------------------------------------

const skull = (x: number, y: number, z: number) =>
  Math.min(
    ell(x, y, z, 0, HEAD_CENTER_Y, 0.005, 0.078 * HK, 0.09 * HK, 0.084 * HK),
    cone(x, y, z, 0, -0.07, -0.012, 0, HEAD_CENTER_Y, -0.008, 0.022, 0.022),
  );
const ribs = (x: number, y: number, z: number) =>
  Math.min(
    ell(x, y, z, 0, 0.36, 0, 0.13, 0.13, 0.062),
    cone(x, y, z, 0, 0, -0.03, 0, 0.56, -0.03, 0.028, 0.026),
  );
const pelvisBone = (x: number, y: number, z: number) => ell(x, y, z, 0, 0.03, 0, 0.105, 0.03, 0.04);
const upperArmBone = (x: number, y: number, z: number) => cone(x, y, z, 0, 0, 0, 0, -0.3, 0, 0.024, 0.02);
const foreArmBone = (x: number, y: number, z: number) => cone(x, y, z, 0, 0, 0, 0, -0.29, 0.01, 0.02, 0.016);
const handBone = (x: number, y: number, z: number) =>
  cone(x, y, z, 0, -0.035, 0.008, 0, -0.14, 0.02, 0.015, 0.013);
const thighBone = (x: number, y: number, z: number) => cone(x, y, z, 0, 0, 0, 0, -0.45, 0.012, 0.03, 0.026);
const shinBone = (x: number, y: number, z: number) =>
  Math.min(
    cone(x, y, z, 0, 0, 0, 0, -0.44, -0.008, 0.026, 0.022),
    cone(x, y, z, 0, -0.455, -0.01, 0, -0.455, 0.15, 0.02, 0.018),
  );
/** Wraps an evaluator written in rig space so it takes pivot-space points. */
const at =
  (f: (x: number, y: number, z: number, v: Variant) => number, o: readonly [number, number, number]) =>
  (x: number, y: number, z: number, v: Variant) =>
    f(x + o[0], y + o[1], z + o[2], v);
const arm = (v: Variant) =>
  v.bare
    ? 'bare'
    : v.wear === 'judge'
      ? 'judge'
      : v.longSleeves
        ? 'ls'
        : v.neckline === 'tank' || v.neckline === 'off'
          ? v.neckline
          : '';

function limbs(
  base: Omit<SegmentDef, 'name' | 'origin' | 'side' | 'sample' | 'bone'> & {
    bone: (x: number, y: number, z: number) => number;
    sample: (x: number, y: number, z: number, v: Variant, side: 1 | -1) => number;
  },
  names: readonly [SegmentName, SegmentName],
  origin: readonly [number, number, number],
): SegmentDef[] {
  return ([1, -1] as const).map((side) => ({
    ...base,
    name: names[side === 1 ? 0 : 1],
    origin: [origin[0] * side, origin[1], origin[2]] as const,
    side,
    // Mirror x so the right side reuses the left side's shape.
    sample: (x, y, z, v) => base.sample(x * side, y, z, v, side),
    bone: (x, y, z) => base.bone(x * side, y, z),
  }));
}

export const SEGMENTS: readonly SegmentDef[] = [
  {
    name: 'hips',
    origin: [0, 0.97, 0],
    side: 1,
    box: [-0.27, 0.27, -0.18, 0.12, -0.16, 0.2],
    head: false,
    sample: at(hipsSdf, [0, 0.97, 0]),
    bone: pelvisBone,
    variantKey: (v) =>
      `${v.belly}${v.fem ? 'f' : ''}${v.old ? 'o' : ''}${v.wear === 'western' ? 'w' : ''}${v.loose ? 'l' : ''}${v.vest ? 'v' : ''}${v.bare ? 'bare' : ''}`,
  },
  {
    name: 'spine',
    origin: [0, 1.05, 0],
    side: 1,
    box: [-0.3, 0.3, -0.12, 0.64, -0.22, 0.28],
    head: false,
    sample: at(spineSdf, [0, 1.05, 0]),
    bone: ribs,
    variantKey: (v) =>
      `${v.vest ? 'v' : ''}${shape(v)}${v.vest ? 0 : v.shirt}${v.neckline ?? ''}${v.wear ?? ''}${v.bare ? 'bare' : ''}`,
  },
  {
    name: 'neck',
    origin: [0, 1.65, 0],
    side: 1,
    box: [-0.18, 0.18, -0.11, 0.45, -0.22, 0.25],
    head: true,
    bigBox: BIG_BOX,
    sample: (x, y, z, v) =>
      v.big
        ? bigHead(x, y, z, v.big, v.hair !== 'bald' || v.beard, (a, b, c) => headSdf(a, b + 1.65, c, v), out)
        : headSdf(x, y + 1.65, z, v),
    bone: skull,
    variantKey: (v) =>
      `${v.hair}${v.under ?? ''}${v.beard ? 'b' : v.stache ? 's' : ''}${v.fem ? 'f' : ''}${v.old ? 'o' : ''}${v.big ?? ''}`,
  },
  ...limbs(
    {
      box: [-0.11, 0.11, -0.34, 0.11, -0.11, 0.11],
      head: false,
      sample: shoulderSdf,
      bone: upperArmBone,
      variantKey: arm,
    },
    ['shoulderL', 'shoulderR'],
    [0.26, 1.59, 0],
  ),
  ...limbs(
    {
      box: [-0.1, 0.1, -0.33, 0.1, -0.1, 0.1],
      head: false,
      sample: elbowSdf,
      bone: foreArmBone,
      variantKey: (v) => arm(v) + (v.wear === 'turnout' ? 't' : ''),
    },
    ['elbowL', 'elbowR'],
    [0.26, 1.29, 0],
  ),
  ...limbs(
    {
      box: [-0.09, 0.09, -0.26, 0.06, -0.1, 0.15],
      head: false,
      // A woman's mitts are a size smaller (still big: they hold the same guns).
      sample: (x, y, z, v) => (v.fem ? handSdf(x / 0.86, y / 0.86, z / 0.86) * 0.86 : handSdf(x, y, z)),
      bone: handBone,
      variantKey: (v) => (v.fem ? 'f' : ''),
    },
    ['handL', 'handR'],
    [0.26, 1.0, 0],
  ),
  ...limbs(
    {
      box: [-0.12, 0.12, -0.5, 0.12, -0.12, 0.12],
      head: false,
      sample: hipLegSdf,
      bone: thighBone,
      variantKey: (v) => (v.bare ? 'bare' : v.noTrousers ? 'none' : ''),
    },
    ['hipL', 'hipR'],
    [0.1, 0.92, 0],
  ),
  ...limbs(
    {
      box: [-0.1, 0.1, -0.53, 0.09, -0.13, 0.24],
      head: false,
      sample: kneeSdf,
      bone: shinBone,
      variantKey: () => '',
    },
    ['kneeL', 'kneeR'],
    [0.1, 0.47, 0],
  ).map((s) => ({
    ...s,
    variantKey: (v: Variant) =>
      footwear(v, s.side) +
      (v.wear === 'turnout' ? 't' : '') +
      (v.bare ? '|cut' : v.noTrousers ? '|none' : ''),
  })),
];

export const SEGMENT_BY_NAME = new Map(SEGMENTS.map((s) => [s.name, s]));
