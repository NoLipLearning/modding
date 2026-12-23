import type { BeatName, HandName } from '@ci/shared';
import { follow, roll, slopes, spring, type Curve } from './handMath';
import { POSES } from './handPoses';
import { POSE_N } from './handRig';
import { G, type Gesture } from './gestureKeys';

/**
 * Plan 13 step 5, redone Dec 23: the officer's arms doing things, seen from the chest camera. A
 * gesture is a few keys per hand; handMath.ts turns them into a move with weight, and handRig.ts
 * draws it with fingers that bend and an arm behind the wrist. `gestureLook` is a pure function of
 * the time since the gesture started, so play and the incident video agree.
 *
 * A gesture never moves the camera. With a tool drawn, it uses the free left hand and the gun stays
 * up; drawing mid-gesture cancels the right-hand one at once (the caller drops it).
 */

export type HandPose = {
  side: 'L' | 'R';
  x: number;
  y: number;
  z: number;
  /** Which way the hand is turned, as a quaternion. */
  q: readonly [number, number, number, number];
  /** The finger joints (handRig.ts, POSE_N numbers). */
  fingers: number[];
  /** What is in this hand (handProps.ts). */
  holds?: string;
};

export type GestureId = keyof typeof G;
export const GESTURE_IDS = Object.keys(G) as GestureId[];

/** Where each number of a curve's row sits: the wrist's place, its turn (a quaternion), the fingers. */
const DIR = 3;
const FING = 7;
const WIDE = FING + POSE_N;
type Line = { side: 'L' | 'R'; holds?: string; from: number; until: number; curve: Curve; m: number[][] };
/** The turn that points a hand's fingers along `d`'s first three numbers and its palm along the next three. */
function turned(d: readonly number[]): readonly [number, number, number, number] {
  // Fingers along y, palm along z.
  const l = Math.hypot(d[0]!, d[1]!, d[2]!) || 1;
  const [yx, yy, yz] = [d[0]! / l, d[1]! / l, d[2]! / l];
  const t = d[3]! * yx + d[4]! * yy + d[5]! * yz;
  let [zx, zy, zz] = [d[3]! - yx * t, d[4]! - yy * t, d[5]! - yz * t];
  const n = Math.hypot(zx, zy, zz) || 1;
  [zx, zy, zz] = [zx / n, zy / n, zz / n];
  const [xx, xy, xz] = [yy * zz - yz * zy, yz * zx - yx * zz, yx * zy - yy * zx];
  const q: [number, number, number, number] = [
    Math.sqrt(Math.max(0, 1 + xx - yy - zz)) / 2,
    Math.sqrt(Math.max(0, 1 - xx + yy - zz)) / 2,
    Math.sqrt(Math.max(0, 1 - xx - yy + zz)) / 2,
    Math.sqrt(Math.max(0, 1 + xx + yy + zz)) / 2,
  ];
  // The largest part is the safe one to take the signs from.
  const i = q.indexOf(Math.max(...q));
  if (i === 3) {
    q[0] = (yz - zy) / (4 * q[3]);
    q[1] = (zx - xz) / (4 * q[3]);
    q[2] = (xy - yx) / (4 * q[3]);
  } else if (i === 0) {
    q[1] = (yx + xy) / (4 * q[0]);
    q[2] = (zx + xz) / (4 * q[0]);
    q[3] = (yz - zy) / (4 * q[0]);
  } else if (i === 1) {
    q[0] = (yx + xy) / (4 * q[1]);
    q[2] = (zy + yz) / (4 * q[1]);
    q[3] = (zx - xz) / (4 * q[1]);
  } else {
    q[0] = (zx + xz) / (4 * q[2]);
    q[1] = (zy + yz) / (4 * q[2]);
    q[3] = (xy - yx) / (4 * q[2]);
  }
  return q;
}

