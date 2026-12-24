import { add, CUFFED_SIT, CUFFS, now, over, seat, SAT_ON_CUFFS, type MoveDef } from './moveKit';
import { pose, POSES } from './skeleton';

/**
 * Whole-body moves for ordinary calls (Dec 23): on foot, going to the ground and back up, two more in
 * cuffs and three behind the wheel. Written the same way as the ones in acting.ts, which plays them.
 */
type More =
  | 'squareUp' | 'backOff' | 'begKneel' | 'sob' | 'laughBent' | 'outOfBreath' | 'dance' | 'stagger'
  | 'tantrum' | 'retch' | 'shiver' | 'peek' | 'shadowBox' | 'preach' | 'flex' | 'tieShoe' | 'sitDown'
  | 'getUp' | 'fallBack' | 'hugKnees' | 'cuffedKneel' | 'cuffedSulk' | 'handsOnWheel' | 'headOnWheel'
  | 'wheelDrum' | 'climbOut' | 'tumbleOut'; // prettier-ignore

const { sin, abs } = Math;
/** Knees over the feet, bent by `b`, hips dropped to match (a little less: the toes tip down). */
const crouched = (b: number) => ({ hipsY: 0.97 - 0.97 * (1 - Math.cos(b / 2)) + 0.07 * b, hipLx: -b / 2, kneeL: b, hipRx: -b / 2, kneeR: b }); // prettier-ignore

const SQUARE = pose({ ...crouched(0.3), spineX: 0.02, headX: 0.1, shLx: 0.05, shLz: 0.38, elL: -0.7, shRx: 0.05, shRz: -0.38, elR: -0.7, hipRx: 0.12 }); // prettier-ignore
const BACKED = pose({ ...crouched(0.3), spineX: -0.16, headX: 0.1, shLx: -1.0, shLz: 0.25, elL: -1.35, shRx: -1.05, shRz: -0.25, elR: -1.3, hipRx: 0.15 }); // prettier-ignore
const KNEES = pose({ hipsY: 0.56, kneeL: 1.57, kneeR: 1.57, spineX: 0.05 });
const BEG = over(KNEES, { spineX: 0.16, headX: -0.3, shLx: -1.0, shLz: -0.6, elL: -1.1, shRx: -1.0, shRz: 0.6, elR: -1.1 }); // prettier-ignore
const SOB = pose({ ...crouched(0.35), hipsRX: 0.18, spineX: 0.4, headX: 0.45, shLx: -1.72, shLz: -0.4, elL: -0.2, shRx: -1.72, shRz: 0.4, elR: -0.2 }); // prettier-ignore
const LAUGH_UP = pose({ spineX: -0.2, headX: -0.35, shLx: -0.35, shLz: -0.5, elL: -1.15, shRx: -0.35, shRz: 0.5, elR: -1.15 }); // prettier-ignore
const LAUGH_BENT = pose({ ...crouched(0.5), hipsRX: 0.35, spineX: 0.5, headX: 0.1, shLx: -0.4, shLz: -0.5, elL: -1.2, shRx: -0.95, shRz: 0.05, elR: -0.3 }); // prettier-ignore
const WINDED = pose({ ...crouched(0.5), hipsRX: 0.4, spineX: 0.5, headX: -0.4, shLx: -1.0, shLz: 0.12, elL: -0.25, shRx: -1.0, shRz: -0.12, elR: -0.25 }); // prettier-ignore
const LOOSE = pose({ spineX: 0.08, headX: 0.15, shLz: 0.25, elL: -0.35, shRz: -0.25, elR: -0.35 });
const FISTS = pose({ ...crouched(0.2), spineX: 0.12, headX: -0.05, shLx: -0.2, shLz: 0.25, elL: -1.5, shRx: -0.2, shRz: -0.25, elR: -1.5 }); // prettier-ignore
const RETCH = pose({ ...crouched(0.6), hipsRX: 0.42, spineX: 0.45, headX: 0.25, shLx: -0.85, shLz: -0.5, elL: -0.95, shRx: -1.2, shRz: 0.1, elR: -0.3 }); // prettier-ignore
const HUG = pose({ ...crouched(0.25), spineX: 0.18, headX: 0.15, shLx: -0.7, shLz: -0.85, elL: -1.25, shRx: -0.85, shRz: 0.85, elR: -1.25 }); // prettier-ignore
const GUARD = pose({ ...crouched(0.35), spineX: 0.15, headX: 0.1, shLx: -0.95, shLz: 0.05, elL: -1.75, shRx: -0.8, shRz: -0.05, elR: -1.95, hipRx: 0.08 }); // prettier-ignore
const SKY = pose({ spineX: -0.15, headX: -0.45, shLx: -2.35, shLz: 0.55, elL: -0.35, shRx: -2.35, shRz: -0.55, elR: -0.35 }); // prettier-ignore
const FLEX = pose({ spineX: -0.12, headX: -0.05, shLx: -1.35, shLz: 1.75, elL: -1.65, shRx: -1.35, shRz: -1.75, elR: -1.65 }); // prettier-ignore
const LACE = pose({ hipsY: 0.6, hipsRX: 0.15, spineX: 0.6, headX: 0.25, shLx: -1.05, shLz: -0.15, elL: -0.2, shRx: -1.1, shRz: 0.15, elR: -0.2, hipLx: -1.6, kneeL: 1.45, hipRx: -0.1, kneeR: 1.65 }); // prettier-ignore
const FLOOR = pose({ hipsY: 0.14, hipsRX: -0.12, spineX: 0.1, shLx: 0.35, shLz: 0.35, elL: -0.15, shRx: -0.45, elR: -0.5, hipLx: -1.15, kneeL: 0.25, hipRx: -1.19, kneeR: 0.12 }); // prettier-ignore
const LOW = pose({ hipsY: 0.42, hipsRX: 0.35, spineX: 0.4, headX: -0.1, shLx: -0.3, shLz: 0.5, elL: -0.2, shRx: 0.35, shRz: -0.35, elR: -0.1, hipLx: -1.75, kneeL: 2.0, hipRx: -1.6, kneeR: 1.9 }); // prettier-ignore
const TUCK = pose({ hipsY: 0.14, hipsRX: -0.05, spineX: 0.35, headX: 0.35, shLx: -0.95, shLz: -0.3, elL: -0.6, shRx: -0.95, shRz: 0.3, elR: -0.6, hipLx: -2.15, kneeL: 1.75, hipRx: -2.15, kneeR: 1.75 }); // prettier-ignore

