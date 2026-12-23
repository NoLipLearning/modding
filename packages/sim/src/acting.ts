import type { Move } from '@ci/shared';
import { forwardKinematics, pose, POSE_KEYS, POSES, type PoseKey } from './skeleton';

/**
 * Acted moves (Real Calls): whole-body acting for people in a car seat, on the ground, in cuffs or on
 * the back seat, posed by eye from how people hold themselves in real stops. A move is a few key
 * poses in time, plus the small motion that keeps it alive while it holds. Pure: the same name and
 * time always give the same pose, so both co-op players and the replay see the same thing.
 */
type Angles = Partial<Record<PoseKey, number>>;
type MoveDef = {
  /** Key poses and when they are reached (seconds). The last one holds until the next act. */
  keys: readonly (readonly [at: number, pose: readonly number[]])[];
  /** Small motion on top, `t` seconds into the move. */
  live?: (out: number[], t: number) => void;
  /**
   * Which way they turn: to the officer, straight ahead in the seat, out of the car's left door, round
   * to put their back to the officer or (`round`) to end up facing them, or (left out) as they were.
   */
  turn?: 'officer' | 'ahead' | 'out' | 'away' | 'round';
  /** Eyes: on the officer, or on what they are doing. */
  eyes: 'officer' | 'own';
  /** How quickly the body gets into it (higher is snappier). */
  rate?: number;
};

const ix = (k: PoseKey) => POSE_KEYS.indexOf(k);
const over = (base: readonly number[], o: Angles): number[] => POSE_KEYS.map((k, i) => o[k] ?? base[i]!);
const add = (out: number[], k: PoseKey, v: number) => (out[ix(k)]! += v);
/** A bump that comes and goes: `on` seconds out of every `every`, 0 to 1 and back. */
const now = (t: number, every: number, on: number, from = 0) => {
  const a = (((t - from) % every) + every) % every;
  return a < on ? Math.sin((a / on) * Math.PI) : 0;
};

const seat = (o: Angles) => over(POSES.sit, o);
/** Wrists together behind the back. */
const CUFFS: Angles = { shLx: 0.6, shLz: -0.25, elL: -0.75, shRx: 0.6, shRz: 0.25, elR: -0.75 };
/** Cuffed and sat back against them: the arms go in behind the back, so none shows beside the body. */
const SAT_ON_CUFFS: Angles = { shLx: 0.55, shLz: -0.6, elL: -0.15, shRx: 0.55, shRz: 0.6, elR: -0.15 };
/** Left forearm along the window sill, elbow out. */
const ON_SILL: Angles = { shLx: 0, shLz: 1.75, elL: -1.3 };

const SEAT_OUT = pose({
  hipsY: 0.68,
  spineX: 0.12,
  shLx: -0.7,
  shLz: 0.75,
  elL: -0.35,
  shRx: -0.6,
  shRz: -0.25,
  elR: -0.95,
  hipLx: -1.15,
  kneeL: 0.75,
  hipRx: -1.1,
  kneeR: 0.6,
});
/** Sat on the ground, propped back on the right arm, one leg folded in and the other out. */
const ELBOW = pose({
  hipsY: 0.14,
  hipsRX: -0.78,
  spineX: 0.06,
  spineY: -0.28,
  headX: 0.3,
  headY: 0.2,
  shLx: -0.35,
  shLz: 0.55,
  elL: -1.0,
  shRx: 0.95,
  shRz: -0.4,
  elR: -0.12,
  hipLx: -0.72,
  kneeL: 0.08,
  hipRx: -1.25,
  kneeR: 1.15,
});
const HANDS_KNEES = over(POSES.crawl, { headX: -0.35 });
/** Folded over the knees, chest low, the right arm in somebody else's hands: out to the side. */
const HELD_OUT = pose({
  hipsY: 0.42,
  hipsRX: 1.42,
  spineX: 0.12,
  headX: -0.35,
  headY: 0.4,
  shLx: -1.7,
  shLz: 0.5,
  elL: -1.1,
  shRx: 0.15,
  shRz: -1.45,
  elR: -0.05,
  hipLx: -1.75,
  kneeL: 1.95,
  hipRx: -1.6,
  kneeR: 1.85,
});
const HELD_BACK = over(HELD_OUT, { shRx: 0.75, shRz: 0.2, elR: -1.15, headX: -0.55 });
const CUFFED_SIT = pose({
  ...CUFFS,
  hipsY: 0.14,
  hipsRX: -0.12,
  spineX: 0.18,
  headX: -0.12,
  hipLx: -1.38,
  kneeL: 0.12,
  hipRx: -1.42,
  kneeR: 0.06,
});
const CUFFED_STAND = pose({ ...CUFFS, spineX: 0.12, headX: 0.05 });