const LINES = Object.fromEntries(
  GESTURE_IDS.map((id) => [
    id,
    (G[id] as Gesture).tracks.map((tr): Line => {
      // Each turn is written the short way round from the one before it.
      let was: readonly number[] = [0, 0, 0, 0];
      const curve = tr.keys.map(([t, at, f, p, pose]) => {
        const q = turned([...f, ...p]);
        const s = q.reduce((sum, v, i) => sum + v * was[i]!, 0) < 0 ? -1 : 1;
        was = q.map((v) => v * s);
        return [t, ...at, ...was, ...POSES[pose]];
      });
      return {
        side: tr.side,
        ...(tr.holds ? { holds: tr.holds } : {}),
        from: tr.from ?? -1,
        until: tr.until ?? 99,
        curve,
        m: slopes(curve),
      };
    }),
  ]),
) as Record<GestureId, Line[]>;
/** The settle after the last key, below the view. */
const TAIL = 0.1;
const DUR = Object.fromEntries(
  GESTURE_IDS.map((id) => [id, Math.max(...LINES[id].map((l) => l.curve.at(-1)![0]!)) + TAIL]),
) as Record<GestureId, number>;

/** How long a gesture lasts, and the second it touches the thing or lands its point. */
export const gestureDur = (g: GestureId): number => DUR[g];
export const gestureContact = (g: GestureId): number => G[g].contact;
/** Gestures that need the right hand (a drawn tool makes them use the left, mirrored). */
export const RIGHT_HANDED: ReadonlySet<GestureId> = new Set([
  'doorPush',
  'doorPull',
  'rattle',
  'knock',
  'pickUp',
  'revive',
]);

/** Arm, wrist and fingers each have their own weight; quick things (a knock, a slap) are tighter. */
const ARM = spring(4.6, 0.72);
const WRIST = spring(4.2, 0.66);
const FINGERS = spring(5.2, 0.8);
const ARM_SNAP = spring(8, 0.78);
const WRIST_SNAP = spring(7.5, 0.72);
/** Seconds each finger is behind the arm: index, middle, ring, little, thumb. */
const LATE = [0.03, 0.04, 0.052, 0.066, 0.026];

/** The keys were set for a longer arm than the bodycam likes: everything a little nearer the lens. */
const NEAR = 0.9;

export type GestureOpts = {
  /** A tool is in the right hand: right-hand gestures use the left, two-hand ones show only the left. */
  armed?: boolean;
  /** When it started: no two are quite the same, but a call and its video agree. */
  seed?: number;
  /** At this fraction of the gesture instead of at `u` (proof pictures). */
  k?: number;
};

/** The hands for gesture `g`, `u` seconds after it started. */
export function gestureLook(
  g: GestureId,
  u: number,
  { armed = false, seed = 0, k }: GestureOpts = {},
): HandPose[] {
  const speed = seed ? 0.95 + roll(seed, 1) * 0.1 : 1;
  const t = k === undefined ? u * speed : k * DUR[g];
  if (t < 0 || t > DUR[g]) return [];
  const snap = (G[g] as Gesture).snap;
  const out: HandPose[] = [];
  const row = new Array<number>(WIDE);
  const mirror = armed && RIGHT_HANDED.has(g);
  for (const line of LINES[g]) {
    if (armed && !mirror && line.side === 'R') continue;
    const { curve: c, m } = line;
    row.fill(0);
    follow(c, m, t, snap ? ARM_SNAP : ARM, 0, 0, DIR, row);
    follow(c, m, t, snap ? WRIST_SNAP : WRIST, snap ? 0.012 : 0.028, DIR, FING, row);
    for (let f = 0; f < 4; f++) {
      follow(c, m, t, FINGERS, LATE[f]!, FING + f * 3, FING + f * 3 + 3, row);
      follow(c, m, t, FINGERS, LATE[f]!, FING + 12 + f, FING + 13 + f, row);
    }
    follow(c, m, t, FINGERS, LATE[4]!, FING + 16, WIDE, row);
    const side = mirror ? 'L' : line.side;
    const flip = side === 'L' ? -1 : 1;
    // Breathing, and nobody puts a hand in quite the same place twice.
    const drift = seed + t;
    const off = seed ? [roll(seed, 2) - 0.5, roll(seed, 3) - 0.5] : [0, 0];
    const q = row.slice(DIR, FING);
    q[0]! += Math.sin(drift * 1.7 + 1) * 0.008;
    q[1]! += Math.sin(drift * 2.1) * 0.008;
    const l = Math.hypot(...q) * flip;
    out.push({
      side,
      x: (row[0]! + off[0]! * 0.022 + Math.sin(drift * 1.9 + 2) * 0.0016) * flip,
      y: row[1]! * NEAR + off[1]! * 0.018 + Math.sin(drift * 1.5) * 0.0026,
      z: row[2]! * NEAR,
      // A left hand is a right one in a mirror.
      q: [(q[0]! / l) * flip, q[1]! / l, q[2]! / l, (q[3]! / l) * flip],
      fingers: row.slice(FING),
      ...(line.holds && t >= line.from && t <= line.until ? { holds: line.holds } : {}),
    });
  }
  return out;
}

