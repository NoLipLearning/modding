import type { Vec3, Zone } from '@ci/shared';

/** Pose = 16 joint angles in this order (same as the prototype). */
export const POSE_KEYS = [
  'hipsY',
  'hipsRX',
  'spineX',
  'spineY',
  'headX',
  'headY',
  'shLx',
  'shLz',
  'elL',
  'shRx',
  'shRz',
  'elR',
  'hipLx',
  'kneeL',
  'hipRx',
  'kneeR',
] as const;
export type PoseKey = (typeof POSE_KEYS)[number];

/**
 * Uniform body scale: the box rig was authored at 1.96 m head-top; people are 1.78 m (chest bodycam
 * eye sits at 1.35 m). Pose values (hipsY etc.) and HIT_PARTS stay in authored units; forwardKinematics,
 * hitVolumes and the ragdoll apply the scale. The client scales its box rig root by the same.
 */
export const BODY_SCALE = 1.78 / 1.96;

/**
 * The chunky body (Dec 9): a big head on a barrel trunk with short thick arms and legs. Joint offsets
 * in authored units; the client's rig reads the same table, so what is drawn is what gets hit.
 */
export const RIG = {
  spineY: 0.08,
  neckY: 0.47,
  shoulderX: 0.3,
  shoulderY: 0.486,
  upperArm: 0.216,
  foreArm: 0.209,
  hipX: 0.125,
  hipY: -0.05,
  thigh: 0.234,
  shin: 0.261,
  footZ: 0.05,
  /** Head centre above the neck joint. */
  headY: 0.34,
} as const;
/**
 * How big hands are, as a share of the size the chunky body first had (Eric, Dec 24: too big, "15% smaller").
 * The drawn hand, what it holds, how it keeps off things and where it can be shot all follow this one number.
 */
export const HAND_SIZE = 0.85;
/** Height in metres of the middle of a standing person's chest, and of the head: where to aim and look. */
export const CHEST_Y = 0.82;
export const HEAD_Y = 1.3;
/** Hip height standing, in the units poses are written in (the long-legged rig the poses were posed on). */
const POSED_STAND = 0.97;
const POSED_LYING = 0.2;
const STAND = 0.544;
const LYING = 0.26;
/**
 * Poses were written for long legs. This maps a pose's hip height onto the short-legged body:
 * lying poses rest a little higher (the trunk is thicker), everything above scales to the new legs.
 */
export function hipHeight(posed: number): number {
  return posed <= POSED_LYING
    ? (posed * LYING) / POSED_LYING
    : LYING + ((posed - POSED_LYING) * (STAND - LYING)) / (POSED_STAND - POSED_LYING);
}

/** The `hipsY` of someone sitting on a seat this high (metres). */
export const seatHips = (metres: number): number =>
  POSED_LYING + ((metres / BODY_SCALE + 0.07 - LYING) * (POSED_STAND - POSED_LYING)) / (STAND - LYING);

/** The top of a car's seat above where the car stands (m): what is drawn, and what people sit on. */
export const CAR_SEAT = 0.49;
/** The `hipsY` of anyone in a car. The short-legged body (Dec 9) had been left sunk through the seat to its chin. */
export const CAR_HIPS = seatHips(CAR_SEAT);
/** In a car: heels on the floor of the footwell (`FOOTWELL` in the client's carShapes.ts), soles on the pedals. */
export const CAR_LEGS = { hipLx: -1.85, kneeL: 1.25, hipRx: -1.85, kneeR: 1.25 } as const;

/**
 * Both hands on the wheel at about nine and three, elbows clear of the ribs. Worked out so that the rim runs through
 * the closed fingers (client: `WHEEL_WRISTS`): the wheel is 31 cm ahead of the seat and 89 cm up in every car.
 */
export const AT_WHEEL = {
  shLx: -0.421,
  shLz: 0.093,
  elL: -1.22,
  shRx: -0.421,
  shRz: -0.093,
  elR: -1.22,
} as const;