const PULLED: MoveDef['keys'] = [
  // Somebody has the right wrist; the left hand still wants the wheel.
  [0, over(SEAT_OUT, { spineX: 0.2, shRx: -1.4, shRz: 0.05, elR: -0.15, shLx: -0.5, shLz: 1.1 })],
  // Tipping out of the door, arm straight, the other one flung back.
  [
    0.28,
    pose({
      hipsY: 0.75,
      hipsRX: 0.35,
      spineX: 0.45,
      headX: -0.55,
      shRx: -1.75,
      shRz: 0.05,
      elR: -0.05,
      shLx: 0.35,
      shLz: 1.25,
      elL: -0.5,
      hipLx: -1.1,
      kneeL: 0.9,
      hipRx: -0.75,
      kneeR: 0.55,
    }),
  ],
  // One foot down, bent double.
  [
    0.52,
    pose({
      hipsY: 0.74,
      hipsRX: 0.8,
      spineX: 0.35,
      headX: -0.45,
      shRx: -2.2,
      shRz: 0,
      elR: -0.05,
      shLx: -0.7,
      shLz: 0.6,
      elL: -0.5,
      hipLx: -1.35,
      kneeL: 0.95,
      hipRx: -0.65,
      kneeR: 0.75,
    }),
  ],
  // Knees and a hand hit the ground.
  [0.76, over(POSES.crawl, { headX: -0.1, shRx: -2.3, shLx: -1.3, elL: -0.3 })],
  // Down on the front, one arm still held out.
  [1, over(POSES.prone, { headX: -0.3, shRx: -2.6, shRz: -0.35, elR: -0.1, hipLx: -0.2, kneeL: 0.45 })],
];