/** The cuffing hands, driven by the sim's own progress (0..1), with a little working jiggle. */
export function cuffLook(progress: number, t: number): HandPose[] {
  if (progress <= 0) return [];
  const j = Math.sin(t * 11) * 0.006 + Math.sin(t * 17.3) * 0.003;
  // The ratchet: the wrist rocks as each cuff goes on.
  return gestureLook('cuff', 0, { k: Math.min(0.9, 0.24 + progress * 0.66) }).map((h) => ({
    ...h,
    y: h.y + (h.side === 'L' ? j * 0.5 : -j),
    z: h.z + (h.side === 'L' ? 0 : j),
  }));
}

/** Winding a dressing, from the sim's own bandage progress (0..1): one hand holds, the other goes round it. */
export function bandageLook(progress: number, t: number): HandPose[] {
  if (progress <= 0) return [];
  const a = t * 6;
  return gestureLook('bandage', 0, { k: 0.5 }).map((h) =>
    h.side === 'L'
      ? { ...h, y: h.y + Math.sin(a) * 0.004 }
      : {
          ...h,
          x: h.x - 0.05 + Math.cos(a) * 0.06,
          y: h.y - 0.02 + Math.sin(a) * 0.05,
          z: h.z + Math.sin(a + 1) * 0.03,
        },
  );
}

/** Seconds a hand takes to go over from one move into the next. */
export const HAND_OVER_S = 0.2;
/**
 * `next`, `k` of the way (0..1) over from the hands `from` that were on screen when it began: a move cut
 * short runs into the next one, or drops away, instead of vanishing.
 */
export function blendHands(from: readonly HandPose[], next: readonly HandPose[], k: number): HandPose[] {
  if (k >= 1 || !from.length) return [...next];
  const e = k * k * (3 - 2 * k);
  const mix = (a: number, b: number) => a + (b - a) * e;
  const out = next.map((n) => {
    const p = from.find((h) => h.side === n.side);
    if (!p) return n;
    const s = p.q.reduce((sum, v, i) => sum + v * n.q[i]!, 0) < 0 ? -1 : 1;
    const q = n.q.map((v, i) => mix(p.q[i]! * s, v));
    const l = Math.hypot(...q) || 1;
    return {
      ...n,
      x: mix(p.x, n.x),
      y: mix(p.y, n.y),
      z: mix(p.z, n.z),
      q: q.map((v) => v / l) as unknown as HandPose['q'],
      fingers: n.fingers.map((v, i) => mix(p.fingers[i]!, v)),
    };
  });
  for (const p of from) if (!next.some((n) => n.side === p.side)) out.push({ ...p, y: p.y - 0.6 * k * k });
  return out;
}

/** The same thing said with a different hand now and then. */
const VARIANTS: Partial<Record<GestureId, readonly GestureId[]>> = {
  point: ['point', 'pointHip', 'point'],
  stop: ['stop', 'stopBoth'],
  beckon: ['beckon', 'crook', 'beckon'],
  shoo: ['shoo', 'pointAway', 'shoo'],
  palm: ['palm', 'shrug', 'palm', 'palm'],
  wag: ['wag', 'watching'],
  chop: ['chop', 'chops', 'chop'],
  dustOff: ['dustOff', 'thumbsUp'],
};
export function varied(id: GestureId, t: number): GestureId {
  const v = VARIANTS[id];
  return v ? v[Math.floor(roll(t, 7) * v.length)]! : id;
}

/** Nothing to do for a while: which small habit, if one is due (`quiet` seconds since the hands last moved). */
export const IDLES: readonly GestureId[] = ['watch', 'gloves', 'knuckles'];
export function idleGesture(quiet: number, last: number): GestureId | null {
  return quiet > 28 + roll(last, 11) * 25 ? IDLES[Math.floor(roll(last, 12) * IDLES.length)]! : null;
}