const BASE: Record<PoseKey, number> = {
  hipsY: 0.97,
  hipsRX: 0,
  spineX: 0,
  spineY: 0,
  headX: 0,
  headY: 0,
  shLx: 0.05,
  shLz: 0.1,
  elL: -0.15,
  shRx: 0.05,
  shRz: -0.1,
  elR: -0.15,
  hipLx: 0,
  kneeL: 0,
  hipRx: 0,
  kneeR: 0,
};
/** A pose from the angles that differ from standing at rest. */
export const pose = (o: Partial<Record<PoseKey, number>>): number[] => POSE_KEYS.map((k) => o[k] ?? BASE[k]);

/** Shoulders and the sole of one shoe against a wall, the other leg taking the weight. */
const ON_WALL = {
  hipsRX: -0.1,
  spineX: -0.08,
  headX: 0.2,
  hipLx: -0.3,
  kneeL: 0.06,
  hipRx: -0.36,
  kneeR: 1.6,
  shLx: 0.05,
  shLz: 0.1,
  elL: -0.25,
};

export const POSES = {
  idle: pose({}),
  browse: pose({ spineX: 0.14, headX: 0.18, headY: -0.2, elL: -0.45 }),
  converse: pose({ spineY: 0.12, shRx: -0.5, shRz: -0.42, elR: -1.05, elL: -0.3 }),
  greet: pose({ shRx: -1.15, shRz: -0.8, elR: -1.65, headY: 0.15 }),
  checkTime: pose({ headX: 0.36, headY: 0.27, shLx: -0.62, elL: -1.55 }),
  assist: pose({
    hipsY: 0.56,
    kneeL: 1.57,
    kneeR: 1.57,
    spineX: 0.55,
    headX: 0.38,
    shRx: -0.42,
    elR: -0.22,
    elL: -0.75,
  }),
  agitated: pose({ shLx: -0.35, shLz: 0.35, elL: -1.1, shRx: -0.4, shRz: -0.35, elR: -1.0, spineX: 0.05 }),
  // Short legs stick out in front of the seat and the arms tuck in, so nothing pokes through a car door.
  /** In a car, both hands on the wheel (`WHEEL` in the client's civilianTrim.ts). */
  sit: pose({
    hipsY: CAR_HIPS,
    ...AT_WHEEL,
    ...CAR_LEGS,
  }),
  /** In a car's other seat, hands in the lap. */
  ride: pose({
    hipsY: CAR_HIPS,
    shLx: -0.55,
    shLz: -0.4,
    elL: -0.15,
    shRx: -0.55,
    shRz: 0.4,
    elR: -0.15,
    ...CAR_LEGS,
  }),
  /** On a bench, a chair or a picnic table's plank: knees over its edge, hands on them. No wheel to hold. */
  seated: pose({
    hipsY: seatHips(0.47),
    spineX: 0.06,
    shLx: -0.42,
    shLz: -0.2,
    elL: -0.16,
    shRx: -0.36,
    shRz: 0.22,
    elR: -0.2,
    hipLx: -1.5,
    kneeL: 1.35,
    hipRx: -1.44,
    kneeR: 1.2,
  }),
  /** At the wheel with the window-side hand up: the man in the rail truck. */
  sitHand: pose({
    hipsY: CAR_HIPS,
    ...AT_WHEEL,
    shLx: -0.8,
    shLz: 1.9,
    elL: -0.8,
    ...CAR_LEGS,
  }),
  slump: pose({
    hipsY: CAR_HIPS,
    spineX: 0.16,
    headX: 0.85,
    shLx: -0.5,
    shLz: 0.1,
    elL: -0.9,
    shRx: -0.5,
    shRz: -0.1,
    elR: -0.9,
    ...CAR_LEGS,
  }),
  handsUp: pose({ shLx: -1.0, shLz: 1.2, elL: -1.6, shRx: -1.0, shRz: -1.2, elR: -1.6 }),
  reach: pose({
    spineX: 0.85,
    headX: 0.2,
    shRx: -1.3,
    shRz: 0.1,
    elR: -0.2,
    shLx: -0.9,
    shLz: 0.2,
    elL: -0.4,
    hipLx: -0.15,
    kneeL: 0.25,
    hipRx: -0.1,
    kneeR: 0.2,
  }),
  /** Something to eat in the right hand, low enough for a dog. */
  snack: pose({ shRx: -0.5, shRz: -0.3, elR: -0.85, headX: 0.15 }),
  /** Both hands round the bars of a cell door, looking out. */
  holdBars: pose({ shLx: -1.3, shLz: 0.12, elL: -0.75, shRx: -1.3, shRz: -0.12, elR: -0.75, headX: 0.05 }),
  /** A cigarette in the right hand: held low, and up at the mouth. */
  smoke: pose({ shRx: -0.35, shRz: -0.12, elR: -1.15, shLx: 0.05, headX: -0.04 }),
  drag: pose({ shRx: -0.62, shRz: 0.12, elR: -1.62, shLx: 0.05, headX: 0.06 }),
  /** The same with their back and the sole of one shoe against a wall. */
  leanSmoke: pose({ ...ON_WALL, shRx: -0.35, shRz: -0.12, elR: -1.15 }),
  leanDrag: pose({ ...ON_WALL, shRx: -0.62, shRz: 0.12, elR: -1.62, headX: 0.24 }),
  holdPhone: pose({ shRx: -1.3, shRz: 0.2, elR: -0.5, shLx: -0.3, shLz: 0.35, elL: -1.0 }),
  aim: pose({
    shRx: -1.55,
    shRz: 0.12,
    elR: -0.05,
    shLx: -1.4,
    shLz: -0.45,
    elL: -0.35,
    spineX: 0.08,
    hipLx: -0.12,
    kneeL: 0.18,
    hipRx: 0.1,
    kneeR: 0.12,
  }),
  kneel: pose({
    hipsY: 0.56,
    shLx: -2.2,
    shLz: 0.5,
    elL: -1.6,
    shRx: -2.2,
    shRz: -0.5,
    elR: -1.6,
    kneeL: 1.57,
    kneeR: 1.57,
  }),
  prone: pose({
    hipsY: 0.15,
    hipsRX: 1.5,
    headX: -0.5,
    headY: 0.6,
    shLx: -0.4,
    shLz: 1.3,
    elL: -0.8,
    shRx: -0.4,
    shRz: -1.3,
    elR: -0.8,
  }),
  cuffed: pose({
    hipsY: 0.15,
    hipsRX: 1.5,
    headX: -0.5,
    headY: 0.6,
    shLx: 0.85,
    shLz: -0.46,
    elL: -0.3,
    shRx: 0.85,
    shRz: 0.46,
    elR: -0.3,
  }),
  /** On their feet with the cuffs on, and sat in the back of a car with them on. */
  cuffedStand: pose({ shLx: 0.85, shLz: -0.46, elL: -0.3, shRx: 0.85, shRz: 0.46, elR: -0.3, headX: 0.12 }),
  cuffedRide: pose({
    hipsY: CAR_HIPS,
    shLx: 0.5,
    shLz: -0.2,
    elL: -0.7,
    shRx: 0.5,
    shRz: 0.2,
    elR: -0.7,
    headX: 0.1,
    ...CAR_LEGS,
  }),
  down: pose({
    hipsY: 0.14,
    hipsRX: -1.52,
    headY: 0.5,
    headX: 0.2,
    shLx: -0.2,
    shLz: 1.45,
    elL: -0.4,
    shRx: -0.5,
    shRz: -1.2,
    elR: -0.9,
    hipLx: -0.25,
    kneeL: 0.4,
    hipRx: 0.05,
    kneeR: 0.1,
  }),
  /** Lying down with a medic at their side: arms in, out from under the medic's knees. */
  tended: pose({
    hipsY: 0.14,
    hipsRX: -1.52,
    headY: 0.5,
    headX: 0.2,
    shLx: 0.02,
    shLz: 0.2,
    elL: -0.25,
    shRx: -0.02,
    shRz: -0.2,
    elR: -0.3,
    hipLx: -0.1,
    kneeL: 0.15,
    hipRx: 0.02,
    kneeR: 0.05,
  }),
  tased: pose({
    shLx: -0.2,
    shLz: 0.15,
    elL: -1.2,
    shRx: -0.2,
    shRz: -0.15,
    elR: -1.2,
    spineX: -0.15,
    headX: -0.3,
  }),
  /** On hands and knees, head up: halfway back to his feet. */
  crawl: pose({
    hipsY: 0.52,
    hipsRX: 1.3,
    spineX: 0.05,
    headX: -0.9,
    shLx: -1.4,
    shLz: 0.12,
    elL: -0.1,
    shRx: -1.4,
    shRz: -0.12,
    elR: -0.1,
    hipLx: -1.3,
    kneeL: 1.57,
    hipRx: -1.3,
    kneeR: 1.57,
  }),
  /** Getting up off the ground: one foot planted, the other knee down, pushing up off his knee. */
  getUp: pose({
    hipsY: 0.6,
    hipsRX: 0.75,
    spineX: 0.2,
    headX: -0.6,
    shLx: -0.9,
    shLz: 0.25,
    elL: -0.3,
    shRx: -1.2,
    shRz: -0.2,
    elR: -0.1,
    hipLx: -1.95,
    kneeL: 1.75,
    hipRx: -0.9,
    kneeR: 1.75,
  }),
  run: pose({ spineX: 0.3, elL: -1.3, elR: -1.3 }),
  /** A right hook landing: right arm out, left up to guard, shoulders turned into it. */
  punch: pose({
    shRx: -1.5,
    shRz: 0.05,
    elR: -0.1,
    shLx: -0.6,
    shLz: 0.4,
    elL: -1.6,
    spineY: 0.35,
    spineX: 0.1,
  }),
  /**
   * The house punch (plan 13): a huge pitcher's wind-up hook. Wind-up: the arm cocked way back and
   * out, shoulders twisted away, weight sunk. Hook: whipped round across the body, everything follows.
   */
  hookWindR: pose({
    hipsY: 0.9,
    spineY: -1.15,
    spineX: -0.2,
    headY: 0.6,
    // The fist beside the head, not in it (posesClear.test.ts).
    shRx: -1.48,
    shRz: -1.51,
    elR: -1.84,
    shLx: -1.3,
    shLz: 0.35,
    elL: -0.6,
    kneeR: 0.45,
    hipRx: -0.3,
    kneeL: 0.15,
  }),
  hookR: pose({
    hipsY: 0.92,
    spineY: 1.2,
    spineX: 0.35,
    headY: -0.4,
    shRx: -1.6,
    shRz: 1.15,
    elR: -0.3,
    shLx: 0.5,
    shLz: 0.7,
    elL: -1.0,
    kneeL: 0.45,
    hipLx: -0.45,
  }),
  hookWindL: pose({
    hipsY: 0.9,
    spineY: 1.15,
    spineX: -0.2,
    headY: -0.6,
    shLx: -1.48,
    shLz: 1.51,
    elL: -1.84,
    shRx: -1.3,
    shRz: -0.35,
    elR: -0.6,
    kneeL: 0.45,
    hipLx: -0.3,
    kneeR: 0.15,
  }),
  hookL: pose({
    hipsY: 0.92,
    spineY: -1.2,
    spineX: 0.35,
    headY: 0.4,
    shLx: -1.6,
    shLz: -1.15,
    elL: -0.3,
    shRx: 0.5,
    shRz: -0.7,
    elR: -1.0,
    kneeR: 0.45,
    hipRx: -0.45,
  }),
  /** Shoved: both arms flung forward, leaning back off his heels. */
  shoved: pose({
    spineX: -0.35,
    headX: 0.25,
    shLx: -1.1,
    shLz: 0.5,
    elL: -0.3,
    shRx: -1.1,
    shRz: -0.5,
    elR: -0.3,
    hipLx: -0.4,
    kneeR: 0.3,
  }),
  offLow: pose({ shRx: -0.7, shRz: 0.15, elR: -0.4, shLx: -0.6, shLz: -0.35, elL: -0.6 }),
  offAim: pose({ shRx: -1.55, shRz: 0.15, elR: -0.05, shLx: -1.45, shLz: -0.45, elL: -0.35 }),
} satisfies Record<string, number[]>;
export type PoseName = keyof typeof POSES;