export const MORE_MOVES: Record<More, MoveDef> = {
  // ---- on foot ----
  squareUp: {
    keys: [
      [0, SQUARE],
      [0.25, over(SQUARE, { spineX: -0.14, headX: -0.1 })],
      [0.6, over(SQUARE, { spineX: 0.12, headX: 0.08 })],
    ],
    live: (o, t) => {
      add(o, 'spineX', 0.08 * now(t, 2.6, 0.7, 1.4));
      add(o, 'headY', 0.1 * sin(t * 1.1));
      add(o, 'elL', 0.12 * sin(t * 2.3));
      add(o, 'elR', 0.12 * sin(t * 2.3 + 0.8));
    },
    turn: 'officer',
    eyes: 'officer',
    rate: 11,
  },
  backOff: {
    keys: [[0, BACKED]],
    live: (o, t) => {
      const push = now(t, 1.6, 0.6, 0.3);
      for (const k of ['elL', 'elR'] as const) add(o, k, 0.35 * push);
      add(o, 'headY', 0.14 * sin(t * 1.4) + 0.16 * now(t, 3.1, 0.5) * sin(t * 16));
    },
    turn: 'officer',
    eyes: 'officer',
    rate: 11,
  },
  begKneel: {
    keys: [
      [0, pose({ ...crouched(0.3), spineX: 0.2 })],
      [0.5, over(BEG, { hipsY: 0.72, hipLx: -0.75, kneeL: 1.45, hipRx: -0.4, kneeR: 1.3 })],
      [0.95, BEG],
    ],
    live: (o, t) => {
      const beg = sin(t * 5.2) * (0.35 + 0.65 * now(t, 2.4, 1.5, 1));
      add(o, 'shLx', 0.14 * beg);
      add(o, 'shRx', 0.14 * beg);
      add(o, 'spineX', 0.05 * beg);
    },
    turn: 'officer',
    eyes: 'officer',
    rate: 10,
  },
  sob: {
    keys: [[0, SOB]],
    live: (o, t) => {
      // Short shakes on the way out of each breath, then a long one in.
      const out = now(t, 2.7, 1.8);
      add(o, 'spineX', 0.05 * out * sin(t * 19) - 0.12 * now(t, 2.7, 0.9, 1.8));
      add(o, 'headX', 0.05 * out * sin(t * 19 + 1));
    },
    eyes: 'own',
  },
  laughBent: {
    keys: [
      [0, LAUGH_UP],
      [0.45, LAUGH_UP],
      [0.95, LAUGH_BENT],
      [2.6, LAUGH_BENT],
      [3.3, LAUGH_UP],
      [4.2, over(LAUGH_UP, { spineX: 0.05, headX: 0.05 })],
    ],
    live: (o, t) => {
      const ha = (t < 4 ? 1 : 0.35) * sin(t * 21);
      add(o, 'spineX', 0.045 * ha);
      add(o, 'headX', 0.05 * ha);
      // Slaps the knee.
      add(o, 'shRx', -0.45 * (t > 1 && t < 2.6 ? now(t, 0.55, 0.4) : 0));
    },
    eyes: 'own',
    rate: 12,
  },
  outOfBreath: {
    keys: [[0, WINDED]],
    live: (o, t) => {
      const b = sin(t * 5.4);
      add(o, 'spineX', 0.09 * b);
      add(o, 'hipsRX', 0.03 * b);
      // Tries to straighten up and say something, and can't.
      const up = now(t, 5.5, 1.6, 2.5);
      add(o, 'spineX', -0.25 * up);
      add(o, 'headX', -0.05 * b + 0.15 * up);
    },
    turn: 'officer',
    eyes: 'officer',
  },
  dance: {
    keys: [[0, LOOSE]],
    live: (o, t) => {
      const w = t * 6.2;
      const dip = 0.22 + 0.2 * sin(w * 2);
      add(o, 'hipsY', -0.97 * (1 - Math.cos(dip / 2)));
      for (const [h, k, s] of [
        ['hipLx', 'kneeL', 1],
        ['hipRx', 'kneeR', -1],
      ] as const) {
        const b = dip + 0.3 * Math.max(0, s * sin(w));
        add(o, h, -b / 2);
        add(o, k, b);
      }
      add(o, 'spineY', 0.32 * sin(w));
      add(o, 'headY', -0.2 * sin(w));
      add(o, 'headX', 0.12 * sin(w * 2));
      add(o, 'shLx', -0.7 + 0.45 * sin(w));
      add(o, 'shRx', -0.7 - 0.45 * sin(w));
      add(o, 'elL', -0.9 - 0.3 * sin(w * 2));
      add(o, 'elR', -0.9 - 0.3 * sin(w * 2));
    },
    eyes: 'officer',
  },
  stagger: {
    keys: [
      [0, LOOSE],
      [
        0.4,
        over(LOOSE, {
          ...crouched(0.45),
          hipsRX: 0.15,
          spineX: 0.35,
          spineY: 0.35,
          shLx: -0.6,
          shLz: 1.0,
          shRz: -0.7,
        }),
      ],
      [
        0.85,
        over(LOOSE, {
          ...crouched(0.3),
          hipsRX: -0.12,
          spineX: -0.2,
          spineY: -0.25,
          shLz: 0.8,
          shRx: -0.9,
          shRz: -1.2,
          headX: -0.1,
        }),
      ],
      [1.3, over(LOOSE, { ...crouched(0.35), hipsRX: 0.08, spineX: 0.25, shLz: 0.75, shRz: -0.75 })],
      [1.9, over(LOOSE, { ...crouched(0.15), spineX: 0.12 })],
    ],
    live: (o, t) => {
      add(o, 'spineY', 0.14 * sin(t * 1.3));
      add(o, 'spineX', 0.07 * sin(t * 0.9));
      add(o, 'headX', 0.09 * sin(t * 1.1 + 1));
      add(o, 'shLz', 0.12 * sin(t * 1.2));
      add(o, 'shRz', 0.12 * sin(t * 1.2 + 1));
    },
    eyes: 'officer',
    rate: 10,
  },
  tantrum: {
    keys: [[0, FISTS]],
    live: (o, t) => {
      // Stamps left, right, then stands there breathing through it.
      const mad = now(t, 3.4, 2.6);
      const w = t * 10;
      for (const [h, k, s] of [
        ['hipLx', 'kneeL', 1],
        ['hipRx', 'kneeR', -1],
      ] as const) {
        const lift = mad * Math.max(0, s * sin(w));
        add(o, h, -0.75 * lift);
        add(o, k, 0.95 * lift);
      }
      add(o, 'shLx', -0.45 * mad * abs(sin(w)));
      add(o, 'shRx', -0.45 * mad * abs(sin(w)));
      add(o, 'elL', 0.6 * mad * abs(sin(w)));
      add(o, 'elR', 0.6 * mad * abs(sin(w)));
      add(o, 'headY', 0.25 * mad * sin(w * 0.5));
      add(o, 'spineX', 0.05 * sin(t * 4));
    },
    eyes: 'own',
    rate: 11,
  },
  retch: {
    keys: [[0, RETCH]],
    live: (o, t) => {
      const heave = now(t, 3.2, 0.7, 0.8);
      add(o, 'spineX', 0.22 * heave);
      add(o, 'headX', -0.3 * heave);
      add(o, 'hipsRX', 0.06 * heave);
      add(o, 'spineX', 0.03 * sin(t * 3.1));
    },
    eyes: 'own',
  },
  shiver: {
    keys: [[0, HUG]],
    live: (o, t) => {
      const k = 0.5 + 0.5 * now(t, 2.9, 1.7);
      add(o, 'spineX', 0.018 * k * sin(t * 43));
      add(o, 'headY', 0.03 * k * sin(t * 47));
      add(o, 'elL', 0.05 * k * sin(t * 41));
      add(o, 'elR', 0.05 * k * sin(t * 39));
      // Rubs the arms warm.
      const rub = now(t, 5.1, 1.7, 2);
      add(o, 'shLx', 0.14 * rub * sin(t * 13));
      add(o, 'shRx', -0.14 * rub * sin(t * 13));
    },
    eyes: 'officer',
  },
  peek: {
    keys: [
      [0, pose({ spineX: 0.05 })],
      [
        0.5,
        pose({
          ...crouched(0.2),
          spineX: 0.28,
          spineY: 0.6,
          headX: -0.2,
          headY: -0.25,
          shLz: 0.2,
          shRz: -0.15,
        }),
      ],
      [
        1.7,
        pose({
          ...crouched(0.2),
          spineX: 0.3,
          spineY: 0.65,
          headX: -0.2,
          headY: -0.25,
          shLz: 0.2,
          shRz: -0.15,
        }),
      ],
      [
        2.3,
        pose({
          ...crouched(0.2),
          spineX: 0.28,
          spineY: -0.6,
          headX: -0.2,
          headY: 0.25,
          shLz: 0.15,
          shRz: -0.2,
        }),
      ],
      [
        3.5,
        pose({
          ...crouched(0.2),
          spineX: 0.3,
          spineY: -0.62,
          headX: -0.2,
          headY: 0.25,
          shLz: 0.15,
          shRz: -0.2,
        }),
      ],
      [4.1, pose({ spineX: 0.03 })],
    ],
    turn: 'officer',
    eyes: 'own',
  },
  shadowBox: {
    keys: [[0, GUARD]],
    live: (o, t) => {
      add(o, 'hipsY', -0.012 * (1 + sin(t * 11)));
      add(o, 'spineY', 0.1 * sin(t * 2.7));
      // Left, left, right.
      const [a, b, c] = [now(t, 2.6, 0.3, 0.3), now(t, 2.6, 0.3, 0.7), now(t, 2.6, 0.38, 1.1)];
      add(o, 'shLx', -0.5 * (a + b));
      add(o, 'elL', 1.55 * (a + b));
      add(o, 'spineY', -0.18 * (a + b) + 0.4 * c);
      add(o, 'shRx', -0.65 * c);
      add(o, 'elR', 1.75 * c);
    },
    turn: 'officer',
    eyes: 'officer',
    rate: 11,
  },
  preach: {
    keys: [[0, SKY]],
    live: (o, t) => {
      const shout = now(t, 2.2, 0.8, 0.4);
      for (const k of ['shLx', 'shRx'] as const) add(o, k, 0.35 * shout);
      for (const k of ['elL', 'elR'] as const) add(o, k, -0.4 * shout);
      add(o, 'spineX', 0.12 * shout + 0.03 * sin(t * 1.9));
      add(o, 'spineY', 0.14 * sin(t * 0.8));
    },
    eyes: 'own',
  },
  flex: {
    keys: [[0, FLEX]],
    live: (o, t) => {
      const pump = now(t, 1.5, 0.7, 0.4);
      add(o, 'elL', -0.2 * pump);
      add(o, 'elR', -0.2 * pump);
      // Admires one, then the other.
      add(o, 'headY', 0.7 * sin(t * 1.05));
      add(o, 'spineX', -0.04 * pump);
    },
    turn: 'officer',
    eyes: 'own',
    rate: 10,
  },
  tieShoe: {
    keys: [
      [0, pose({ ...crouched(0.4), spineX: 0.3, headX: 0.2 })],
      [0.7, LACE],
    ],
    live: (o, t) => {
      add(o, 'elL', 0.1 * sin(t * 6.1));
      add(o, 'elR', 0.1 * sin(t * 7.3 + 1));
      add(o, 'headX', -0.5 * now(t, 4.7, 1.1, 2.4));
    },
    eyes: 'own',
  },

  // ---- to the ground and back ----
  sitDown: {
    keys: [
      [0, pose({ ...crouched(0.5), hipsRX: 0.2, spineX: 0.3, headX: 0.2 })],
      [0.75, LOW],
      [1.35, over(FLOOR, { spineX: 0.3, hipLx: -1.6, kneeL: 1.1, hipRx: -1.5, kneeR: 0.8 })],
      [1.8, FLOOR],
    ],
    live: (o, t) => t > 1.8 && add(o, 'headX', 0.15 * now(t, 5.2, 1.6, 3)),
    eyes: 'own',
  },
  getUp: {
    keys: [
      [0, FLOOR],
      [0.65, over(LOW, { hipsY: 0.3 })],
      [1.3, over(LACE, { headX: -0.2, shLx: -0.9, elL: -0.4, shRx: -0.2, shRz: -0.3 })],
      [
        1.95,
        pose({
          ...crouched(0.6),
          hipsRX: 0.25,
          spineX: 0.35,
          headX: -0.1,
          shLx: -0.6,
          elL: -0.4,
          shRx: -0.5,
          elR: -0.4,
        }),
      ],
      [2.4, pose({ spineX: 0.04 })],
    ],
    eyes: 'own',
    rate: 9,
  },
  fallBack: {
    keys: [
      [
        0,
        pose({
          hipsRX: -0.1,
          spineX: -0.2,
          headX: 0.3,
          shLx: -1.3,
          shLz: 0.6,
          elL: -0.4,
          shRx: -1.4,
          shRz: -0.7,
          elR: -0.4,
        }),
      ],
      [
        0.35,
        pose({
          hipsY: 0.62,
          hipsRX: -0.3,
          spineX: 0.15,
          headX: 0.35,
          shLx: -1.2,
          shLz: 0.9,
          elL: -0.3,
          shRx: -1.2,
          shRz: -0.9,
          elR: -0.3,
          hipLx: -1.1,
          kneeL: 1.0,
          hipRx: -0.9,
          kneeR: 0.9,
        }),
      ],
      [
        0.65,
        pose({
          hipsY: 0.15,
          hipsRX: -0.45,
          spineX: 0.35,
          headX: 0.35,
          shLx: 0.5,
          shLz: 0.5,
          elL: -0.1,
          shRx: 0.5,
          shRz: -0.5,
          elR: -0.1,
          hipLx: -1.6,
          kneeL: 0.7,
          hipRx: -1.3,
          kneeR: 0.4,
        }),
      ],
      [
        1.1,
        over(FLOOR, { hipsRX: -0.3, shLx: 0.6, shLz: 0.4, shRx: 0.6, shRz: -0.4, elR: -0.15, spineX: 0.2 }),
      ],
    ],
    live: (o, t) => t > 1.1 && add(o, 'spineX', 0.04 * sin(t * 5)),
    turn: 'officer',
    eyes: 'officer',
    rate: 16,
  },
  hugKnees: {
    keys: [[0, TUCK]],
    live: (o, t) => {
      add(o, 'spineX', 0.07 * sin(t * 1.9));
      add(o, 'headX', 0.05 * sin(t * 1.9 + 0.4) - 0.4 * now(t, 7.7, 1.9, 4));
    },
    eyes: 'own',
  },

  // ---- in cuffs ----
  cuffedKneel: {
    keys: [[0, over(KNEES, { ...CUFFS, headX: 0.15 })]],
    live: (o, t) => {
      add(o, 'spineX', 0.03 * sin(t * 1.8));
      add(o, 'headX', -0.4 * now(t, 6.1, 1.8, 2));
      add(o, 'spineY', 0.16 * now(t, 7.3, 1.2, 4.5));
    },
    eyes: 'officer',
  },
  cuffedSulk: {
    keys: [[0, over(CUFFED_SIT, { ...SAT_ON_CUFFS, spineX: 0.36, headX: 0.5, headY: -0.3 })]],
    live: (o, t) => {
      add(o, 'spineX', 0.03 * sin(t * 1.5));
      // One big sigh.
      const sigh = now(t, 6.8, 1.8, 2);
      add(o, 'spineX', -0.14 * sigh);
      add(o, 'headX', -0.15 * sigh);
    },
    eyes: 'own',
  },

  // ---- behind the wheel ----
  handsOnWheel: {
    keys: [
      [
        0,
        seat({
          spineX: -0.03,
          headX: -0.05,
          shLx: -0.95,
          shLz: -0.38,
          elL: -0.75,
          shRx: -0.95,
          shRz: 0.38,
          elR: -0.75,
        }),
      ],
    ],
    live: (o, t) => {
      add(o, 'headY', 0.5 * now(t, 5.3, 1.5, 2));
      add(o, 'spineX', 0.012 * sin(t * 3));
    },
    turn: 'ahead',
    eyes: 'own',
  },
  headOnWheel: {
    keys: [
      [0, seat({ spineX: 0.05, shLx: -0.95, shLz: -0.4, elL: -0.75, shRx: -0.95, shRz: 0.4, elR: -0.75 })],
      [
        0.7,
        seat({
          spineX: 0.18,
          headX: 0.82,
          shLx: -1.1,
          shLz: -0.4,
          elL: -0.75,
          shRx: -1.1,
          shRz: 0.4,
          elR: -0.75,
        }),
      ],
    ],
    live: (o, t) => {
      add(o, 'spineX', 0.02 * sin(t * 1.6));
      // Bumps the forehead on it, twice.
      const bump = t > 1.5 ? now(t, 5.9, 0.35, 2) + now(t, 5.9, 0.35, 2.5) : 0;
      add(o, 'headX', -0.28 * bump);
    },
    turn: 'ahead',
    eyes: 'own',
  },
  wheelDrum: {
    keys: [
      [
        0,
        seat({
          spineX: -0.04,
          headX: -0.08,
          shLx: -0.1,
          shLz: 1.5,
          elL: -1.3,
          shRx: -1.2,
          shRz: 0.45,
          elR: -0.2,
        }),
      ],
    ],
    live: (o, t) => {
      add(o, 'elR', 0.09 * abs(sin(t * 9)) * (0.3 + now(t, 2.8, 1.7)));
      add(o, 'headX', 0.06 * sin(t * 4.5) * now(t, 6, 3));
      add(o, 'headY', 0.35 * now(t, 7.1, 1.4, 3));
    },
    turn: 'ahead',
    eyes: 'own',
  },
  /** Out over a low window sill, one leg and then the other (it carries him to its `to`, see stage.ts). */
  climbOut: {
    keys: [
      [
        0,
        pose({
          spineX: 0.25,
          headX: -0.1,
          shLx: -1.1,
          shLz: 0.5,
          elL: -0.4,
          shRx: -1.1,
          shRz: -0.5,
          elR: -0.4,
        }),
      ],
      [
        0.55,
        pose({
          ...crouched(0.2),
          spineX: 0.65,
          headX: -0.25,
          shLx: -1.3,
          shLz: 0.6,
          elL: -0.3,
          shRx: -1.3,
          shRz: -0.6,
          elR: -0.3,
          hipLx: -1.7,
          kneeL: 1.5,
        }),
      ],
      [
        1.1,
        pose({
          hipsY: 0.95,
          spineX: 0.8,
          headX: -0.4,
          shLx: -0.8,
          shLz: 0.9,
          elL: -0.3,
          shRx: -0.9,
          shRz: -0.8,
          elR: -0.3,
          hipLx: -0.9,
          kneeL: 0.5,
          hipRx: 0.5,
          kneeR: 1.6,
        }),
      ],
      [
        1.6,
        pose({
          ...crouched(0.7),
          spineX: 0.75,
          headX: -0.4,
          shLx: -0.7,
          shLz: 0.7,
          elL: -0.5,
          shRx: -0.5,
          shRz: -0.7,
          elR: -0.4,
        }),
      ],
      [
        2.2,
        pose({
          ...crouched(0.15),
          spineX: 0.25,
          headX: -0.1,
          shLx: -0.15,
          shLz: 0.25,
          elL: -0.4,
          shRx: -0.1,
          shRz: -0.25,
          elR: -0.4,
        }),
      ],
    ],
    eyes: 'officer',
    rate: 11,
  },
  /**
   * Out of a window head first (with `to`, like `climbOut`): up onto the sill on his belly, over it, down on
   * his hands and shoulders with his legs coming after, a moment in a heap, and up again on all fours.
   */
  tumbleOut: {
    keys: [
      [0, pose({ spineX: 0.35, headX: -0.1, shLx: -1.3, shLz: 0.4, elL: -0.4, shRx: -1.3, shRz: -0.4, elR: -0.4 })], // prettier-ignore
      [0.3, pose({ hipsY: 1.05, hipsRX: 0.3, spineX: 0.35, headX: -0.3, shLx: -1.7, shLz: 0.35, elL: -0.5, shRx: -1.6, shRz: -0.4, elR: -0.6, hipLx: -0.3, hipRx: 0.1, kneeR: 0.3 })], // prettier-ignore
      [0.65, pose({ hipsY: 1.75, hipsRX: 1.05, spineX: 0.3, headX: -0.4, shLx: -2.0, shLz: 0.3, elL: -0.3, shRx: -1.8, shRz: -0.45, elR: -0.5, hipLx: -0.35, kneeL: 0.5, hipRx: 0.1, kneeR: 0.9 })], // prettier-ignore
      [0.95, pose({ hipsY: 2.0, hipsRX: 1.7, spineX: 0.25, headX: -0.55, shLx: -2.2, shLz: 0.25, elL: -0.2, shRx: -1.9, shRz: -0.5, elR: -0.3, hipLx: 0, kneeL: 0.4, hipRx: -0.15, kneeR: 0.8 })], // prettier-ignore
      [1.2, pose({ hipsY: 1.6, hipsRX: 2.0, spineX: 0.25, spineY: 0.15, headX: -0.75, shLx: -2.5, shLz: 0.6, elL: -1.2, shRx: -2.3, shRz: -0.8, elR: -0.9, hipLx: -0.25, kneeL: 0.7, hipRx: -0.5, kneeR: 0.9 })], // prettier-ignore
      [1.42, pose({ hipsY: 0.75, hipsRX: 1.8, spineX: 0, spineY: 0.3, headX: -0.55, headY: 0.3, shLx: -1.9, shLz: 1.0, elL: -1.2, shRx: -2.4, shRz: -0.8, elR: -0.8, hipLx: 0, kneeL: 1.1, hipRx: -0.4, kneeR: 1.3 })], // prettier-ignore
      [1.65, pose({ hipsY: 0.24, hipsRX: 1.45, spineY: 0.3, headX: -0.1, headY: 0.4, shLx: -1.7, shLz: 1.0, elL: -0.9, shRx: -2.4, shRz: -0.6, elR: -0.5, hipLx: 0.05, kneeL: 0.5, hipRx: -0.9, kneeR: 1.5 })], // prettier-ignore
      [1.95, pose({ hipsY: 0.24, hipsRX: 1.35, spineY: -0.2, headX: -0.35, shLx: -1.2, shLz: 0.6, elL: -1.4, shRx: -1.3, shRz: -0.6, elR: -1.5, hipLx: -1.1, kneeL: 1.6, hipRx: -0.4, kneeR: 0.9 })], // prettier-ignore
      [2.35, over(POSES.crawl, { headX: -0.55 })],
      [2.75, pose({ hipsY: 0.5, hipsRX: 0.75, spineX: 0.6, headX: -0.6, shLx: -1.3, shLz: 0.4, elL: -0.15, shRx: -0.5, shRz: -0.9, elR: -0.5, hipLx: -2.1, kneeL: 1.9, hipRx: -1.0, kneeR: 1.7 })], // prettier-ignore
      [3.1, pose({ ...crouched(0.9), hipsRX: 0.3, spineX: 0.6, headX: -0.5, shLx: -0.4, shLz: 1.0, elL: -0.5, shRx: -0.3, shRz: -0.8, elR: -0.6 })], // prettier-ignore
    ],
    eyes: 'officer',
    rate: 22,
  },
};