/** The gesture one of our own events shows, if any (orders and doors are handled where they happen). */
export function eventGesture(e: {
  type: string;
  how?: string;
  id?: string;
  do?: BeatName;
  result?: unknown;
  hands?: HandName;
}): GestureId | null {
  switch (e.type) {
    case 'k9':
      return e.result === 'pet' ? 'pet' : null;
    case 'ask':
      return commandGesture(e.id ?? '');
    case 'search':
      return 'patdown';
    case 'licenseRun':
      return e.how === 'radio' ? 'radio' : 'license';
    case 'trunkOpened':
      return 'trunk';
    case 'stripLaid':
      return 'spikeLay';
    case 'stripTaken':
      return 'pickUp';
    case 'carEnter':
    case 'carExit':
      return 'doorPull';
    case 'doorLocked':
      return 'rattle';
    case 'mantle':
      return 'mantle';
    case 'secured':
      return 'dustOff';
    // The medics are here: a wave to bring them over.
    case 'emsArrived':
      return 'hello';
    case 'roomCleared':
      return 'okay';
    case 'beat':
      return e.hands ?? BEAT_HANDS[e.do!] ?? GESTURE_IDS.find((g) => g === e.do) ?? null;
    default:
      return null;
  }
}

/** What a beat of a scene's line (sim beats.ts) looks like from behind the bodycam. Nods don't show. */
const BEAT_HANDS: Partial<Record<BeatName, GestureId>> = {
  point: 'point',
  outThere: 'pointAway',
  thumb: 'thumbBack',
  palm: 'palm',
  give: 'handOut',
  wave: 'shoo',
  stop: 'stop',
  shrug: 'shrug',
  fling: 'fling',
  chop: 'chop',
  chops: 'chops',
  self: 'self',
  slap: 'slap',
  beckon: 'beckon',
  write: 'notebook',
  radio: 'radio',
  paper: 'ticket',
};

const ORDER_HANDS: Record<string, GestureId> = {
  license: 'handOut',
  ticket: 'ticket',
  stop: 'stop',
  hands: 'handsUp',
  getBack: 'stop',
  leave: 'shoo',
  drop: 'dropIt',
  engine: 'keyTwist',
  wheel: 'wheel',
  comeHere: 'beckon',
  walkback: 'beckon',
  out: 'pointAway',
  turn: 'turnRound',
  knees: 'pointDown',
  ground: 'pointDown',
  behind: 'crossWrists',
  calm: 'easyNow',
  explain: 'count',
  warn: 'wag',
  arrest: 'crossWrists',
  sobriety: 'followFinger',
  whose: 'point',
  weapons: 'self',
};
/** Which gesture an officer command shows (left hand while the gun is up). */
export const commandGesture = (id: string): GestureId | null =>
  Object.hasOwn(ORDER_HANDS, id) ? ORDER_HANDS[id]! : null;

/** Where the petting keys (gestureKeys.ts `pet`) expect the spot between the K9's ears, from the lens. */
const PET_AT = [0.1, -0.12, -0.6] as const;
/** As far from the lens as the petting wrist goes: an arm is only so long. */
const PET_FAR = 0.64;

/** The petting hand moved to where his head really is (`crown`, seen from the lens): he looks about, and so do you. */
export function petAt(hands: HandPose[], u: number, crown: { x: number; y: number; z: number }): HandPose[] {
  const ease = (x: number) => Math.max(0, Math.min(1, x)) ** 2 * (3 - 2 * Math.max(0, Math.min(1, x)));
  const k = ease(u / 0.6) * ease((DUR.pet - u) / 0.5);
  return hands.map((h) => {
    const x = h.x + (crown.x - PET_AT[0]) * k,
      y = h.y + (crown.y - PET_AT[1]) * k,
      z = h.z + (crown.z - PET_AT[2]) * k;
    const far = Math.hypot(x, y, z);
    const s = far > PET_FAR ? 1 + (PET_FAR / far - 1) * k : 1;
    return { ...h, x: x * s, y: y * s, z: z * s };
  });
}