/** Row-major 3x3 rotation matrix. */
export type Mat3 = [number, number, number, number, number, number, number, number, number];
const I: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const rx = (a: number): Mat3 => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [1, 0, 0, 0, c, -s, 0, s, c];
};
const ry = (a: number): Mat3 => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
};
const rz = (a: number): Mat3 => {
  const c = Math.cos(a),
    s = Math.sin(a);
  return [c, -s, 0, s, c, 0, 0, 0, 1];
};
export function mul(a: Mat3, b: Mat3): Mat3 {
  const o = [0, 0, 0, 0, 0, 0, 0, 0, 0] as Mat3;
  for (let r = 0; r < 3; r++)
    for (let c = 0; c < 3; c++)
      o[r * 3 + c] = a[r * 3]! * b[c]! + a[r * 3 + 1]! * b[3 + c]! + a[r * 3 + 2]! * b[6 + c]!;
  return o;
}
export const apply = (m: Mat3, v: Vec3): Vec3 => ({
  x: m[0] * v.x + m[1] * v.y + m[2] * v.z,
  y: m[3] * v.x + m[4] * v.y + m[5] * v.z,
  z: m[6] * v.x + m[7] * v.y + m[8] * v.z,
});
/** Transpose = inverse for rotations. */
export const applyT = (m: Mat3, v: Vec3): Vec3 => ({
  x: m[0] * v.x + m[3] * v.y + m[6] * v.z,
  y: m[1] * v.x + m[4] * v.y + m[7] * v.z,
  z: m[2] * v.x + m[5] * v.y + m[8] * v.z,
});

