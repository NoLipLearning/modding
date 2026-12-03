import { Slot } from './palette';
import { cone, ell, rbox, smin, sph } from './sdf';

/**
 * The sculpted anatomy: one signed-distance function per rig segment, written in rest-pose rig space
 * (the box rig's authored units, 1.96 m tall; the root group scales it by BODY_SCALE). Each segment
 * only contains its own parts, and every part ends in a rounded cap that overlaps its neighbour, so
 * no gap opens when a joint bends. The head, torso and legs were tuned in a 1.83 m mockup and are
 * mapped onto the rig's proportions below.
 */
export type HairStyle = 'short' | 'long' | 'buzz' | 'cap' | 'bald' | 'bun' | 'curly';
export type Variant = {
  vest: boolean;
  longSleeves: boolean;
  hair: HairStyle;
  beard: boolean;
  /** A moustache without the beard. */
  stache: boolean;
  /** 0 lean, 1 average, 2 round belly. */
  belly: 0 | 1 | 2;
  /** Shirt: 0 plain, 1 striped, 2 zip jacket. */
  shirt: 0 | 1 | 2;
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
export const out = { slot: 0 };

type Eval = (x: number, y: number, z: number, v: Variant) => number;
export type SegmentDef = {
  name: SegmentName;
  /** Pivot position in rest-pose rig space. */
  origin: readonly [number, number, number];
  /** +1 for the left side (+x), -1 for the right; evaluators see mirrored coordinates. */
  side: 1 | -1;
  /** Half-extent box around the origin in pivot space: [minX, maxX, minY, maxY, minZ, maxZ]. */
  box: readonly [number, number, number, number, number, number];
  head: boolean;
  /** Distance of a point given in pivot space (x mirrored for the right side). */
  sample: Eval;
  /** Which variant fields change this segment's shape. */
  variantKey(v: Variant): string;
};

// ---- head ------------------------------------------------------------------------------------

const HK = 1.06; // rig head is a little bigger than the mockup head (chunky, toy-like proportions)
/** How far the head sits above where the 1.96 m mockup mapping put it: a real neck shows now. */
const HEAD_UP = 0.04;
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
  let head = smin(
    ell(mx, my, mz, 0, 1.7, -0.004, 0.098, 0.112, 0.106),
    ell(mx, my, mz, 0, 1.618, 0.026, 0.078, 0.06, 0.082),
    0.045,
  );
  head = smin(head, cone(mx, my, mz, 0, 1.702, 0.098, 0, 1.65, 0.128, 0.015, 0.026), 0.016); // nose
  head = smin(head, cone(ax, my, mz, 0.01, 1.74, 0.1, 0.075, 1.736, 0.086, 0.023, 0.018), 0.014); // brow ridge
  head = smin(head, sph(ax, my, mz, 0.052, 1.662, 0.082, 0.024), 0.02); // cheeks
  head = smin(head, sph(ax, my, mz, EYE_X, EYE_Y, 0.086, 0.03), 0.008); // eyeballs
  head = smin(head, ell(ax, my, mz, 0, 1.614, 0.1, 0.03, 0.009, 0.013), 0.007); // upper lip
  head = smin(head, ell(ax, my, mz, 0, 1.596, 0.098, 0.026, 0.01, 0.014), 0.007); // lower lip
  head = smin(head, ell(ax, my, mz, 0.1, 1.682, -0.006, 0.016, 0.033, 0.024), 0.008); // ears

  // Hair, hat and beard share the head's frame.
  let hair = 1e9;
  // A clear hairline: low at the temples and the back, high over the forehead.
  const line = 1.758 - ax * ax * 7;
  const cut = -(my - line) - (mz < 0.045 ? 0.06 : 0) - (mz < -0.02 ? 0.06 : 0);
  if (v.hair === 'short' || v.hair === 'long' || v.hair === 'bun')
    hair = Math.max(ell(mx, my, mz, 0, 1.724, -0.016, 0.108, 0.112, 0.12), cut);
  else if (v.hair === 'buzz') hair = Math.max(ell(mx, my, mz, 0, 1.708, -0.006, 0.103, 0.118, 0.113), cut);
  else if (v.hair === 'curly') hair = Math.max(ell(mx, my, mz, 0, 1.742, -0.02, 0.124, 0.124, 0.128), cut);
  if (v.hair === 'long') hair = Math.min(hair, ell(mx, my, mz, 0, 1.655, -0.072, 0.1, 0.092, 0.05));
  if (v.hair === 'bun') hair = Math.min(hair, sph(mx, my, mz, 0, 1.838, -0.07, 0.046));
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
  const neck = cone(x, y, z, 0, 1.56, -0.012, 0, 1.78, -0.005, 0.064, 0.057);

  const dHead = head * HK;
  const skin = smin(dHead, neck, 0.035);
  const dHair = hair * HK;
  const dHat = hat * HK;
  const dBeard = beard * HK;
  const d = Math.min(skin, dHair, dHat, dBeard);
  if (d > 0.05) {
    out.slot = Slot.skin;
    return d;
  }
  if (dHat <= dHair && dHat <= dBeard && dHat < skin) out.slot = Slot.hat;
  else if (dHair < skin && dHair <= dBeard) out.slot = mz > 0.06 && my < 1.74 ? Slot.hairDim : Slot.hair;
  else if (dBeard < skin) out.slot = Slot.hair;
  else if (neck < dHead) out.slot = y > 1.6 ? Slot.skin : Slot.topDark;
  else {
    out.slot = Slot.skin;
    if (mz > 0.06) {
      const ex = ax - EYE_X;
      const ey = my - EYE_Y;
      const e = (ex * ex) / (0.0295 * 0.0295) + (ey * ey) / (0.0215 * 0.0215);
      const browY = 1.749 - (0.07 - ax) * 0.16; // inner ends lower: a mild, slightly stern slant
      if (e < 1) {
        const r2 = ex * ex + ey * ey;
        out.slot = r2 < 0.0078 * 0.0078 ? Slot.pupil : r2 < 0.0148 * 0.0148 ? Slot.iris : Slot.eyeWhite;
      } else if (e < 1.75)
        out.slot = Slot.lid; // dark ring: lashes and shadow round the eye
      else if (Math.abs(my - browY) < 0.0125 && ax > 0.006 && ax < 0.086) out.slot = Slot.brow;
      else if (mz > 0.07 && ax > 0.004 && ax < 0.017 && Math.abs(my - 1.648) < 0.0065)
        out.slot = Slot.lid; // nostrils
      else if (mz > 0.07 && ax < 0.038 && Math.abs(my - (1.606 + ax * ax * 3.2)) < 0.0075)
        out.slot = Slot.mouth;
      else if (mz > 0.07 && ax < 0.026 && Math.abs(my - 1.604) < 0.0095) out.slot = Slot.lip;
    }
  }
  return d;
}