const DEFS: Record<Move, MoveDef> = {
  // ---- behind the wheel ----
  sill: {
    keys: [[0, seat({ ...ON_SILL, spineY: 0.2, headX: -0.18 })]],
    live: (o, t) => add(o, 'elL', 0.22 * now(t, 5.3, 1.1, 2)),
    eyes: 'officer',
  },
  dig: {
    keys: [
      [
        0,
        seat({ spineX: 0.38, spineY: -0.95, headX: 0.42, headY: -0.45, shRx: -0.8, shRz: -0.55, elR: -0.6 }),
      ],
    ],
    // Things get moved aside, with a look up for wherever it could be.
    live: (o, t) => {
      add(o, 'shRx', 0.16 * Math.sin(t * 5.1));
      add(o, 'elR', 0.2 * Math.sin(t * 6.7 + 1));
      add(o, 'spineX', 0.05 * Math.sin(t * 2.3));
      const up = now(t, 5.7, 1.2, 3.4);
      add(o, 'headX', -0.4 * up);
      add(o, 'spineX', -0.12 * up);
    },
    turn: 'ahead',
    eyes: 'own',
  },
  papers: {
    keys: [
      [
        0,
        seat({
          spineX: 0.14,
          headX: 0.5,
          shLx: -0.5,
          shLz: -0.35,
          elL: -1.25,
          shRx: -0.5,
          shRz: 0.3,
          elR: -1.25,
        }),
      ],
    ],
    // Leafs through: a sheet goes over every second or so.
    live: (o, t) => {
      const leaf = now(t, 1.35, 0.7);
      add(o, 'elR', -0.35 * leaf);
      add(o, 'shRz', -0.22 * leaf);
      add(o, 'headY', 0.08 * Math.sin(t * 0.9));
    },
    turn: 'ahead',
    eyes: 'own',
  },
  readPaper: {
    keys: [[0, seat({ headX: 0.16, headY: -0.2, shRx: -1.4, shRz: -0.1, elR: -0.95, spineX: 0.04 })]],
    live: (o, t) => {
      add(o, 'headY', 0.09 * Math.sin(t * 1.9));
      add(o, 'elR', 0.05 * Math.sin(t * 1.3));
    },
    turn: 'ahead',
    eyes: 'own',
  },
  palms: {
    keys: [
      [
        0,
        seat({
          spineY: 0.45,
          headX: -0.12,
          shLx: -0.75,
          shLz: 0.65,
          elL: -0.95,
          shRx: -1.05,
          shRz: -0.05,
          elR: -0.75,
        }),
      ],
    ],
    live: (o, t) => {
      const beat = now(t, 1.7, 0.6);
      add(o, 'elL', 0.3 * beat);
      add(o, 'elR', 0.3 * beat);
      add(o, 'spineX', 0.05 * beat);
    },
    eyes: 'officer',
  },
  leanOut: {
    keys: [[0, seat({ ...ON_SILL, elL: -1.75, spineX: 0.16, spineY: 0.5, headX: -0.24 })]],
    live: (o, t) => add(o, 'headX', 0.07 * now(t, 4.1, 0.9, 1)),
    eyes: 'officer',
  },
  wheel: {
    keys: [
      [
        0,
        seat({
          spineX: -0.05,
          headX: -0.1,
          shLx: -0.3,
          shLz: 0.05,
          elL: -0.7,
          shRx: -1.2,
          shRz: 0.45,
          elR: -0.2,
        }),
      ],
    ],
    // Fingers on the wheel, and nothing to say.
    live: (o, t) => add(o, 'elR', 0.05 * now(t, 3.1, 0.5) * Math.sin(t * 18)),
    turn: 'ahead',
    eyes: 'own',
  },
  sign: {
    keys: [
      [
        0,
        seat({
          spineX: 0.2,
          headX: 0.5,
          headY: -0.08,
          shLx: -0.55,
          shLz: -0.3,
          elL: -1.1,
          shRx: -0.6,
          shRz: 0.35,
          elR: -1.05,
        }),
      ],
    ],
    live: (o, t) => {
      add(o, 'shRz', 0.07 * Math.sin(t * 11) + 0.08 * Math.sin(t * 1.1));
      add(o, 'elR', 0.05 * Math.sin(t * 13));
    },
    turn: 'ahead',
    eyes: 'own',
  },
  pullDoor: {
    keys: [
      [0, SEAT_OUT],
      [0.5, over(SEAT_OUT, { spineX: 0.5, spineY: -0.25, shLx: -1.5, shLz: 0.75, elL: -0.05, headX: -0.3 })],
      [1.1, over(SEAT_OUT, { spineX: -0.15, shLx: -1.0, shLz: 0.5, elL: -1.2 })],
      [1.6, over(SEAT_OUT, { spineX: -0.2, shLx: -1.0, shLz: 0.4, elL: -1.4, shRx: -0.9, elR: -0.4 })],
    ],
    turn: 'out',
    eyes: 'officer',
  },

  // ---- out of the truck and on the ground ----
  seatOut: {
    keys: [[0, SEAT_OUT]],
    live: (o, t) => {
      const beat = now(t, 1.5, 0.7);
      add(o, 'shRx', -0.35 * beat);
      add(o, 'elR', 0.35 * beat);
      add(o, 'spineX', 0.08 * beat);
      add(o, 'headX', -0.08 * beat);
    },
    turn: 'out',
    eyes: 'officer',
  },
  pulledOut: { keys: PULLED.map(([t, p]) => [t * 1.4, p] as const), eyes: 'own', rate: 16 },
  elbow: {
    keys: [[0, ELBOW]],
    // Tells you about it: the free hand jabs at you between breaths.
    live: (o, t) => {
      const jab = now(t, 1.25, 0.55, 0.3);
      add(o, 'shLx', -0.75 * jab);
      add(o, 'elL', 0.6 * jab);
      add(o, 'spineX', 0.09 * jab);
      add(o, 'spineX', 0.03 * Math.sin(t * 4.2));
    },
    turn: 'officer',
    eyes: 'officer',
  },
  kick: {
    keys: [
      [0, ELBOW],
      [0.22, over(ELBOW, { hipsRX: -0.95, hipLx: -1.6, kneeL: 2.35, shLx: -0.2, shLz: 0.9 })],
      [0.4, over(ELBOW, { hipsRX: -1.05, hipLx: -0.85, kneeL: 0.02, headX: 0.5, shLx: -0.1, shLz: 1.05 })],
      [0.54, over(ELBOW, { hipsRX: -1.05, hipLx: -0.8, kneeL: 0.05, headX: 0.5, shLx: -0.1, shLz: 1.0 })],
      [0.95, ELBOW],
    ],
    turn: 'officer',
    eyes: 'officer',
    rate: 18,
  },
  zapped: {
    keys: [
      [0, ELBOW],
      [
        0.12,
        pose({
          hipsY: 0.17,
          hipsRX: -1.5,
          spineX: -0.2,
          headX: -0.35,
          shLx: -0.25,
          shLz: 0.12,
          elL: -1.75,
          shRx: -0.25,
          shRz: -0.12,
          elR: -1.75,
          hipLx: -0.02,
          hipRx: 0.02,
        }),
      ],
      [
        1.9,
        over(POSES.down, {
          hipsRX: -1.5,
          spineX: -0.1,
          headX: -0.2,
          elL: -1.6,
          elR: -1.6,
          shLz: 0.3,
          shRz: -0.3,
        }),
      ],
      [2.7, over(POSES.down, { headX: 0.1, hipLx: -0.5, kneeL: 0.9 })],
      [4.2, ELBOW],
    ],
    live: (o, t) => {
      // Every muscle at once, then nothing, then the breath comes back.
      const k = t < 1.9 ? 1 : 0;
      for (const [i, key] of (['shLx', 'shRx', 'elL', 'elR', 'hipLx', 'hipRx', 'headX'] as const).entries())
        add(o, key, k * 0.055 * Math.sin(t * 52 + i * 1.7));
      add(o, 'spineX', (1 - k) * 0.05 * Math.sin(t * 5));
    },
    eyes: 'own',
    rate: 20,
  },
  wristHeld: {
    // Out to the side for a good while, then folded up behind the back.
    keys: [
      [0, over(POSES.prone, { shRx: -2.0, shRz: -0.8, elR: -0.1 })],
      [0.9, HELD_OUT],
      [4.6, HELD_OUT],
      [5.4, HELD_BACK],
    ],
    // Not holding still for it.
    live: (o, t) => {
      const wriggle = Math.sin(t * 7.3) * (0.4 + 0.6 * now(t, 1.7, 0.9, 0.5));
      add(o, 'spineY', 0.07 * wriggle);
      add(o, 'shRz', 0.08 * wriggle);
      add(o, 'headY', 0.18 * Math.sin(t * 2.6));
    },
    turn: 'away',
    eyes: 'own',
    rate: 12,
  },
  pullFree: {
    // A wrist held behind the back, wrenched loose: up on hands and knees, and round to face you.
    keys: [
      [0, HELD_BACK],
      [0.35, over(HELD_OUT, { headX: -0.7, spineX: -0.1, shRz: -0.8, elR: -0.6 })],
      [0.8, HANDS_KNEES],
      [1.25, over(ELBOW, { hipsRX: -0.2, spineX: 0.35, spineY: -0.7, shRx: -0.2, elR: -0.2 })],
      [1.7, ELBOW],
    ],
    turn: 'round',
    eyes: 'own',
    rate: 14,
  },
  rollOver: {
    keys: [
      [0, ELBOW],
      [0.55, over(ELBOW, { hipsRX: -0.2, spineX: 0.35, spineY: -0.75, shRx: -0.3, elR: -0.2, kneeR: 1.3 })],
      [1.25, HANDS_KNEES],
      [2.1, HANDS_KNEES],
      [3.0, POSES.prone],
    ],
    turn: 'away',
    eyes: 'own',
    rate: 9,
  },
  cuffedSit: {
    keys: [[0, CUFFED_SIT]],
    live: (o, t) => {
      add(o, 'spineX', 0.03 * Math.sin(t * 2.1));
      // Shifts about: nobody is comfortable like this.
      add(o, 'spineY', 0.14 * now(t, 6.1, 1.3, 2));
      add(o, 'kneeL', 0.3 * now(t, 7.3, 1.6, 4));
    },
    eyes: 'officer',
  },
  lifted: {
    keys: [
      [0, CUFFED_SIT],
      [
        0.7,
        pose({
          ...CUFFS,
          hipsY: 0.36,
          hipsRX: 0.3,
          spineX: 0.35,
          headX: -0.1,
          hipLx: -1.75,
          kneeL: 1.55,
          hipRx: -1.5,
          kneeR: 1.1,
        }),
      ],
      [
        1.5,
        pose({
          ...CUFFS,
          hipsY: 0.68,
          hipsRX: 0.3,
          spineX: 0.3,
          headX: 0.1,
          hipLx: -0.95,
          kneeL: 1.0,
          hipRx: -0.55,
          kneeR: 0.55,
        }),
      ],
      [2.3, CUFFED_STAND],
    ],
    eyes: 'own',
    rate: 10,
  },
  cuffedStand: {
    keys: [[0, CUFFED_STAND]],
    live: (o, t) => {
      // Back to the officer, as you stand with someone in cuffs: looks at the ground, then over a shoulder.
      add(o, 'headX', 0.3 * now(t, 6.5, 2.4, 1.5));
      add(o, 'headY', 0.8 * now(t, 5.1, 2.2, 0.4));
      add(o, 'spineX', 0.02 * Math.sin(t * 1.9));
    },
    turn: 'away',
    eyes: 'own',
  },
  lift: {
    // The one doing the lifting: bent at the knees, both hands under an arm, then up.
    keys: [
      [
        0,
        pose({
          hipsY: 0.68,
          hipsRX: 0.25,
          spineX: 0.45,
          headX: -0.15,
          shLx: -1.0,
          shLz: -0.1,
          elL: -0.3,
          shRx: -1.0,
          shRz: 0.1,
          elR: -0.3,
          hipLx: -1.0,
          kneeL: 1.1,
          hipRx: -0.8,
          kneeR: 1.0,
        }),
      ],
      [
        0.6,
        pose({
          hipsY: 0.68,
          hipsRX: 0.25,
          spineX: 0.5,
          headX: -0.15,
          shLx: -1.05,
          shLz: -0.1,
          elL: -0.25,
          shRx: -1.05,
          shRz: 0.1,
          elR: -0.25,
          hipLx: -1.0,
          kneeL: 1.1,
          hipRx: -0.8,
          kneeR: 1.0,
        }),
      ],
      [2.2, pose({ spineX: 0.08, shLx: -0.75, shLz: -0.1, elL: -0.75, shRx: -0.75, shRz: 0.1, elR: -0.75 })],
    ],
    eyes: 'own',
    rate: 9,
  },

  // ---- the back seat ----
  backSeat: {
    keys: [[0, seat({ ...SAT_ON_CUFFS, spineX: 0.1, headX: -0.3 })]],
    live: (o, t) => {
      add(o, 'headX', 0.07 * Math.sin(t * 1.6));
      add(o, 'spineX', 0.08 * now(t, 3.7, 0.9, 1));
    },
    turn: 'officer',
    eyes: 'officer',
  },
  backSeatAway: {
    keys: [[0, seat({ ...SAT_ON_CUFFS, spineX: 0.06, headX: 0.12, headY: -0.3 })]],
    live: (o, t) => {
      // Head back on the seat now and then, eyes on the roof.
      const back = now(t, 7.9, 2.4, 3);
      add(o, 'headX', -0.45 * back);
      add(o, 'spineX', -0.1 * back);
    },
    turn: 'ahead',
    eyes: 'own',
  },
};