export type Joint = { p: Vec3; R: Mat3 };
export type JointName =
  | 'root'
  | 'hips'
  | 'spine'
  | 'neck'
  | 'shoulderL'
  | 'elbowL'
  | 'handL'
  | 'shoulderR'
  | 'elbowR'
  | 'handR'
  | 'hipL'
  | 'kneeL'
  | 'footL'
  | 'hipR'
  | 'kneeR'
  | 'footR';
export type Skeleton = Record<JointName, Joint>;

function child(parent: Joint, offset: Vec3, local: Mat3): Joint {
  const o = apply(parent.R, { x: offset.x * BODY_SCALE, y: offset.y * BODY_SCALE, z: offset.z * BODY_SCALE });
  return { p: { x: parent.p.x + o.x, y: parent.p.y + o.y, z: parent.p.z + o.z }, R: mul(parent.R, local) };
}

/**
 * Same hierarchy, offsets and Euler order (XYZ) as the box human in the client.
 * Character faces +z at yaw 0; its left side is +x.
 */
export function forwardKinematics(pose: readonly number[], rootPos: Vec3, rootYaw: number): Skeleton {
  const a = (i: number): number => pose[i] ?? 0;
  const root: Joint = { p: { ...rootPos }, R: ry(rootYaw) };
  const hips = child(root, { x: 0, y: hipHeight(a(0)), z: 0 }, rx(a(1)));
  const spine = child(hips, { x: 0, y: RIG.spineY, z: 0 }, mul(rx(a(2)), ry(a(3))));
  const neck = child(spine, { x: 0, y: RIG.neckY, z: 0 }, mul(rx(a(4)), ry(a(5))));
  const shoulderL = child(spine, { x: RIG.shoulderX, y: RIG.shoulderY, z: 0 }, mul(rx(a(6)), rz(a(7))));
  const elbowL = child(shoulderL, { x: 0, y: -RIG.upperArm, z: 0 }, rx(a(8)));
  const handL = child(elbowL, { x: 0, y: -RIG.foreArm, z: 0 }, I);
  const shoulderR = child(spine, { x: -RIG.shoulderX, y: RIG.shoulderY, z: 0 }, mul(rx(a(9)), rz(a(10))));
  const elbowR = child(shoulderR, { x: 0, y: -RIG.upperArm, z: 0 }, rx(a(11)));
  const handR = child(elbowR, { x: 0, y: -RIG.foreArm, z: 0 }, I);
  const hipL = child(hips, { x: RIG.hipX, y: RIG.hipY, z: 0 }, rx(a(12)));
  const kneeL = child(hipL, { x: 0, y: -RIG.thigh, z: 0 }, rx(a(13)));
  const footL = child(kneeL, { x: 0, y: -RIG.shin, z: RIG.footZ }, I);
  const hipR = child(hips, { x: -RIG.hipX, y: RIG.hipY, z: 0 }, rx(a(14)));
  const kneeR = child(hipR, { x: 0, y: -RIG.thigh, z: 0 }, rx(a(15)));
  const footR = child(kneeR, { x: 0, y: -RIG.shin, z: RIG.footZ }, I);
  return {
    root,
    hips,
    spine,
    neck,
    shoulderL,
    elbowL,
    handL,
    shoulderR,
    elbowR,
    handR,
    hipL,
    kneeL,
    footL,
    hipR,
    kneeR,
    footR,
  };
}