// ---- torso and pelvis ------------------------------------------------------------------------

function spineSdf(x: number, y: number, z: number, v: Variant): number {
  const ax = Math.abs(x);
  const b = v.belly;
  let t = smin(
    rbox(x, y, z, 0, 1.44, 0, 0.215, 0.15, 0.125, 0.09),
    rbox(x, y, z, 0, 1.17, 0.012 * b, 0.165 + 0.014 * b, 0.13, 0.105 + 0.026 * b, 0.075),
    0.08,
  );
  t = smin(t, cone(ax, y, z, 0.035, 1.575, -0.015, 0.2, 1.55, -0.01, 0.06, 0.052), 0.06); // traps
  if (v.vest) {
    const vd = rbox(x, y, z, 0, 1.41, 0, 0.225, 0.19, 0.14, 0.075);
    if (vd < t) {
      out.slot = Slot.vest;
      return vd;
    }
  }
  if (y > 1.585 && ax < 0.078)
    out.slot = Slot.topRing; // crew collar ring
  else if (v.shirt === 1 && z > -0.1 && Math.floor((y + 1) * 14) % 2 === 0 && y > 1.1 && y < 1.55)
    out.slot = Slot.topRing; // stripes
  else if (v.shirt === 2 && z > 0 && ax < 0.008 && y < 1.585)
    out.slot = Slot.topDark; // zip
  else if (v.shirt === 2 && y < 1.1)
    out.slot = Slot.topDark; // jacket hem
  else out.slot = Slot.top;
  return t;
}

