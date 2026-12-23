import { HANDS, type BeatName, type HandName, type LineBeat } from '@ci/shared';
import { POSE_KEYS, type PoseKey } from './skeleton';
import type { World } from './types';

/**
 * Beats: the small things people do with their hands, head and shoulders on the words they say, and
 * while they listen (docs/staging.md). A beat lies on top of whatever the body is doing (sitting,
 * standing, held in cuffs), so any call can use them. Its stroke lands on the word it belongs to: the
 * hand sets off a moment early, the way people's do. Pure, like the moves in acting.ts.
 *
 * Which ones were watched in real footage (the $80 ticket stop, seconds of the long video), so the
 * next person can check them against it. The rest are ordinary talking gestures in the same style.
 *   palm 169 (the driver, disbelief) and 112 (the officer, at the light)   stop 118 and 186
 *   chinUp 80, 158 and 173 (the flat stare)   leanIn 80 and 229   drawBack 150 (hears the price)
 *   lookDown 124   lookAway 130 (hands on the wheel, straight ahead)   chop 136 (talks with a hand)
 *   point 176 (where to sign) and 206 (at the glass)   paper 158   radio 225
 */
type Lean = readonly [t: number, headX: number, headY: number, spineX?: number, spineY?: number];
/** Right arm, as [forward (negative is up), side (negative is out), elbow (negative bends)]. */
type Reach = readonly [t: number, sh: number, out: number, el: number];
type Beat = {
  secs: number;
  /** When the stroke lands (seconds in). */
  hit: number;
  /** Added to the head and chest. */
  lean?: readonly Lean[];
  /** Where the arm goes; it leaves what it was doing and goes back to it. */
  arm?: readonly Reach[];
  /** Both arms do it. */
  both?: true;
};

