import * as THREE from 'three';
import { BODY_SCALE, HAND_SIZE } from '@ci/sim';
import { POSES } from './handPoses';
import { fingerBones, packPose, thumbBones } from './handRig';
import type { Vec } from './handSculpt';

/**
 * How a hand takes hold of a thing. The fingers are not one shape for everything: they close until they
 * touch what is there, so a thin handle and a fat cup are both held. Everything here is worked out in the
 * space of the jointed hand (handRig.ts: wrist at the origin, fingers +y, thumb +x, palm +z).
 *
 *   bar    a cup, a can, a handle: it stands in the fist, pointing out of it on the thumb's side
 *   card   a slip, a card, a pad: flat on the side of the first finger, the thumb pressed down on it
 *   palm   something big, held to the body with the open hand
 *   pen    between the tips of the thumb and the first finger, its end resting in the crook of the thumb
 */
type Held = {
  /** The spot on the thing that comes to the middle of the fist, or under the thumb. */
  mid?: Vec;
  /** Which way of the thing goes out of the fist on the thumb's side, and which way the fingers point. */
  thumb?: Vec;
  fingers?: Vec;
  /** On top of HELD_SIZE. */
  size?: number;
  /** The other hand closes on it too, when that arm is up. */
  both?: true;
  /**
   * Where the left hand goes on it (secondHand.ts), the same way: the spot on the thing that comes to the middle of
   * that fist (`flat`: to its open palm), what is on its thumb's side, and where its fingers point.
   */
  other?: { at: Vec; thumb: Vec; fingers: Vec; flat?: true };
  /** It hangs from the hand and swings, whichever way the hand is turned. */
  hangs?: true;
};
export type Grip = Held &
  (
    | {
        as: 'bar';
        /** How thick it is where the hand goes round it. */
        r: number;
      }
    | { as: 'card'; thick: number }
    /** Something big, held against the body with the open hand. */
    | { as: 'palm' }
    | { as: 'pen' }
  );

/** Held things hang from this point below the wrist, drawn this much bigger than on a table (hands are big in this game). */
export const HELD_AT = [0, -0.1 * HAND_SIZE, 0.02 * HAND_SIZE] as const;
export const HELD_SIZE = 1.4 * HAND_SIZE;
/** Units of the held thing for one unit of the hand. */
export const HAND = 2.15 * HAND_SIZE;
/** Where the jointed hand sits on the wrist. */
export const HAND_AT = [0, -0.02 * HAND_SIZE, 0.01 * HAND_SIZE] as const;
const PALM = 0.0155;
const THUMB_R = 0.0155;

/** Where the middle of a bar of radius `r` lies in front of the palm: y along the hand, z out of it. */
const barAt = (r: number): [number, number] => [Math.max(0.066, r + 0.044), PALM + r];

/** How far a point is from the piece of line that starts at (y, z), `len` long, at angle `a`. */
function away(cy: number, cz: number, y: number, z: number, a: number, len: number): number {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const t = Math.max(0, Math.min(len, (cy - y) * c + (cz - z) * s));
  return Math.hypot(cy - y - c * t, cz - z - s * t);
}

const STEP = Math.PI / 180;
/** Closes joint after joint until each bone lies against the bar. */
function wrap(
  r: number,
  root: readonly [number, number],
  bones: readonly number[],
  thick: number,
  from: number,
  turn: 1 | -1,
  most: readonly number[],
): number[] {
  const [cy, cz] = barAt(r);
  let [y, z] = root;
  let a = from;
  return bones.map((len, i) => {
    let bend = 0;
    while (bend < most[i]! * STEP && away(cy, cz, y, z, a + turn * (bend + STEP), len) >= r + thick)
      bend += STEP;
    a += turn * bend;
    y += Math.cos(a) * len;
    z += Math.sin(a) * len;
    return a;
  });
}

function roundBar(r: number): number[] {
  const fingers = fingerBones().map(({ root, bones, thick }) => {
    const a = wrap(r, [root[1], root[2]], bones, thick * 0.95, 0, 1, [92, 105, 70]);
    return [a[0]!, a[1]! - a[0]!, a[2]! - a[1]!] as const;
  });
  // The thumb comes round the other way, from the heel of the hand, above the first finger.
  const { root, bones } = thumbBones();
  // Round something thin it has to pass over the fingertips; round a cup it lies on the cup beside them.
  const thin = Math.max(0, Math.min(1, (0.024 - r) / 0.005));
  const lean = [0.4 + 0.12 * thin, 0.1 + 0.12 * thin, -0.05 - 0.2 * thin];
  const flat = lean.map((x) => Math.sqrt(1 - x * x));
  const a = wrap(
    r,
    [root[1], root[2]],
    bones.map((b, i) => b * flat[i]!),
    THUMB_R,
    100 * STEP,
    -1,
    [100, 80, 60],
  );
  const thumb = a.map((q, i): Vec => [lean[i]!, Math.cos(q) * flat[i]!, Math.sin(q) * flat[i]!]);
  return packPose({
    fingers: fingers as never,
    spread: [0.02, 0, -0.01, -0.03],
    thumb: thumb as never,
  });
}

