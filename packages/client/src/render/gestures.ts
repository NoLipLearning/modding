import type { BeatName } from '@ci/shared';
import type { HAND_SHAPES } from './handSculpt';

/**
 * Plan 13 step 5: the officer's arms doing things, seen from the chest camera. A gesture is a few
 * keyframes per hand (camera space: x right, y up, -z ahead) and a hand shape; `gestureLook` is a
 * pure function of the time since it started, so play and the incident video agree.
 *
 * A gesture never moves the camera. With a tool drawn, it uses the free left hand and the gun stays
 * up; drawing mid-gesture cancels the right-hand one at once (the caller drops it).
 */

export type Shape = keyof typeof HAND_SHAPES;
export type GestureId =
  | 'doorPush'
  | 'doorPull'
  | 'kick'
  | 'radio'
  | 'cuff'
  | 'pickUp'
  | 'point'
  | 'stop'
  | 'beckon'
  | 'patdown'
  | 'license'
  | 'notebook'
  | 'ticket'
  | 'trunk'
  | 'bandage'
  | 'revive'
  | 'spikeLay'
  | 'mantle'
  | 'palm'
  | 'shrug'
  | 'chop';

/** [time 0..1, x, y, z, rx, ry, rz] */
type Key = readonly [number, number, number, number, number, number, number];
type Track = { side: 'L' | 'R'; shape: Shape; keys: readonly Key[]; holds?: string };
type Gesture = { dur: number; tracks: readonly Track[]; contact: number };

export type HandPose = {
  side: 'L' | 'R';
  shape: Shape;
  x: number;
  y: number;
  z: number;
  rx: number;
  ry: number;
  rz: number;
  /** What is in this hand: a name from paperwork.ts. */
  holds?: string;
};

const H = Math.PI / 2;
/** Just below the frame, where a hand comes from and goes back to. */
const LOW = -0.75;