const DEFS: Record<BeatName, Beat> = {
  nod: { secs: 0.75, hit: 0.2, lean: [[0.2, 0.34, 0, 0.03], [0.4, -0.05, 0], [0.55, 0.12, 0]] }, // prettier-ignore
  nods: { secs: 1.3, hit: 0.18, lean: [[0.18, 0.28, 0, 0.03], [0.38, -0.06, 0], [0.56, 0.26, 0, 0.03], [0.76, -0.04, 0], [0.94, 0.16, 0]] }, // prettier-ignore
  shake: { secs: 1.15, hit: 0.16, lean: [[0.16, 0.05, 0.44], [0.4, 0.05, -0.44], [0.64, 0.05, 0.34], [0.86, 0.03, -0.2]] }, // prettier-ignore
  chinUp: {
    secs: 1.1,
    hit: 0.22,
    lean: [
      [0.22, -0.3, 0, -0.08],
      [0.8, -0.26, 0, -0.08],
    ],
  },
  lookDown: {
    secs: 1.5,
    hit: 0.25,
    lean: [
      [0.25, 0.42, 0.1, 0.06],
      [1.15, 0.4, 0.1, 0.06],
    ],
  },
  lookAway: {
    secs: 1.6,
    hit: 0.3,
    lean: [
      [0.3, 0.02, -0.75, 0, -0.14],
      [1.2, 0.02, -0.7, 0, -0.14],
    ],
  },
  headBack: {
    secs: 1.2,
    hit: 0.3,
    lean: [
      [0.3, -0.42, -0.3, -0.12],
      [0.75, -0.38, -0.3, -0.12],
    ],
  },
  leanIn: {
    secs: 1.5,
    hit: 0.3,
    lean: [
      [0.3, -0.16, 0, 0.26],
      [1.1, -0.14, 0, 0.24],
    ],
  },
  drawBack: {
    secs: 1.3,
    hit: 0.2,
    lean: [
      [0.2, 0.08, 0.12, -0.2],
      [0.85, 0.05, 0.12, -0.18],
    ],
  },
  sag: {
    secs: 1.6,
    hit: 0.5,
    lean: [
      [0.3, -0.12, 0, -0.07],
      [0.75, 0.3, 0, 0.16],
      [1.25, 0.26, 0, 0.14],
    ],
  },
  shrug: {
    secs: 1.25,
    hit: 0.28,
    both: true,
    lean: [[0.28, 0.1, 0.22, -0.05], [0.8, 0.06, 0.2, -0.04]], // prettier-ignore
    arm: [[0.28, -0.5, -0.55, -1.7], [0.8, -0.45, -0.6, -1.6]], // prettier-ignore
  },
  palm: {
    secs: 1.2,
    hit: 0.3,
    lean: [[0.3, 0.1, 0.08, 0.05], [0.8, 0.02, 0.05, 0.03]], // prettier-ignore
    arm: [[0.3, -0.85, -0.25, -0.95], [0.8, -0.8, -0.35, -0.9]], // prettier-ignore
  },
  fling: {
    secs: 1.15,
    hit: 0.26,
    both: true,
    lean: [[0.26, -0.18, 0, -0.1], [0.65, 0.12, 0, 0.06]], // prettier-ignore
    arm: [[0.26, -1.35, -0.65, -1.1], [0.65, -0.75, -0.5, -0.9]], // prettier-ignore
  },
  chop: {
    secs: 0.85,
    hit: 0.34,
    lean: [[0.16, -0.08, 0], [0.34, 0.2, 0, 0.07]], // prettier-ignore
    arm: [[0.16, -1.15, -0.1, -1.35], [0.34, -0.72, -0.1, -0.95], [0.55, -0.75, -0.1, -1.0]], // prettier-ignore
  },
  chops: {
    secs: 1.5,
    hit: 0.3,
    lean: [[0.14, -0.06, 0], [0.3, 0.16, 0, 0.06], [0.5, -0.05, 0], [0.68, 0.16, 0, 0.06], [0.88, -0.04, 0], [1.06, 0.18, 0, 0.06]], // prettier-ignore
    arm: [[0.14, -1.1, -0.1, -1.35], [0.3, -0.72, -0.1, -0.95], [0.5, -1.05, -0.12, -1.3], [0.68, -0.72, -0.12, -0.95], [0.88, -1.05, -0.14, -1.3], [1.06, -0.7, -0.14, -0.95]], // prettier-ignore
  },
  point: {
    secs: 1.05,
    hit: 0.28,
    lean: [[0.28, 0.12, 0, 0.12], [0.7, 0.08, 0, 0.1]], // prettier-ignore
    arm: [[0.18, -1.1, -0.05, -1.3], [0.28, -1.32, 0, -0.35], [0.7, -1.28, 0, -0.45]], // prettier-ignore
  },
  self: {
    secs: 1.2,
    hit: 0.3,
    lean: [[0.3, 0.14, 0, 0.03], [0.85, 0.08, 0, 0.02]], // prettier-ignore
    arm: [[0.3, -0.62, 0.55, -1.75], [0.85, -0.6, 0.55, -1.7]], // prettier-ignore
  },
  thumb: {
    secs: 1.25,
    hit: 0.32,
    lean: [[0.32, -0.04, -0.5], [0.85, -0.02, -0.42]], // prettier-ignore
    arm: [[0.32, -1.1, -0.55, -2.2], [0.55, -0.95, -0.7, -2.0], [0.85, -1.1, -0.6, -2.2]], // prettier-ignore
  },
  outThere: {
    secs: 1.4,
    hit: 0.34,
    lean: [[0.34, 0, -0.55, 0, -0.12], [0.95, 0, -0.45, 0, -0.1]], // prettier-ignore
    arm: [[0.34, -1.3, -0.55, -0.4], [0.95, -1.2, -0.7, -0.45]], // prettier-ignore
  },
  wave: {
    secs: 1.05,
    hit: 0.4,
    lean: [[0.2, 0.06, 0.15], [0.45, 0, -0.3]], // prettier-ignore
    arm: [[0.2, -1.0, 0.15, -1.5], [0.45, -1.0, -0.7, -0.7], [0.65, -0.9, -0.7, -0.8]], // prettier-ignore
  },
  stop: {
    secs: 1.2,
    hit: 0.25,
    lean: [[0.25, 0, 0, -0.08], [0.85, 0, 0, -0.06]], // prettier-ignore
    arm: [[0.25, -1.25, 0.05, -1.35], [0.85, -1.2, 0.05, -1.4]], // prettier-ignore
  },
  slap: {
    secs: 0.95,
    hit: 0.36,
    lean: [[0.18, -0.14, 0, -0.04], [0.36, 0.2, 0, 0.1]], // prettier-ignore
    arm: [[0.18, -1.2, -0.1, -1.4], [0.36, -0.62, -0.05, -0.72], [0.6, -0.62, -0.05, -0.72]], // prettier-ignore
  },
  brow: {
    secs: 1.7,
    hit: 0.4,
    lean: [[0.4, 0.34, 0.05, 0.08], [1.2, 0.36, -0.05, 0.08]], // prettier-ignore
    arm: [[0.4, -1.45, 0.4, -2.05], [0.8, -1.5, 0.3, -2.0], [1.2, -1.45, 0.42, -2.05]], // prettier-ignore
  },
  give: {
    secs: 1.5,
    hit: 0.4,
    lean: [[0.4, 0.06, 0, 0.14], [1.05, 0.04, 0, 0.12]], // prettier-ignore
    arm: [[0.4, -1.15, -0.1, -0.5], [1.05, -1.1, -0.1, -0.55]], // prettier-ignore
  },
  // The officer's own (seen as the hands in front of the bodycam).
  beckon: { secs: 1.1, hit: 0.3 },
  write: { secs: 2, hit: 0.3 },
  radio: { secs: 2, hit: 0.2 },
  paper: { secs: 1.6, hit: 0.4 },
};