function hipsSdf(x: number, y: number, z: number, v: Variant): number {
  const b = v.belly;
  const pelvis = rbox(x, y, z, 0, 0.995, 0.01 * b, 0.175 + 0.008 * b, 0.09, 0.112 + 0.022 * b, 0.07);
  const belt = rbox(x, y, z, 0, 1.06, 0.012 * b, 0.185 + 0.01 * b, 0.026, 0.118 + 0.026 * b, 0.02);
  if (belt < pelvis && y > 1.03) {
    out.slot = z > 0.1 && Math.abs(x) < 0.03 ? Slot.buckle : Slot.belt;
    return belt;
  }
  out.slot = Slot.bottom;
  return Math.min(pelvis, belt);
}

// ---- arms (side-local: x grows outward) ------------------------------------------------------

function shoulderSdf(x: number, y: number, z: number, v: Variant): number {
  const skin = cone(x, y, z, 0, -0.055, 0, 0, -0.3, 0, 0.052, 0.046);
  const sleeve = v.longSleeves
    ? cone(x, y, z, 0, -0.025, 0, 0, -0.3, 0, 0.06, 0.053)
    : cone(x, y, z, 0, -0.03, 0, 0, -0.17, 0, 0.06, 0.059);
  if (sleeve <= skin) {
    out.slot = !v.longSleeves && y < -0.15 ? Slot.topDark : Slot.top;
    return sleeve;
  }
  out.slot = Slot.skin;
  return skin;
}

function elbowSdf(x: number, y: number, z: number, v: Variant): number {
  const fore = cone(x, y, z, 0, 0.0, 0, 0, -0.29, 0.01, 0.048, 0.037);
  if (v.longSleeves) {
    const sleeve = cone(x, y, z, 0, 0.0, 0, 0, -0.255, 0.008, 0.054, 0.046);
    if (sleeve <= fore) {
      out.slot = y < -0.235 ? Slot.topDark : Slot.top;
      return sleeve;
    }
  }
  out.slot = Slot.skin;
  return fore;
}

function handSdf(xs: number, y: number, z: number): number {
  // Mockup hand frame: the arm axis sits at x 0.268, the wrist at y 0.93.
  const qx = 0.268 + xs;
  const qy = y + 0.93;
  const qz = z + 0.03;
  const palm = rbox(qx, qy, qz, 0.268, 0.872, 0.04, 0.021, 0.048, 0.043, 0.015);
  let fing = 9;
  for (let f = 0; f < 4; f++) {
    const fz = 0.01 + f * 0.02;
    fing = Math.min(
      fing,
      cone(
        qx,
        qy,
        qz,
        0.268,
        0.835,
        fz,
        0.262,
        0.775 + Math.abs(f - 1.5) * 0.008,
        fz + 0.012,
        0.0105,
        0.0095,
      ),
    );
  }
  const thumb = cone(qx, qy, qz, 0.25, 0.89, 0.07, 0.242, 0.845, 0.092, 0.011, 0.009);
  out.slot = Slot.hand;
  return Math.min(smin(palm, fing, 0.006), smin(palm, thumb, 0.01));
}

// ---- legs ------------------------------------------------------------------------------------

function hipLegSdf(xs: number, y: number, z: number): number {
  const d = cone(xs, y, z, 0, 0, 0, 0, -0.45, 0.012, 0.078, 0.056);
  out.slot = xs > 0.02 && Math.abs(z) < 0.006 ? Slot.bottomSeam : Slot.bottom; // outer seam
  return d;
}

