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
  'doorPush' | 'doorPull' | 'kick' | 'radio' | 'cuff' | 'pickUp' | 'point' | 'stop' | 'beckon';

/** [time 0..1, x, y, z, rx, ry, rz] */
type Key = readonly [number, number, number, number, number, number, number];
type Track = { side: 'L' | 'R'; shape: Shape; keys: readonly Key[] };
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
};

const ease = (x: number) => x * x * (3 - 2 * x);

/** How long a gesture lasts, and the moment it touches the thing (0..1). */
export const gestureDur = (g: GestureId) => G[g].dur;
export const gestureContact = (g: GestureId) => G[g].contact;
/** Gestures that need the right hand (a drawn tool makes them use the left, mirrored). */
export const RIGHT_HANDED: ReadonlySet<GestureId> = new Set(['doorPush', 'doorPull', 'pickUp']);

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

/** Which gesture an officer command shows (left hand; the gun stays up). */
export function commandGesture(id: string): GestureId | null {
  if (['stop', 'hands', 'getBack', 'leave', 'drop', 'engine'].includes(id)) return 'stop';
  if (['comeHere', 'walkback'].includes(id)) return 'beckon';
  if (['out', 'turn', 'knees', 'ground', 'behind', 'wheel'].includes(id)) return 'point';
  return null;
}