export const beatInfo = (name: BeatName): { secs: number; hit: number } => DEFS[name];

const ix = (k: PoseKey) => POSE_KEYS.indexOf(k);
const HEAD = (['headX', 'headY', 'spineX', 'spineY'] as const).map(ix);
const RIGHT = (['shRx', 'shRz', 'elR'] as const).map(ix);
const LEFT = (['shLx', 'shLz', 'elL'] as const).map(ix);
const ease = (k: number) => k * k * (3 - 2 * k);

/** Column `c` of a track at `t`, easing from `edge` before its first key and back to it after the last. */
function track(
  keys: readonly (readonly (number | undefined)[])[],
  c: number,
  t: number,
  secs: number,
): number {
  let [t0, v0] = [0, 0];
  for (const k of keys) {
    const v = k[c] ?? 0;
    if (t < k[0]!) return v0 + (v - v0) * ease((t - t0) / (k[0]! - t0));
    [t0, v0] = [k[0]!, v];
  }
  return t < secs ? v0 * (1 - ease((t - t0) / (secs - t0))) : 0;
}

/** Seconds into a beat of a line that its stroke lands, so it can set off that much early. */
export const strokeAt = (b: LineBeat): number => (b.hands ? HANDS[b.hands] : b.do ? beatInfo(b.do).hit : 0);

/** Which arms are free to do it: not cuffed, not propping the body up, not in somebody's grip. */
export type FreeArms = 'both' | 'left' | 'right' | 'none';

/** Lays one beat, `t` seconds in, on top of the pose `out`. */
export function layBeat(
  out: number[],
  name: BeatName,
  t: number,
  arms: FreeArms = 'both',
  hand: 'left' | 'right' = 'right',
): void {
  const b = DEFS[name];
  if (t <= 0 || t >= b.secs) return;
  if (b.lean) HEAD.forEach((i, c) => (out[i]! += track(b.lean!, c + 1, t, b.secs)));
  if (!b.arm || arms === 'none') return;
  const first = b.arm[0]![0];
  const last = b.arm.at(-1)![0];
  const w = t < first ? ease(t / first) : t > last ? 1 - ease((t - last) / (b.secs - last)) : 1;
  // Going back: the last place it was, fading out.
  const at = Math.min(Math.max(t, first), last);
  const goal = [1, 2, 3].map((c) => heldAt(b.arm!, c, at));
  const use = arms === 'both' ? hand : arms;
  for (const side of b.both && arms === 'both' ? (['left', 'right'] as const) : [use]) {
    const keys = side === 'left' ? LEFT : RIGHT;
    // Angles out to the side are mirrored on the left arm.
    keys.forEach((i, c) => (out[i]! += (goal[c]! * (side === 'left' && c === 1 ? -1 : 1) - out[i]!) * w));
  }
}