const SOLE_Y = -0.501; // knee pivot to the bottom of the shoe
function kneeSdf(xs: number, y: number, z: number): number {
  const shin = cone(xs, y, z, 0, 0, 0, 0, -0.415, -0.008, 0.056, 0.046);
  const shoe = Math.max(rbox(xs, y, z, 0.003, SOLE_Y + 0.045, 0.037, 0.052, 0.045, 0.125, 0.035), SOLE_Y - y);
  if (shoe < shin) {
    const h = y - SOLE_Y; // height above the sole
    out.slot =
      h < 0.018
        ? Slot.sole
        : h > 0.06 && z > 0.04 && z < 0.12 && Math.abs(((z * 1000) % 22) - 11) < 4 && Math.abs(xs) < 0.03
          ? Slot.lace
          : Slot.shoe;
    return shoe;
  }
  out.slot = y < -0.285 ? Slot.bottomHem : Slot.bottom;
  return shin;
}

// ---- segment table ---------------------------------------------------------------------------

const none = () => '';
/** Wraps an evaluator written in rig space so it takes pivot-space points. */
const at =
  (f: (x: number, y: number, z: number, v: Variant) => number, o: readonly [number, number, number]) =>
  (x: number, y: number, z: number, v: Variant) =>
    f(x + o[0], y + o[1], z + o[2], v);
const arm = (v: Variant) => (v.longSleeves ? 'ls' : '');

function limbs(
  base: Omit<SegmentDef, 'name' | 'origin' | 'side' | 'sample'> & {
    sample: (x: number, y: number, z: number, v: Variant) => number;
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
    sample: (x, y, z, v) => base.sample(x * side, y, z, v),
  }));
}

export const SEGMENTS: readonly SegmentDef[] = [
  {
    name: 'hips',
    origin: [0, 0.97, 0],
    side: 1,
    box: [-0.22, 0.22, -0.15, 0.12, -0.15, 0.2],
    head: false,
    sample: at(hipsSdf, [0, 0.97, 0]),
    variantKey: (v) => `${v.belly}`,
  },
  {
    name: 'spine',
    origin: [0, 1.05, 0],
    side: 1,
    box: [-0.26, 0.26, -0.12, 0.64, -0.17, 0.2],
    head: false,
    sample: at(spineSdf, [0, 1.05, 0]),
    variantKey: (v) => `${v.vest ? 'v' : ''}${v.belly}${v.vest ? 0 : v.shirt}`,
  },
  {
    name: 'neck',
    origin: [0, 1.65, 0],
    side: 1,
    box: [-0.16, 0.16, -0.11, 0.42, -0.2, 0.2],
    head: true,
    sample: at(headSdf, [0, 1.65, 0]),
    variantKey: (v) => `${v.hair}${v.beard ? 'b' : v.stache ? 's' : ''}`,
  },
  ...limbs(
    { box: [-0.09, 0.09, -0.34, 0.09, -0.09, 0.09], head: false, sample: shoulderSdf, variantKey: arm },
    ['shoulderL', 'shoulderR'],
    [0.26, 1.59, 0],
  ),
  ...limbs(
    { box: [-0.08, 0.08, -0.33, 0.08, -0.08, 0.08], head: false, sample: elbowSdf, variantKey: arm },
    ['elbowL', 'elbowR'],
    [0.26, 1.29, 0],
  ),
  ...limbs(
    { box: [-0.07, 0.07, -0.2, 0.05, -0.07, 0.11], head: false, sample: handSdf, variantKey: none },
    ['handL', 'handR'],
    [0.26, 1.0, 0],
  ),
  ...limbs(
    { box: [-0.1, 0.1, -0.5, 0.1, -0.1, 0.1], head: false, sample: hipLegSdf, variantKey: none },
    ['hipL', 'hipR'],
    [0.1, 0.92, 0],
  ),
  ...limbs(
    { box: [-0.09, 0.09, -0.53, 0.06, -0.12, 0.2], head: false, sample: kneeSdf, variantKey: none },
    ['kneeL', 'kneeR'],
    [0.1, 0.47, 0],
  ),
];

export const SEGMENT_BY_NAME = new Map(SEGMENTS.map((s) => [s.name, s]));