const smooth = (v: number) => v * v * (3 - 2 * v);

function between(keys: MoveDef['keys'], t: number): number[] {
  let i = keys.findIndex(([at]) => at > t);
  if (i < 0) i = keys.length;
  if (i === 0) return keys[0]![1].slice();
  const [t0, a] = keys[i - 1]!;
  const next = keys[i];
  if (!next) return a.slice();
  const k = smooth((t - t0) / (next[0] - t0));
  return a.map((v, j) => v + (next[1][j]! - v) * k);
}

/** How far feet and knees may sink into the ground (soft gravel) before the whole body is lifted a little. */
const SINK = 0.03;
/** Between two key poses a foot can swing under the ground: raise the hips just enough. */
function onGround(p: number[]): number[] {
  for (let i = 0; i < 6; i++) {
    const s = forwardKinematics(p, { x: 0, y: 0, z: 0 }, 0);
    const low = Math.min(s.footL.p.y, s.footR.p.y, s.kneeL.p.y, s.kneeR.p.y) + SINK;
    if (low >= 0) break;
    p[0]! -= low * 1.2;
  }
  return p;
}

const SEATS: ReadonlySet<Move> = new Set<Move>([
  'sill',
  'dig',
  'papers',
  'readPaper',
  'palms',
  'leanOut',
  'wheel',
  'sign',
  'pullDoor',
  'seatOut',
  'backSeat',
  'backSeatAway',
]);

/** The pose `t` seconds into a move. */
export function movePose(name: Move, t: number): number[] {
  const d = DEFS[name];
  const out = between(d.keys, t);
  d.live?.(out, t);
  // Someone on a seat has their feet wherever the car's floor is.
  return SEATS.has(name) || (name === 'pulledOut' && t < 0.4) ? out : onGround(out);
}

/** Pulled out of the driver's door, `t` from 0 (in the seat, turned to the door) to 1 (on the ground, chest down). */
export const pulledOut = (t: number): number[] => {
  const p = between(PULLED, Math.min(1, Math.max(0, t)));
  return t > 0.28 ? onGround(p) : p;
};

/** How a move is turned, where its eyes go, how fast it is taken up, and how long until it only holds. */
export const moveInfo = (name: Move) => {
  const d = DEFS[name];
  return { turn: d.turn, eyes: d.eyes, rate: d.rate ?? 8, lasts: d.keys[d.keys.length - 1]![0] };
};