/** The middle of the open hand. */
const PALM_AT: Vec = [0, 0.085, PALM + 0.001];
/** The side of the first finger, where a card lies, and the spot under the thumb. */
const CARD_AT = [0.0445, 0.103, 0.044] as const;
function onFinger(thick: number): number[] {
  const D = STEP;
  const up = Math.min(0.25, (thick / HAND) * 11);
  return packPose({
    fingers: [
      [52 * D, 62 * D, 30 * D],
      [58 * D, 68 * D, 32 * D],
      [64 * D, 72 * D, 34 * D],
      [70 * D, 72 * D, 34 * D],
    ],
    spread: [0, 0, 0, 0],
    thumb: [
      [0.56 + up, 0.72, 0.36],
      [0.24 + up, 0.86, 0.44],
      [-0.1, 0.93, 0.36],
    ],
  });
}

/** How big a thing is drawn in the hand, and how thick that makes a bar, in the hand's own units. */
const drawn = (g: Grip) => HELD_SIZE * (g.size ?? 1);
const radius = (g: Grip & { as: 'bar' }) => (g.r * drawn(g)) / HAND;

const made = new Map<Grip, number[]>();
/** The fingers of a grip. */
export function fingersFor(g: Grip): number[] {
  let p = made.get(g);
  if (!p) {
    if (g.as === 'bar') p = roundBar(radius(g));
    else if (g.as === 'card') p = onFinger(drawn(g) * g.thick);
    else if (g.as === 'palm') p = POSES.flat;
    else p = POSES.pen;
    made.set(g, p);
  }
  return p;
}

/** The left hand's, where it has hold too: under something flat they curl up round its sides. */
const CURLED: Grip = { as: 'bar', r: 0.06 };
export const otherFingers = (g: Grip): number[] => fingersFor(g.other?.flat ? CURLED : g);

/** Where a pen's middle is and which way it writes, in the hand's space. */
const PEN_AT: Vec = [0.036, 0.1, 0.05];
const PEN_WAY: Vec = [-0.5, 0.6, 0.6];

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _c = new THREE.Vector3();
const _q = new THREE.Quaternion();
const basis = (thumb: THREE.Vector3, fingers: THREE.Vector3) => {
  const up = thumb.clone().normalize();
  const on = fingers.clone().addScaledVector(up, -fingers.dot(up)).normalize();
  return new THREE.Matrix4().makeBasis(_c.crossVectors(up, on), up, on);
};
/** From the jointed hand's space to the right wrist's. */
const toWrist = ([x, y, z]: Vec, out: THREE.Vector3) => out.set(z * HAND, -y * HAND, x * HAND);

/** The middle of the grip, in the hand's space times HAND: things grow and swing about it. */
export function spotOf(g: Grip, out: THREE.Vector3): THREE.Vector3 {
  if (g.as === 'pen') return toWrist(PEN_AT, out);
  if (g.as === 'card') return toWrist(CARD_AT, out);
  if (g.as === 'palm') return toWrist(PALM_AT, out);
  const [y, z] = barAt(radius(g));
  return toWrist([0, y, z], out);
}

/**
 * The left wrist that has hold of a thing by its `other`: `at` comes in as the spot on it and `turn` as the way the
 * thing is turned, and they go out as where that wrist is and how it is turned. `hand`: how big the hands are.
 */
export function otherWrist(g: Grip, hand: number, at: THREE.Vector3, turn: THREE.Quaternion): void {
  const { thumb, fingers, flat } = g.other!;
  const from = basis(_a.set(...thumb), _b.set(...fingers));
  const to = basis(_a.set(0, 0, 1), _b.set(0, -1, 0));
  _q.setFromRotationMatrix(from.multiply(to.transpose()));
  turn.multiply(_q);
  // The right hand in a mirror.
  if (flat) toWrist(PALM_AT, _a);
  else spotOf(g, _a);
  _a.set(-_a.x, _a.y, _a.z).multiplyScalar(hand);
  at.sub(_a.add(_b.set(...HAND_AT)).applyQuaternion(turn));
}