const G: Record<GestureId, Gesture> = {
  // Flat palm on the door at chest height, a push, then the hand drops away.
  doorPush: {
    dur: 0.6,
    contact: 0.4,
    tracks: [
      {
        side: 'R',
        shape: 'open',
        keys: [
          [0, 0.3, LOW, -0.35, 0, 0, 0],
          [0.4, 0.14, -0.12, -0.52, 0, -0.15, 0],
          [0.6, 0.14, -0.1, -0.6, 0, -0.15, 0],
          [1, 0.32, LOW, -0.4, 0, 0, 0],
        ],
      },
    ],
  },
  // Reach out, close on the handle, haul it back.
  doorPull: {
    dur: 0.7,
    contact: 0.35,
    tracks: [
      {
        side: 'R',
        shape: 'fist',
        keys: [
          [0, 0.32, LOW, -0.4, -H, 0, 0],
          [0.35, 0.2, -0.2, -0.62, -H, 0, -0.4],
          [0.7, 0.28, -0.25, -0.34, -H, 0, -0.4],
          [1, 0.34, LOW, -0.3, -H, 0, 0],
        ],
      },
    ],
  },
  // Both arms fly out for balance as the boot goes in.
  kick: {
    dur: 0.7,
    contact: 0.45,
    tracks: [
      {
        side: 'L',
        shape: 'open',
        keys: [
          [0, -0.4, LOW, -0.35, 0, 0, 0],
          [0.45, -0.4, -0.16, -0.5, 0, 0.6, 0.5],
          [1, -0.45, LOW, -0.35, 0, 0, 0],
        ],
      },
      {
        side: 'R',
        shape: 'open',
        keys: [
          [0, 0.4, LOW, -0.35, 0, 0, 0],
          [0.45, 0.4, -0.18, -0.5, 0, -0.6, -0.5],
          [1, 0.45, LOW, -0.35, 0, 0, 0],
        ],
      },
    ],
  },
  // Left hand up to the shoulder mic, squeeze, back down.
  radio: {
    dur: 1.3,
    contact: 0.3,
    tracks: [
      {
        side: 'L',
        shape: 'can',
        keys: [
          [0, -0.35, LOW, -0.25, 0, 0, 0],
          [0.3, -0.27, -0.22, -0.34, -0.3, 0.5, 0.3],
          [0.75, -0.27, -0.22, -0.34, -0.3, 0.5, 0.3],
          [1, -0.35, LOW, -0.25, 0, 0, 0],
        ],
      },
    ],
  },
  // Two hands low and forward at his wrists; `cuffLook` runs it from the sim's own progress.
  cuff: {
    dur: 1,
    contact: 0.3,
    tracks: [
      {
        side: 'L',
        shape: 'fist',
        keys: [
          [0, -0.3, LOW, -0.4, -H, 0, 0],
          [0.3, -0.1, -0.27, -0.5, -H, 0, 0.6],
          [1, -0.08, -0.26, -0.52, -H, 0, 0.6],
        ],
      },
      {
        side: 'R',
        shape: 'fist',
        keys: [
          [0, 0.3, LOW, -0.4, -H, 0, 0],
          [0.3, 0.12, -0.26, -0.5, -H, 0, -0.6],
          [1, 0.1, -0.25, -0.52, -H, 0, -0.6],
        ],
      },
    ],
  },
  // Down to the ground ahead, close the hand, bring it up and away.
  pickUp: {
    dur: 0.8,
    contact: 0.45,
    tracks: [
      {
        side: 'R',
        shape: 'open',
        keys: [
          [0, 0.3, LOW, -0.4, -H, 0, 0],
          [0.45, 0.12, -0.3, -0.62, -H - 0.3, 0, 0],
          [0.5, 0.12, -0.3, -0.62, -H - 0.3, 0, 0],
        ],
      },
      {
        side: 'R',
        shape: 'fist',
        keys: [
          [0.5, 0.12, -0.3, -0.62, -H - 0.3, 0, 0],
          [0.75, 0.2, -0.3, -0.45, -H, 0, 0],
          [1, 0.38, LOW, -0.35, -H, 0, 0],
        ],
      },
    ],
  },
  // Off-hand points where you want him: index out, straight ahead.
  point: {
    dur: 0.9,
    contact: 0.3,
    tracks: [
      {
        side: 'L',
        shape: 'point',
        keys: [
          [0, -0.35, LOW, -0.4, -H, 0, 0],
          [0.3, -0.2, -0.16, -0.58, -H + 0.2, -0.35, 0],
          [0.7, -0.2, -0.14, -0.6, -H + 0.2, -0.35, 0],
          [1, -0.38, LOW, -0.4, -H, 0, 0],
        ],
      },
    ],
  },
  // "Stop": flat palm out, fingers up.
  stop: {
    dur: 0.9,
    contact: 0.3,
    tracks: [
      {
        side: 'L',
        shape: 'open',
        keys: [
          [0, -0.35, LOW, -0.4, 0, 0, 0],
          [0.3, -0.16, -0.1, -0.52, 0, 0.15, 0],
          [0.7, -0.16, -0.1, -0.55, 0, 0.15, 0],
          [1, -0.38, LOW, -0.4, 0, 0, 0],
        ],
      },
    ],
  },
  // "Well": one hand turned up, as he explains.
  palm: {
    dur: 1.3,
    contact: 0.28,
    tracks: [
      {
        side: 'L',
        shape: 'open',
        keys: [
          [0, -0.36, LOW, -0.4, -H, 0, 0],
          [0.28, -0.2, -0.24, -0.52, -H - 0.1, -0.2, 2.7],
          [0.7, -0.24, -0.25, -0.53, -H - 0.1, -0.3, 2.8],
          [1, -0.38, LOW, -0.4, -H, 0, 0.5],
        ],
      },
    ],
  },
  // "What do you want from me": both of them.
  shrug: {
    dur: 1.4,
    contact: 0.28,
    tracks: [
      {
        side: 'L',
        shape: 'open',
        keys: [
          [0, -0.36, LOW, -0.4, -H, 0, 0],
          [0.28, -0.26, -0.23, -0.5, -H - 0.1, -0.35, 2.7],
          [0.65, -0.28, -0.24, -0.5, -H - 0.1, -0.35, 2.8],
          [1, -0.38, LOW, -0.4, -H, 0, 0.5],
        ],
      },
      {
        side: 'R',
        shape: 'open',
        keys: [
          [0, 0.36, LOW, -0.4, -H, 0, 0],
          [0.28, 0.26, -0.23, -0.5, -H - 0.1, 0.35, -2.7],
          [0.65, 0.28, -0.24, -0.5, -H - 0.1, 0.35, -2.8],
          [1, 0.38, LOW, -0.4, -H, 0, -0.5],
        ],
      },
    ],
  },
  // Edge of the hand coming down on the words that matter.
  chop: {
    dur: 1.2,
    contact: 0.3,
    tracks: [
      {
        side: 'L',
        shape: 'open',
        keys: [
          [0, -0.34, LOW, -0.4, -H, 0, 0.8],
          [0.16, -0.17, -0.12, -0.5, -H + 0.35, -0.1, 1.4],
          [0.3, -0.17, -0.24, -0.54, -H, -0.1, 1.4],
          [0.45, -0.17, -0.13, -0.5, -H + 0.35, -0.1, 1.4],
          [0.6, -0.17, -0.24, -0.54, -H, -0.1, 1.4],
          [0.75, -0.19, -0.24, -0.52, -H, -0.1, 1.4],
          [1, -0.38, LOW, -0.4, -H, 0, 0.8],
        ],
      },
    ],
  },
  // "Come here": palm up, the hand waves back toward the chest twice.
  beckon: {
    dur: 1.1,
    contact: 0.25,
    tracks: [
      {
        side: 'L',
        shape: 'open',
        keys: [
          [0, -0.35, LOW, -0.4, -H, 0, 0],
          [0.25, -0.18, -0.25, -0.55, -H, 0, 0],
          [0.4, -0.18, -0.22, -0.45, -H + 0.9, 0, 0],
          [0.55, -0.18, -0.25, -0.55, -H, 0, 0],
          [0.7, -0.18, -0.22, -0.45, -H + 0.9, 0, 0],
          [1, -0.38, LOW, -0.4, -H, 0, 0],
        ],
      },
    ],
  },
  // Pat-down: both hands, flat, working down his sides in three pats.
  patdown: {
    dur: 2.2,
    contact: 0.2,
    tracks: (['L', 'R'] as const).map((side) => {
      const x = side === 'L' ? -0.17 : 0.17;
      return {
        side,
        shape: 'open' as const,
        keys: [
          // Palms flat on him (turned right round, so they face away from us), fingers up and a
          // little forward, working down the chest, ribs and waist.
          [0, x * 2, LOW, -0.5, -0.2, Math.PI, 0],
          [0.15, x * 1.1, -0.38, -0.76, -0.3, Math.PI, 0],
          [0.35, x, -0.44, -0.8, -0.3, Math.PI, 0],
          [0.55, x, -0.5, -0.8, -0.3, Math.PI, 0],
          [0.8, x * 1.1, -0.57, -0.78, -0.35, Math.PI, 0],
          [1, x * 2, LOW, -0.5, -0.2, Math.PI, 0],
        ] as Key[],
      };
    }),
  },
  // Hand out, close on the card, bring it back up to read.
  license: {
    dur: 1.4,
    contact: 0.35,
    tracks: [
      {
        side: 'L',
        shape: 'open',
        keys: [
          [0, -0.3, LOW, -0.4, -H, 0, 0],
          [0.35, -0.12, -0.18, -0.62, -H + 0.3, 0, 0],
          [0.45, -0.12, -0.18, -0.62, -H + 0.3, 0, 0],
        ],
      },
      {
        side: 'L',
        shape: 'can',
        keys: [
          [0.45, -0.12, -0.18, -0.62, -0.3, 0, 0],
          [0.75, -0.1, -0.2, -0.4, -0.5, 0, 0],
          [1, -0.12, -0.22, -0.4, -0.5, 0, 0],
        ],
      },
    ],
  },
  // Notebook flat in the left hand, the right hand's pen scribbling.
  notebook: {
    dur: 2.4,
    contact: 0.2,
    tracks: [
      {
        side: 'L',
        shape: 'open',
        keys: [
          [0, -0.2, LOW, -0.4, -H, 0, 0],
          [0.2, -0.06, -0.11, -0.5, -H - 0.3, 0, 0.2],
          [0.85, -0.06, -0.11, -0.5, -H - 0.3, 0, 0.2],
          [1, -0.2, LOW, -0.4, -H, 0, 0],
        ],
      },
      {
        side: 'R',
        shape: 'point',
        keys: [
          [0, 0.25, LOW, -0.4, -H, 0, 0],
          [0.2, 0.05, -0.09, -0.5, -H - 0.4, 0, 0.4],
          [0.35, 0.02, -0.1, -0.52, -H - 0.4, 0, 0.4],
          [0.5, 0.07, -0.09, -0.49, -H - 0.4, 0, 0.4],
          [0.65, 0.01, -0.1, -0.51, -H - 0.4, 0, 0.4],
          [0.85, 0.06, -0.09, -0.5, -H - 0.4, 0, 0.4],
          [1, 0.25, LOW, -0.4, -H, 0, 0],
        ],
      },
    ],
  },
  // Tear the ticket off the book and hold it out.
  // The ticket book held out over the door, and a finger on the line to sign.
  ticket: {
    dur: 3.4,
    contact: 0.2,
    tracks: [
      {
        side: 'L',
        shape: 'fist',
        holds: 'ticketBook',
        keys: [
          [0, -0.2, LOW, -0.4, -H, 0, 0],
          [0.14, -0.13, -0.26, -0.34, -H, 0, 0.1],
          [0.24, -0.1, -0.2, -0.4, -H, 0, -0.05],
          [0.86, -0.1, -0.205, -0.41, -H, 0, -0.05],
          [1, -0.2, LOW, -0.4, -H, 0, 0],
        ],
      },
      {
        side: 'R',
        shape: 'point',
        keys: [
          [0.16, 0.3, LOW, -0.4, -H, 0, 0],
          [0.3, 0.06, -0.12, -0.38, -H, 0, 0.6],
          [0.36, 0.045, -0.14, -0.4, -H, 0, 0.6],
          [0.42, 0.06, -0.12, -0.38, -H, 0, 0.6],
          [0.48, 0.045, -0.14, -0.4, -H, 0, 0.6],
          [0.66, 0.3, LOW, -0.4, -H, 0, 0],
        ],
      },
    ],
  },
  // Both hands under the trunk lid, up it goes.
  trunk: {
    dur: 1.0,
    contact: 0.35,
    tracks: (['L', 'R'] as const).map((side) => {
      const x = side === 'L' ? -0.22 : 0.22;
      return {
        side,
        shape: 'open' as const,
        keys: [
          [0, x, LOW, -0.45, -H, 0, 0],
          [0.35, x, -0.3, -0.6, -H - 0.4, 0, 0],
          [0.7, x, 0.05, -0.62, -H - 0.9, 0, 0],
          [1, x, LOW, -0.45, -H, 0, 0],
        ] as Key[],
      };
    }),
  },
  // Winding the dressing round: hands circle each other low in front (`bandageLook` runs it).
  bandage: {
    dur: 1,
    contact: 0.1,
    tracks: [
      {
        side: 'L',
        shape: 'fist',
        keys: [
          [0, -0.1, -0.13, -0.5, -H, 0, 0.4],
          [1, -0.1, -0.13, -0.5, -H, 0, 0.4],
        ],
      },
      {
        side: 'R',
        shape: 'open',
        keys: [
          [0, 0.1, -0.11, -0.5, -H, 0, -0.4],
          [1, 0.1, -0.11, -0.5, -H, 0, -0.4],
        ],
      },
    ],
  },
  // Hand down to a partner, grab, haul up.
  revive: {
    dur: 1.2,
    contact: 0.4,
    tracks: [
      {
        side: 'R',
        shape: 'open',
        keys: [
          [0, 0.25, LOW, -0.4, -H, 0, 0],
          [0.4, 0.1, -0.2, -0.6, -H - 0.5, 0, 0],
        ],
      },
      {
        side: 'R',
        shape: 'fist',
        keys: [
          [0.4, 0.1, -0.2, -0.6, -H - 0.5, 0, 0],
          [0.75, 0.15, -0.08, -0.45, -H, 0, 0],
          [1, 0.3, LOW, -0.35, -H, 0, 0],
        ],
      },
    ],
  },
  // Spike strip: both hands low, set it down and give it a shove out.
  spikeLay: {
    dur: 1.0,
    contact: 0.5,
    tracks: (['L', 'R'] as const).map((side) => {
      const x = side === 'L' ? -0.2 : 0.2;
      return {
        side,
        shape: 'fist' as const,
        keys: [
          [0, x, -0.25, -0.45, -H, 0, 0],
          [0.5, x, -0.22, -0.62, -H - 0.6, 0, 0],
          [0.7, x * 0.8, -0.2, -0.72, -H - 0.6, 0, 0],
          [1, x, LOW, -0.45, -H, 0, 0],
        ] as Key[],
      };
    }),
  },
  // Climbing: both palms slap down on the ledge and push.
  mantle: {
    dur: 0.5,
    contact: 0.3,
    tracks: (['L', 'R'] as const).map((side) => {
      const x = side === 'L' ? -0.22 : 0.22;
      return {
        side,
        shape: 'open' as const,
        keys: [
          [0, x, -0.05, -0.5, -H, 0, 0],
          [0.3, x, -0.1, -0.58, -H - 1.2, 0, 0],
          [0.8, x, -0.22, -0.45, -H - 1.2, 0, 0],
          [1, x, LOW, -0.35, -H, 0, 0],
        ] as Key[],
      };
    }),
  },
};