export type HitVolume = {
  zone: Zone;
  part: number;
  pivot: JointName;
  a: Vec3;
  b: Vec3;
  r: number;
  /** It is the hand on the end of that forearm. */
  hand?: true;
  /** The outside of the head: only for a round that misses the head's own zone (see `RIM`). */
  rim?: true;
};

/**
 * Capsules in each pivot joint's local frame. `part` index = position in this list (stable;
 * the client attaches wounds to the same pivot). Order:
 * 0 head, 1 chest, 2 pelvis, 3 upper arm L, 4 forearm L, 5 upper arm R, 6 forearm R,
 * 7 thigh L, 8 shin L, 9 thigh R, 10 shin R.
 */
export const HIT_PARTS: readonly Omit<HitVolume, 'part'>[] = [
  // The head is drawn twice the size; its zone is a little smaller than it looks, so a head shot is earned.
  { zone: 'head', pivot: 'neck', a: { x: 0, y: 0.27, z: 0.02 }, b: { x: 0, y: 0.42, z: 0.02 }, r: 0.22 },
  { zone: 'torso', pivot: 'spine', a: { x: 0, y: 0.12, z: 0 }, b: { x: 0, y: 0.4, z: 0 }, r: 0.26 },
  { zone: 'torso', pivot: 'hips', a: { x: 0, y: -0.04, z: 0 }, b: { x: 0, y: 0.06, z: 0 }, r: 0.25 },
  { zone: 'arm', pivot: 'shoulderL', a: { x: 0, y: 0, z: 0 }, b: { x: 0, y: -0.216, z: 0 }, r: 0.11 },
  { zone: 'arm', pivot: 'elbowL', a: { x: 0, y: 0, z: 0 }, b: { x: 0, y: -0.25, z: 0 }, r: 0.1 },
  { zone: 'arm', pivot: 'shoulderR', a: { x: 0, y: 0, z: 0 }, b: { x: 0, y: -0.216, z: 0 }, r: 0.11 },
  { zone: 'arm', pivot: 'elbowR', a: { x: 0, y: 0, z: 0 }, b: { x: 0, y: -0.25, z: 0 }, r: 0.1 },
  { zone: 'leg', pivot: 'hipL', a: { x: 0, y: 0, z: 0 }, b: { x: 0, y: -0.234, z: 0 }, r: 0.14 },
  { zone: 'leg', pivot: 'kneeL', a: { x: 0, y: 0, z: 0 }, b: { x: 0, y: -0.2, z: 0.03 }, r: 0.14 },
  { zone: 'leg', pivot: 'hipR', a: { x: 0, y: 0, z: 0 }, b: { x: 0, y: -0.234, z: 0 }, r: 0.14 },
  { zone: 'leg', pivot: 'kneeR', a: { x: 0, y: 0, z: 0 }, b: { x: 0, y: -0.2, z: 0.03 }, r: 0.14 },
];
/**
 * The length of each shoe, which stands well out of the shin's own zone: a round at somebody's toes used
 * to hit the ground under them. It counts as the lower leg (`as`), so wounds and lost limbs work the same.
 */