/** Puts a thing into the right hand, in the hand's space times HAND. Things stand on their base or lie along +x. */
export function putInHand(model: THREE.Object3D, g: Grip): void {
  const size = drawn(g);
  const thumb = _a.set(...(g.thumb ?? [0, 1, 0]));
  const fingers = _b.set(...(g.fingers ?? (g.as === 'card' ? [1, 0, 0] : [0, 0, 1])));
  const from = basis(thumb, fingers);
  const to =
    g.as === 'pen' ? basis(toWrist(PEN_WAY, _a), _b.set(0, 0, -1)) : basis(_a.set(0, 0, 1), _b.set(0, -1, 0));
  spotOf(g, model.position);
  model.quaternion.setFromRotationMatrix(to.multiply(from.transpose()));
  model.scale.setScalar(size);
  model.position.sub(
    _a
      .set(...(g.mid ?? [0, 0, 0]))
      .multiplyScalar(size)
      .applyQuaternion(model.quaternion),
  );
}

/** The rim of a car's steering wheel: 18 mm, whatever the size of the hand round it. */
export const RIM: Grip = { as: 'bar', r: 0.018 / BODY_SCALE / HELD_SIZE };
/** How the wrists turn to it, left and right, with the arms `AT_WHEEL` (sim skeleton.ts). */
export const WHEEL_WRISTS = [1, -1].map((s) =>
  new THREE.Quaternion().setFromEuler(new THREE.Euler(0.437, 0.043 * s, -0.971 * s)),
) as [THREE.Quaternion, THREE.Quaternion];

/** Under a long gun in front of the trigger, lying in the open hand: short arms don't get to the far end of it. */
const FORE = {
  at: [0.2, 0.03, 0.068],
  thumb: [0.26, -0.966, 0],
  fingers: [0.966, 0.26, 0],
  flat: true,
} satisfies Held['other'];