function heldAt(keys: readonly Reach[], c: number, t: number): number {
  for (let i = 1; i < keys.length; i++) {
    const [a, b] = [keys[i - 1]!, keys[i]!];
    if (t <= b[0]) return a[c]! + (b[c]! - a[c]!) * ease((t - a[0]) / (b[0] - a[0]));
  }
  return keys.at(-1)![c]!;
}

/** When, in seconds from the start of a line `secs` long, the word or words `on` are said. */
export function wordTime(text: string, on: string | undefined, secs: number): number {
  if (!on) return 0;
  const i = text.toLowerCase().indexOf(on.toLowerCase());
  return i < 0 ? 0 : (i / text.length) * secs;
}

/** The same line always gets the same choices, on every player's machine. */
const pick = (text: string, n: number) => {
  let h = 7;
  for (let i = 0; i < text.length; i++) h = (h * 31 + text.charCodeAt(i)) >>> 0;
  return h % n;
};

/** What words make hands and heads do, strongest first. */
const SAID: readonly [RegExp, readonly BeatName[]][] = [
  [/\b(no|nope|not|never|nobody|nothing|can't|don't|won't|didn't|haven't|isn't|wouldn't)\b/i, ['shake']],
  [/\b(i don't know|probably|maybe|i guess|somehow|whatever|or something|what)\b/i, ['shrug', 'palm']],
  [/\b(over there|up here|out here|down there|the road|the street|the interstate|drive|driving|going to)\b/i, ['outThere', 'thumb']], // prettier-ignore
  [/\b(yeah|yes|okay|all right|right|sure|exactly|mm-hm)\b/i, ['nod', 'nods']],
  [/\b(every|everything|all|whole|eighty|hundred|six|always|any)\b/i, ['chop', 'chops']],
  [/\b(he|him|his|she|her|they|them|that guy)\b/i, ['outThere', 'thumb', 'headBack']],
  [
    /\b(one|two|three|four|nine|ten|\w+teen|twenty|thirty|dollars|hours|time|times|again)\b/i,
    ['chop', 'chops'],
  ],
  [/\b(can you|could you|please|just|only|listen|look)\b/i, ['leanIn', 'palm', 'chinUp']],
  [/\b(you|you're|your|y'all|you've)\b/i, ['point', 'palm', 'chinUp']],
  [/\b(i'm|i've|my|me|mine|myself)\b/i, ['self', 'palm']],
];
/** The same for the officer, who is only seen as hands (stage.ts, HANDS). */
const ORDERED: readonly [RegExp, readonly HandName[]][] = [
  [/\b(dispatch|twelve|ten-\w+|e\.m\.s\.|in custody|copy)\b/i, ['radio']],
  [/\b(hands behind|behind your back)\b/i, ['crossWrists']],
  [/\b(turn around|face away|spin around)\b/i, ['turnRound']],
  [/\b(hands up|see your hands|see both hands|show me your hands)\b/i, ['handsUp']],
  [/\b(on the wheel|steering wheel)\b/i, ['wheel']],
  [/\b(turn it off|shut it off|the car off|engine off)\b/i, ['keyTwist']],
  [/\b(drop it|drop the|put it down|let go)\b/i, ['dropIt']],
  [/\b(on the ground|get on the floor|get down|lay down|on your knees|sit down)\b/i, ['pointDown']],
  [/\b(license|registration|insurance|some i\.?d\.?)\b/i, ['handOut']],
  [/\b(step out|get out|come here|come over here|stand up|over here)\b/i, ['beckon', 'crook']],
  [/\b(take it easy|easy|calm down|relax|slow down|just breathe|settle down)\b/i, ['easyNow']],
  [/\b(back up|get back|step back|go home|move along|get going|have a good)\b/i, ['shoo']],
  [/\b(whoa|hang on|hold on|sit tight|wait a)\b/i, ['stopBoth', 'stop']],
  [/(?<=^|[.!?,] )(stop|do not|don't)\b/i, ['stop', 'wag']],
  [/\b(sign|right there)\b/i, ['point']],
  [/\b(over there|out there|down the road|the street)\b/i, ['pointAway']],
  [/\b(my car|back there|behind you|behind me)\b/i, ['thumbBack']],
  [/\b(first|two things|three things|a couple of things)\b/i, ['count']],
  [/\b(good evening|good morning|good afternoon|hello|hey there|hi)\b/i, ['hello']],
  [/\b(look at me|eyes on|watching you)\b/i, ['watching']],
  [/(?<=^|[.!?] )(no|nope)\b/i, ['wag', 'chop']],
  [/\b(i don't know|i can't|not going to|either way|all you had to do|well|why|what)\b/i, ['palm', 'shrug']],
  [/\b(perfect|great|good|thank you|thanks)\b/i, ['okay', 'thumbsUp']],
  [/\b(have to|need to|got to|every|all|dollars)\b/i, ['chop', 'chops']],
  [/\b(you|you're|your|you've)\b/i, ['point', 'palm']],
  [/\b(i'm|i've|my|talk to me|listen to me|for me)\b/i, ['self', 'palm']],
];

/** At least this long between two beats of the same person (seconds). */
const APART = 1.15;

/** Beats for a line nobody wrote any for, from its words, and what the one listening does. */
export function autoBeats(text: string, who: string, secs: number, listener?: string): LineBeat[] {
  const out: LineBeat[] = [];
  const at: number[] = [];
  const officer = who === 'officer';
  for (const [i, [words, dos]] of (officer ? ORDERED : SAID).entries()) {
    const m = words.exec(text);
    if (!m) continue;
    const t = wordTime(text, m[0], secs);
    if (at.some((x) => Math.abs(x - t) < APART)) continue;
    at.push(t);
    const it = dos[pick(text + i, dos.length)]!;
    out.push(officer ? { hands: it as HandName, on: m[0] } : { do: it as BeatName, on: m[0] });
    if (out.length >= Math.min(3, 1 + Math.floor(secs / 2))) break;
  }
  if (!out.length && !officer && secs > 0.8) {
    const any: readonly BeatName[] = text.endsWith('?')
      ? ['shrug', 'palm', 'leanIn', 'chinUp']
      : text.endsWith('!')
        ? ['fling', 'leanIn', 'chops']
        : ['palm', 'shrug', 'chop', 'wave', 'nods', 'chinUp', 'headBack'];
    out.push({ do: any[pick(text, any.length)]! });
  }
  if (listener && officer) {
    const last = text.split(' ').at(-1)!;
    const soft: readonly BeatName[] = text.endsWith('?')
      ? ['leanIn', 'chinUp']
      : /!$/.test(text)
        ? ['drawBack']
        : ['nod', 'lookDown', 'lookAway', 'chinUp'];
    out.push({ do: soft[pick(text, soft.length)]!, who: listener, on: last });
  }
  return out;
}

/** The officer (`oi`) does something with their hands: the client shows it. */
export function officerBeat(world: World, b: { do?: BeatName; hands?: HandName }, oi = 0): void {
  world.events.push({
    t: world.t,
    type: 'beat',
    ...(b.do ? { do: b.do } : {}),
    ...(b.hands ? { hands: b.hands } : {}),
    ...(oi > 0 ? { oi } : {}),
  });
}

/** Beats whose words aren't in their line (a line that was reworded since). */
export function lostBeats(text: string, beats: readonly LineBeat[]): string[] {
  return beats.flatMap((b) => (b.on && !text.toLowerCase().includes(b.on.toLowerCase()) ? [b.on] : []));
}