const FEET = (
  [
    [8, 'kneeL'],
    [10, 'kneeR'],
  ] as const
).flatMap(([as, pivot]) =>
  // Two side by side: a shoe is wider than it is high.
  [-0.042, 0.042].map((x) => ({
    as,
    h: {
      zone: 'leg' as const,
      pivot,
      a: { x, y: -0.236, z: -0.085 },
      b: { x, y: -0.246, z: 0.235 },
      r: 0.066,
    },
  })),
);
/** A spot on a full-size hand, in its forearm's space: hands shrink toward the wrist. */
const fromWrist = (p: Vec3): Vec3 => ({
  x: p.x * HAND_SIZE,
  y: -RIG.foreArm + (p.y + RIG.foreArm) * HAND_SIZE,
  z: p.z * HAND_SIZE,
});
/**
 * The hands stand well out of the forearms' zones too: rounds went through the fingers. The palm with the
 * four fingers, and the thumb, counted as the forearm (`as`) and in its space.
 */
const HANDS = (
  [
    [4, 'elbowL', -1],
    [6, 'elbowR', 1],
  ] as const
).flatMap(([as, pivot, s]) =>
  [
    { a: { x: s * 0.035, y: -0.33, z: 0.015 }, b: { x: s * 0.055, y: -0.545, z: 0.015 }, r: 0.085 },
    { a: { x: s * 0.03, y: -0.32, z: 0.08 }, b: { x: s * 0.045, y: -0.42, z: 0.165 }, r: 0.045 },
  ].map(({ a, b, r }) => ({
    as,
    h: {
      zone: 'arm' as const,
      pivot,
      hand: true as const,
      a: fromWrist(a),
      b: fromWrist(b),
      r: r * HAND_SIZE,
    },
  })),
);
/** The same with a big head (see trip.ts): the head's zone grows with the drawn one. */
const BIG_HIT_PARTS: typeof HIT_PARTS = HIT_PARTS.map((h) =>
  h.zone === 'head' ? { ...h, a: { x: 0, y: 0.32, z: 0.05 }, b: { x: 0, y: 0.6, z: 0.03 }, r: 0.36 } : h,
);