/** What has a grip of its own: everything anybody holds. */
export const GRIPS: Partial<Record<string, Grip>> = {
  // Round the bottom of the ring, the rest of it standing up out of the fist.
  donut: { as: 'bar', r: 0.034, mid: [0, 0.024, 0], thumb: [1, 0, 0], fingers: [0, 0, 1], size: 1.5 },
  nozzle: { as: 'bar', r: 0.029 },
  cup: { as: 'bar', r: 0.036, mid: [0, 0.04, 0], size: 1.6 },
  glass: { as: 'bar', r: 0.049, mid: [0, 0.085, 0], size: 1.15 },
  can: { as: 'bar', r: 0.033, mid: [0, 0.045, 0], size: 1.6 },
  bottle: { as: 'bar', r: 0.034, mid: [0, 0.08, 0], size: 1.3 },
  milk: { as: 'bar', r: 0.052, mid: [0, 0.08, 0], size: 1.12 },
  mic: { as: 'bar', r: 0.024, mid: [0, 0.06, 0] },
  tableLeg: { as: 'bar', r: 0.027, mid: [0, 0.06, 0] },
  bigFish: { as: 'bar', r: 0.036, mid: [0, 0.12, 0] },
  foldingChair: {
    as: 'bar',
    r: 0.018,
    mid: [0, 0.03, 0.02],
    thumb: [1, 0, 0],
    fingers: [0, 0, 1],
    size: 0.85,
  },
  lostShoe: { as: 'bar', r: 0.042, mid: [0, 0.055, -0.055], fingers: [0, 0, -1], size: 1.3 },
  trafficCone: { as: 'bar', r: 0.036, mid: [0, 0.05, 0] },
  keys: { as: 'bar', r: 0.017, mid: [0, 0.035, 0], size: 2 },
  towel: { as: 'bar', r: 0.03, mid: [0, 0.02, 0], size: 1.4 },
  // By the handle, the bowl of it out to the left.
  hugeMug: { as: 'bar', r: 0.018, mid: [0.19, 0.095, 0], fingers: [0, 0, -1] },
  laundryBag: { as: 'bar', r: 0.045, mid: [0, 0.545, 0], size: 0.68, hangs: true },
  // By its handles.
  foodBag: { as: 'bar', r: 0.014, mid: [0, 0.345, 0], thumb: [1, 0, 0], fingers: [0, -1, 0], hangs: true },
  lootBag: { as: 'bar', r: 0.014, mid: [0, 0.345, 0], thumb: [1, 0, 0], fingers: [0, -1, 0], hangs: true },
  // What falls out of it, should anybody pick it up.
  towelRoll: { as: 'bar', r: 0.075, mid: [0, 0.076, 0], thumb: [0.955, 0, -0.296], size: 0.7 },
  shampoo: { as: 'bar', r: 0.051, mid: [-0.02, 0.052, 0], thumb: [1, 0, 0], size: 0.95 },
  candleJar: { as: 'bar', r: 0.05, mid: [0, 0.044, 0], size: 1.25 },
  slipperPair: { as: 'card', thick: 0.024, mid: [0.09, 0.012, 0], fingers: [0, 0, 1] },
  droneNet: { as: 'card', thick: 0.03, mid: [0, 0.03, 0.2], fingers: [0, 0, -1], size: 0.8 },
  foodBagArm: { as: 'palm', mid: [0.02, 0.07, -0.072], thumb: [0, 1, 0], fingers: [-1, 0, 0] },
  chips: { as: 'bar', r: 0.028, mid: [0, 0.15, 0] },
  deskPlant: { as: 'bar', r: 0.07, mid: [0, 0.055, 0] },
  extinguisher: { as: 'bar', r: 0.034, mid: [0, 0.05, 0] },
  fireNozzle: { as: 'bar', r: 0.024, mid: [0, -0.09, 0.04], thumb: [0, 1, 0.25], both: true },
  fireAxe: { as: 'bar', r: 0.0235, mid: [0.02, -0.07, 0], both: true },
  megaphone: { as: 'bar', r: 0.018, mid: [0.03, -0.045, -0.07] },
  // By the papered end, the rest standing up out of the fist.
  hotDog: { as: 'bar', r: 0.052, mid: [0, 0.05, -0.075], thumb: [0, 0, 1], fingers: [0.7, 1, 0], size: 0.95 },
  peach: { as: 'bar', r: 0.05, mid: [0, 0.035, 0], size: 1.2 },
  gnome: { as: 'bar', r: 0.05, mid: [0, 0.1, 0] },
  // A tilt of the blade toward what it points at.
  knife: { as: 'bar', r: 0.018, mid: [0.06, 0.013, 0], thumb: [1, 0, -0.35], fingers: [0.35, 0, 1] },
  flashlight: { as: 'bar', r: 0.0205, mid: [-0.02, 0.0185, 0], thumb: [1, 0, -0.35], fingers: [0.35, 0, 1] },
  boxCutter: {
    as: 'bar',
    r: 0.02,
    mid: [-0.02, 0.012, 0],
    thumb: [1, 0, -0.35],
    fingers: [0.35, 0, 1],
    size: 1.4,
  },
  breadBag: {
    as: 'bar',
    r: 0.045,
    mid: [-0.08, 0.05, 0],
    thumb: [1, 0, -0.5],
    fingers: [0.5, 0, 1],
    size: 0.9,
  },
  // By the back handle, blade ahead.
  trimmer: { as: 'bar', r: 0.026, mid: [0.02, 0.18, 0], fingers: [1, 0, 0], size: 0.9 },
  controller: { as: 'bar', r: 0.026, mid: [0.065, 0, 0.035], fingers: [0, 0, -1], both: true },
  // By its lower end, most of it out of the fist, the screen half towards them.
  phone: { as: 'bar', r: 0.03, mid: [-0.05, 0.01, 0], thumb: [1, 0, 0], fingers: [0, -0.7, -1], size: 1.4 },
  // At the ear: from there along the cheek to the mouth.
  phoneEar: {
    as: 'bar',
    r: 0.036,
    mid: [0.03, 0.02, 0],
    thumb: [1, 0, 0.55],
    fingers: [0.55, 0, -1],
    size: 1.4,
  },
  phoneUp: {
    as: 'bar',
    r: 0.014,
    mid: [0.045, 0.006, 0.055],
    size: 1.4,
    thumb: [0, 0, -1],
    fingers: [0, -1, 0],
    both: true,
  },
  ticket: { as: 'card', thick: 0.004, mid: [0.03, 0, 0] },
  insurance: { as: 'card', thick: 0.004, mid: [0.03, 0, 0], size: 1.35 },
  receipt: { as: 'card', thick: 0.004, mid: [0.03, 0, 0] },
  licence: { as: 'card', thick: 0.006, mid: [-0.02, 0, 0], size: 1.75 },
  papers: { as: 'card', thick: 0.014, mid: [0.04, 0, 0], size: 0.9 },
  envelope: { as: 'card', thick: 0.01, mid: [0.03, 0, 0] },
  ticketBook: { as: 'card', thick: 0.028, mid: [0.025, 0, 0], size: 0.85 },
  clipboard: { as: 'card', thick: 0.012, mid: [0.035, 0, 0], size: 0.85 },
  folder: { as: 'card', thick: 0.02, mid: [-0.01, 0, 0], size: 0.85 },
  wallet: { as: 'card', thick: 0.026, mid: [-0.03, 0, 0], size: 1.45 },
  baggie: { as: 'card', thick: 0.016, mid: [0, 0, -0.025], fingers: [0, 0, 1], size: 1.2 },
  cookie: { as: 'card', thick: 0.022, mid: [-0.04, 0.07, -0.011], thumb: [0, 0, 1] },
  tongs: { as: 'card', thick: 0.024, mid: [-0.06, 0, 0] },
  flipFlop: { as: 'card', thick: 0.028, mid: [0, 0, -0.1], fingers: [0, 0, 1] },
  diaper: { as: 'card', thick: 0.05, mid: [-0.06, 0.004, 0] },
  pizzaBox: { as: 'card', thick: 0.092, mid: [0.01, 0, 0], size: 0.75 },
  // Between two open hands, one flat on each side: it has no handle anybody could throw it by.
  bucket: {
    as: 'palm',
    mid: [0.018, -0.06, 0.05],
    thumb: [0, 1, 0],
    fingers: [0, 0, 1],
    other: { at: [0.382, -0.06, 0.05], thumb: [0, 1, 0], fingers: [0, 0, 1] },
  },
  // By the grip, the barrel ahead: the size a drawn gun is.
  pistol: {
    as: 'bar',
    r: 0.02,
    mid: [-0.06, 0.016, 0.045],
    thumb: [0, 0, -1],
    fingers: [1, 0, 0],
    size: 1.07,
  },
  // By the grip too; the other hand is up under the barrel (`LOW_READY` in sim/src/stage.ts).
  shotgun: {
    as: 'bar',
    r: 0.02,
    mid: [-0.032, 0.03, 0.1],
    thumb: [0, 0, -1],
    fingers: [1, 0, 0],
    size: 1.3,
    other: FORE,
  },
  rifle: {
    as: 'bar',
    r: 0.02,
    mid: [-0.032, 0.03, 0.1],
    thumb: [0, 0, -1],
    fingers: [1, 0, 0],
    size: 1.3,
    other: FORE,
  },
  lmg: {
    as: 'bar',
    r: 0.02,
    mid: [-0.032, 0.03, 0.1],
    thumb: [0, 0, -1],
    fingers: [1, 0, 0],
    size: 1.3,
    other: FORE,
  },
  // By the end of its grip, at arm's length.
  pinchedPistol: { as: 'card', thick: 0.034, mid: [-0.062, 0, 0.1], fingers: [0, 0, -1] },
  pen: { as: 'pen', mid: [0, 0.04, 0], size: 1.2 },
  // The ambulance crew's (medicKit.ts): built with +z out along the arm.
  penlight: { as: 'pen', mid: [0, 0.03, 0.05], thumb: [0, 0, 1], fingers: [0, 1, 0] },
  narcan: { as: 'pen', mid: [0, 0.02, 0.06], thumb: [0, 0, 1], fingers: [0, 1, 0] },
  oxygen: { as: 'pen', mid: [0.1, -0.02, 0.02], thumb: [0, 0, 1], fingers: [0, 1, 0] },
  gauze: { as: 'bar', r: 0.048, mid: [0, 0, 0.06], thumb: [1, 0, 0], size: 1.25 },
  bagMask: { as: 'bar', r: 0.088, mid: [0.14, 0.02, 0.02], size: 0.8, both: true },
  // By its edge, the sticky side down.
  defibPad: { as: 'card', thick: 0.016, mid: [0.02, -0.06, 0.108], thumb: [0, 0, -1], fingers: [0, 1, 0] },
  sheet: { as: 'card', thick: 0.036, mid: [-0.03, -0.015, 0], fingers: [0, 0, 1], size: 0.75, both: true },
  medicBoard: {
    as: 'card',
    thick: 0.018,
    mid: [0.05, 0.006, 0.008],
    thumb: [0, 0.955, -0.296],
    fingers: [0, 0.296, 0.955],
  },
  // By the hook it hangs from; the bag by its handles.
  drip: { as: 'bar', r: 0.02, mid: [-0.08, 0.11, 0], thumb: [1, 0, 0], fingers: [0, 1, 0], hangs: true },
  jumpBag: {
    as: 'bar',
    r: 0.026,
    mid: [0, -0.024, 0],
    thumb: [1, 0, 0],
    fingers: [0, -1, 0],
    size: 0.9,
    hangs: true,
  },
};