const ease = (x: number) => x * x * (3 - 2 * x);

/** How long a gesture lasts, and the moment it touches the thing (0..1). */
export const gestureDur = (g: GestureId) => G[g].dur;
export const gestureContact = (g: GestureId) => G[g].contact;
/** Gestures that need the right hand (a drawn tool makes them use the left, mirrored). */
export const RIGHT_HANDED: ReadonlySet<GestureId> = new Set(['doorPush', 'doorPull', 'pickUp', 'revive']);

function sample(keys: readonly Key[], k: number): Key | null {
  if (k < keys[0]![0] || k > keys[keys.length - 1]![0]) return null;
  for (let i = 1; i < keys.length; i++) {
    const b = keys[i]!;
    if (k > b[0]) continue;
    const a = keys[i - 1]!;
    const t = ease(b[0] === a[0] ? 1 : (k - a[0]) / (b[0] - a[0]));
    return a.map((v, j) => v + (b[j]! - v) * t) as unknown as Key;
  }
  return keys[keys.length - 1]!;
}

/**
 * The hands for gesture `g`, `u` seconds after it started (or at fraction `k` with `u` < 0).
 * `mirror` swaps a right-hand gesture to the left (when the right hand holds a tool).
 */
export function gestureLook(g: GestureId, u: number, mirror = false, k?: number): HandPose[] {
  const spec = G[g];
  const f = k ?? u / spec.dur;
  if (f < 0 || f > 1) return [];
  const out: HandPose[] = [];
  for (const tr of spec.tracks) {
    const s = sample(tr.keys, f);
    if (!s) continue;
    const flip = mirror && tr.side === 'R';
    out.push({
      side: flip ? 'L' : tr.side,
      shape: tr.shape,
      x: flip ? -s[1] : s[1],
      y: s[2],
      z: s[3],
      rx: s[4],
      ry: flip ? -s[5] : s[5],
      rz: flip ? -s[6] : s[6],
      ...(tr.holds ? { holds: tr.holds } : {}),
    });
  }
  return out;
}

