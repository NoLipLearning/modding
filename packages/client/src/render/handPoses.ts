import { packPose } from './handRig';
import { HAND_SHAPES, type Curl, type HandShape, type Vec } from './handSculpt';

/** The finger poses the gestures move between (see gestures.ts). Joints in degrees, knuckle first. */
const D = Math.PI / 180;
const c = (a: number, b: number, d: number): Curl => [a * D, b * D, d * D];
const TIGHT: readonly [Curl, Curl, Curl, Curl] = [
  c(82, 98, 52),
  c(85, 100, 52),
  c(87, 100, 52),
  c(88, 96, 50),
];
/** Thumbs: laid over the curled fingers, relaxed at the side, straight out, along the finger. */
const OVER: readonly [Vec, Vec, Vec] = [[0.5, 0.45, 0.75], [-0.25, 0.55, 0.8], [-0.85, 0.35, 0.35]]; // prettier-ignore
const EASY: readonly [Vec, Vec, Vec] = [[0.75, 0.6, 0.3], [0.45, 0.87, 0.2], [0.25, 0.95, 0.18]]; // prettier-ignore
const OUT: readonly [Vec, Vec, Vec] = [[0.9, 0.42, 0.1], [0.98, 0.2, -0.05], [0.98, 0.1, -0.18]]; // prettier-ignore
const ALONG: readonly [Vec, Vec, Vec] = [[0.45, 0.85, 0.3], [0.12, 0.98, 0.12], [0.02, 1, 0.06]]; // prettier-ignore
const MEET: readonly [Vec, Vec, Vec] = [[0.5, 0.5, 0.72], [0.12, 0.72, 0.68], [0.02, 0.9, 0.45]]; // prettier-ignore

const SHAPES = {
  /** Hanging loose: what a hand looks like on its way in and out. */
  loose: { fingers: [c(22, 30, 16), c(28, 36, 18), c(34, 40, 20), c(38, 42, 20)], spread: [0.05, 0.01, -0.03, -0.09], thumb: EASY }, // prettier-ignore
  /** Open, talking. */
  open: { fingers: [c(8, 14, 8), c(13, 18, 10), c(18, 22, 12), c(22, 26, 14)], spread: [0.12, 0.03, -0.06, -0.17], thumb: EASY }, // prettier-ignore
  /** Flat and firm: a stop sign, a chop. */
  flat: { fingers: [c(-3, 4, 2), c(-2, 4, 2), c(-2, 5, 2), c(-1, 6, 3)], spread: [0.02, 0, -0.01, -0.04], thumb: ALONG }, // prettier-ignore
  /** Fingers wide. */
  splay: { fingers: [c(-6, 6, 4), c(-5, 6, 4), c(-5, 8, 4), c(-3, 10, 6)], spread: [0.24, 0.06, -0.1, -0.3], thumb: OUT }, // prettier-ignore
  /** Bent back flat against something: a door, a chest, a ledge. */
  press: { fingers: [c(-10, 10, 6), c(-9, 10, 6), c(-9, 12, 6), c(-8, 14, 8)], spread: [0.15, 0.04, -0.06, -0.2], thumb: OUT }, // prettier-ignore
  /** Half closed, about to take hold. */
  reach: { fingers: [c(24, 26, 14), c(26, 28, 15), c(28, 30, 16), c(32, 34, 18)], spread: [0.1, 0.03, -0.05, -0.15], thumb: [[0.75, 0.45, 0.5], [0.5, 0.75, 0.42], [0.25, 0.9, 0.35]] }, // prettier-ignore
  /** Round a bar: a handle, a wheel, a lid. */
  hook: { fingers: [c(58, 72, 34), c(60, 74, 34), c(62, 74, 34), c(64, 72, 34)], spread: [0.03, 0, -0.01, -0.04], thumb: [[0.6, 0.4, 0.7], [0.05, 0.65, 0.75], [-0.4, 0.6, 0.65]] }, // prettier-ignore
  fist: { fingers: TIGHT, thumb: OVER },
  /** A fist gone soft. */
  soft: { fingers: [c(58, 70, 34), c(62, 74, 36), c(66, 76, 36), c(70, 74, 36)], spread: [0.02, 0, -0.01, -0.04], thumb: [[0.6, 0.6, 0.5], [0.2, 0.85, 0.5], [-0.15, 0.95, 0.3]] }, // prettier-ignore
  point: { fingers: [c(0, 5, 3), TIGHT[1], TIGHT[2], TIGHT[3]], thumb: OVER },
  /** Pointing, thumb up and loose: friendlier. */
  pointSoft: { fingers: [c(6, 12, 8), c(62, 78, 38), c(68, 80, 38), c(72, 78, 36)], thumb: EASY },
  /** The pointing finger hooked: "come here". */
  crook: { fingers: [c(34, 82, 44), TIGHT[1], TIGHT[2], TIGHT[3]], thumb: OVER },
  two: { fingers: [c(0, 5, 3), c(0, 5, 3), TIGHT[2], TIGHT[3]], spread: [0.13, -0.09, 0, 0], thumb: OVER },
  three: {
    fingers: [c(0, 5, 3), c(0, 5, 3), c(2, 6, 4), TIGHT[3]],
    spread: [0.16, 0, -0.16, 0],
    thumb: OVER,
  },
  thumbUp: { fingers: [c(76, 96, 50), TIGHT[1], TIGHT[2], TIGHT[3]], thumb: [[0.92, 0.38, 0.05], [1, 0.08, -0.05], [0.98, -0.02, -0.2]] }, // prettier-ignore
  ring: { fingers: [c(46, 58, 30), c(12, 18, 10), c(6, 14, 8), c(2, 12, 8)], spread: [0.26, 0.03, -0.08, -0.2], thumb: MEET }, // prettier-ignore
  /** A card, a slip or a key between finger and thumb. */
  pinch: { fingers: [c(46, 48, 22), c(56, 54, 26), c(64, 62, 30), c(70, 66, 32)], spread: [0.03, 0, -0.02, -0.06], thumb: MEET }, // prettier-ignore
  /** A pen. */
  pen: { fingers: [c(50, 42, 14), c(58, 52, 22), c(70, 72, 34), c(76, 76, 36)], spread: [0.02, 0.01, 0, -0.02], thumb: [[0.45, 0.6, 0.66], [0.0, 0.85, 0.52], [-0.05, 0.95, 0.3]] }, // prettier-ignore
  /** A pad or a book lying on the fingers, thumb on top. */
  tray: { fingers: [c(10, 16, 10), c(11, 17, 10), c(12, 18, 10), c(14, 20, 12)], spread: [0.1, 0.03, -0.04, -0.12], thumb: [[0.7, 0.35, 0.62], [0.25, 0.75, 0.6], [-0.15, 0.95, 0.2]] }, // prettier-ignore
  /** Round the shoulder mic, thumb on its button. */
  mic: {
    fingers: [c(50, 54, 26), c(54, 56, 26), c(58, 58, 28), c(62, 60, 28)],
    thumb: HAND_SHAPES.can.thumb,
  },
  /** The same, thumb pressed in. */
  micPress: { fingers: [c(54, 58, 28), c(58, 60, 28), c(62, 62, 30), c(66, 64, 30)], thumb: [[0.7, 0.3, 0.65], [0.35, 0.4, 0.85], [-0.4, 0.45, 0.8]] }, // prettier-ignore
} as const satisfies Record<string, HandShape>;

export type PoseName = keyof typeof SHAPES;
export const POSES = Object.fromEntries(
  Object.entries(SHAPES).map(([k, s]) => [k, packPose(s as HandShape)]),
) as Record<PoseName, number[]>;
