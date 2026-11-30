import { Slot } from './palette';
import { cone, ell, rbox, smin, sph } from './sdf';

/**
 * The sculpted anatomy: one signed-distance function per rig segment, written in rest-pose rig space
 * (the box rig's authored units, 1.96 m tall; the root group scales it by BODY_SCALE). Each segment
 * only contains its own parts, and every part ends in a rounded cap that overlaps its neighbour, so
 * no gap opens when a joint bends. The head, torso and legs were tuned in a 1.83 m mockup and are
 * mapped onto the rig's proportions below.
 */
export type HairStyle = 'short' | 'long' | 'buzz' | 'cap';
export type Variant = { vest: boolean; longSleeves: boolean; hair: HairStyle; beard: boolean };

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

const HK = 1.1; // rig head is about 10% bigger than the mockup head

function headSdf(x: number, y: number, z: number, v: Variant): number {
  // Rig space to mockup space (uniform scale about the head centre).
  const mx = x / HK;
  const my = 1.7 + (y - 1.82) / HK;
  const mz = -0.004 + (z - 0.01) / HK;
  const ax = Math.abs(mx);
  let head = smin(
    ell(mx, my, mz, 0, 1.7, -0.004, 0.096, 0.112, 0.106),
    ell(mx, my, mz, 0, 1.618, 0.024, 0.074, 0.058, 0.08),
    0.045,
  );
  head = smin(head, cone(mx, my, mz, 0, 1.698, 0.098, 0, 1.648, 0.124, 0.012, 0.019), 0.014); // nose
  head = smin(head, cone(ax, my, mz, 0.012, 1.722, 0.094, 0.066, 1.718, 0.084, 0.014, 0.011), 0.012); // brow ridge
  head = smin(head, sph(ax, my, mz, 0.05, 1.66, 0.08, 0.022), 0.02); // cheeks
  head = Math.max(head, -sph(ax, my, mz, 0.038, 1.697, 0.115, 0.017)); // shallow eye socket
  head = smin(head, ell(ax, my, mz, 0.097, 1.682, -0.006, 0.016, 0.033, 0.024), 0.008); // ears

  // Hair, hat and beard share the head's frame.
  let hair = 1e9;
  const cut = -(my - 1.735 + Math.max(0, mz) * 0.25) - (mz < 0.045 ? 0.06 : 0) - (mz < -0.02 ? 0.06 : 0);
  if (v.hair === 'short' || v.hair === 'long')
    hair = Math.max(ell(mx, my, mz, 0, 1.722, -0.016, 0.106, 0.112, 0.118), cut);
  else if (v.hair === 'buzz') hair = Math.max(ell(mx, my, mz, 0, 1.706, -0.006, 0.102, 0.118, 0.112), cut);
  if (v.hair === 'long') hair = Math.min(hair, ell(mx, my, mz, 0, 1.655, -0.072, 0.098, 0.092, 0.05));
  let hat = 1e9;
  if (v.hair === 'cap') {
    hat = Math.min(
      Math.max(ell(mx, my, mz, 0, 1.722, -0.01, 0.108, 0.118, 0.12), -(my - 1.738)),
      rbox(mx, my, mz, 0, 1.742, 0.118, 0.066, 0.004, 0.058, 0.003),
    );
  }
  let beard = 1e9;
  if (v.beard) {
    beard = Math.max(
      Math.min(
        ell(ax, my, mz, 0, 1.598, 0.045, 0.08, 0.056, 0.07),
        cone(ax, my, mz, 0.004, 1.633, 0.105, 0.034, 1.628, 0.094, 0.009, 0.007), // moustache
      ),
      -ell(ax, my, mz, 0, 1.612, 0.1, 0.03, 0.013, 0.04), // the mouth stays bare
    );
  }
  // Neck (native rig space).
  const neck = cone(x, y, z, 0, 1.58, -0.012, 0, 1.7, -0.005, 0.058, 0.05);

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
  else if (neck < dHead) out.slot = y > 1.625 ? Slot.skin : Slot.topDark;
  else {
    out.slot = Slot.skin;
    if (mz > 0.06) {
      const ex = ax - 0.038;
      const ey = my - 1.697;
      if ((ex * ex) / (0.021 * 0.021) + (ey * ey) / (0.011 * 0.011) < 1)
        out.slot =
          Math.abs(ex) < 0.0095
            ? Math.abs(ex) < 0.004 && Math.abs(ey) < 0.004
              ? Slot.pupil
              : Slot.iris
            : Slot.eyeWhite;
      else if (Math.abs(my - 1.714) < 0.004 && ax > 0.016 && ax < 0.062) out.slot = Slot.lid;
      else if (mz > 0.07 && Math.abs(my - 1.733) < 0.007 && ax > 0.014 && ax < 0.068) out.slot = Slot.hair;
      else if (mz > 0.07 && ax < 0.032 && Math.abs(my - 1.612) < 0.008) out.slot = Slot.lip;
      else if (mz > 0.07 && ax < 0.026 && Math.abs(my - 1.6045) < 0.003) out.slot = Slot.lipLine;
    }
  }
  return d;
}

// ---- torso and pelvis ------------------------------------------------------------------------

function spineSdf(x: number, y: number, z: number, v: Variant): number {
  const ax = Math.abs(x);
  let t = smin(
    rbox(x, y, z, 0, 1.44, 0, 0.215, 0.15, 0.125, 0.09),
    rbox(x, y, z, 0, 1.17, 0, 0.165, 0.13, 0.105, 0.075),
    0.08,
  );
  t = smin(t, cone(ax, y, z, 0.035, 1.6, -0.015, 0.2, 1.57, -0.01, 0.06, 0.052), 0.06); // traps
  if (v.vest) {
    const vd = rbox(x, y, z, 0, 1.41, 0, 0.225, 0.19, 0.14, 0.075);
    if (vd < t) {
      out.slot = Slot.vest;
      return vd;
    }
  }
  out.slot = y > 1.6 && ax < 0.075 ? Slot.topRing : Slot.top; // crew collar ring
  return t;
}

function hipsSdf(x: number, y: number, z: number): number {
  const pelvis = rbox(x, y, z, 0, 0.995, 0, 0.175, 0.09, 0.112, 0.07);
  const belt = rbox(x, y, z, 0, 1.06, 0, 0.185, 0.026, 0.118, 0.02);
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
    box: [-0.2, 0.2, -0.15, 0.12, -0.14, 0.14],
    head: false,
    sample: at(hipsSdf, [0, 0.97, 0]),
    variantKey: none,
  },
  {
    name: 'spine',
    origin: [0, 1.05, 0],
    side: 1,
    box: [-0.25, 0.25, -0.12, 0.64, -0.17, 0.17],
    head: false,
    sample: at(spineSdf, [0, 1.05, 0]),
    variantKey: (v) => (v.vest ? 'v' : ''),
  },
  {
    name: 'neck',
    origin: [0, 1.65, 0],
    side: 1,
    box: [-0.14, 0.14, -0.11, 0.35, -0.17, 0.2],
    head: true,
    sample: at(headSdf, [0, 1.65, 0]),
    variantKey: (v) => `${v.hair}${v.beard ? 'b' : ''}`,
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