/** The cuffing hands, driven by the sim's own progress (0..1), with a little working jiggle. */
export function cuffLook(progress: number, t: number): HandPose[] {
  if (progress <= 0) return [];
  const hands = gestureLook('cuff', 0, false, Math.min(1, 0.3 + progress * 0.7));
  const j = Math.sin(t * 18) * 0.012;
  return hands.map((h) => ({ ...h, y: h.y + (h.side === 'L' ? j : -j), rz: h.rz + j * 6 }));
}

/** Winding a dressing, from the sim's own bandage progress (0..1). */
export function bandageLook(progress: number, t: number): HandPose[] {
  if (progress <= 0) return [];
  const a = t * 7;
  return gestureLook('bandage', 0, false, 0.5).map((h, i) => ({
    ...h,
    x: h.x + Math.cos(a + i * Math.PI) * 0.05,
    y: h.y + Math.sin(a + i * Math.PI) * 0.04,
  }));
}

/** The gesture one of our own events shows, if any (orders and doors are handled where they happen). */
export function eventGesture(e: {
  type: string;
  how?: string;
  id?: string;
  do?: BeatName;
}): GestureId | null {
  switch (e.type) {
    case 'ask':
      return e.id === 'license' ? 'license' : null;
    case 'search':
      return 'patdown';
    case 'licenseRun':
      return e.how === 'radio' ? 'radio' : 'notebook';
    case 'trunkOpened':
      return 'trunk';
    case 'stripLaid':
      return 'spikeLay';
    case 'stripTaken':
      return 'pickUp';
    case 'carEnter':
    case 'carExit':
      return 'doorPull';
    case 'mantle':
      return 'mantle';
    case 'beat':
      return BEAT_HANDS[e.do!] ?? null;
    default:
      return null;
  }
}

/** What a beat of a scene's line (sim beats.ts) looks like from behind the bodycam. Nods don't show. */
const BEAT_HANDS: Partial<Record<BeatName, GestureId>> = {
  point: 'point',
  outThere: 'point',
  thumb: 'point',
  palm: 'palm',
  give: 'palm',
  wave: 'stop',
  stop: 'stop',
  shrug: 'shrug',
  fling: 'shrug',
  chop: 'chop',
  chops: 'chop',
  beckon: 'beckon',
  write: 'notebook',
  radio: 'radio',
  paper: 'ticket',
};

/** Which gesture an officer command shows (left hand; the gun stays up). */
export function commandGesture(id: string): GestureId | null {
  if (id === 'license') return 'license';
  if (id === 'ticket') return 'ticket';
  if (['stop', 'hands', 'getBack', 'leave', 'drop', 'engine'].includes(id)) return 'stop';
  if (['comeHere', 'walkback'].includes(id)) return 'beckon';
  if (['out', 'turn', 'knees', 'ground', 'behind', 'wheel'].includes(id)) return 'point';
  return null;
}