/**
 * The head is drawn wider than its zone, so that a head shot is earned. Rounds at its edge used to go clean
 * through it: they graze it instead. A wound like one in the body, on the head, but not a head shot.
 */
const RIM: Omit<HitVolume, 'part'> = {
  zone: 'torso',
  pivot: 'neck',
  rim: true,
  a: { x: 0, y: 0.2, z: 0 },
  b: { x: 0, y: 0.42, z: 0 }, // as high as the head's own zone: rounds at the crown went clean through it
  r: 0.285,
};
const BIG_RIM: typeof RIM = { ...RIM, a: { x: 0, y: 0.32, z: 0.03 }, b: { x: 0, y: 0.6, z: 0.02 }, r: 0.42 };

/** World-space capsules for a posed skeleton: the `HIT_PARTS` in order, then the shoes, the hands and the head's rim. */
export function hitVolumes(s: Skeleton, big = false): HitVolume[] {
  const place = (h: Omit<HitVolume, 'part'>, part: number): HitVolume => {
    const j = s[h.pivot];
    const k = BODY_SCALE;
    const wa = apply(j.R, { x: h.a.x * k, y: h.a.y * k, z: h.a.z * k });
    const wb = apply(j.R, { x: h.b.x * k, y: h.b.y * k, z: h.b.z * k });
    return {
      ...h,
      r: h.r * k,
      part,
      a: { x: j.p.x + wa.x, y: j.p.y + wa.y, z: j.p.z + wa.z },
      b: { x: j.p.x + wb.x, y: j.p.y + wb.y, z: j.p.z + wb.z },
    };
  };
  return [
    ...(big ? BIG_HIT_PARTS : HIT_PARTS).map(place),
    ...[...FEET, ...HANDS].map((f) => place(f.h, f.as)),
    place(big ? BIG_RIM : RIM, 0),
  ];
}
