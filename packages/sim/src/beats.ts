import { HANDS, type BeatName, type HandName, type LineBeat } from '@ci/shared';
import { BEAT_DEFS as DEFS, type Reach } from './beatDefs';
import { through } from './keys';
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
export const beatInfo = (name: BeatName): { secs: number; hit: number } => DEFS[name];

const ix = (k: PoseKey) => POSE_KEYS.indexOf(k);
const HEAD = (['headX', 'headY', 'spineX', 'spineY'] as const).map(ix);
const RIGHT = (['shRx', 'shRz', 'elR'] as const).map(ix);
const LEFT = (['shLx', 'shLz', 'elL'] as const).map(ix);
const ease = (k: number) => k * k * (3 - 2 * k);

/** Column `c` of a track at `t`: from nothing at the start, through its keys, back to nothing at `secs`. */
const track = (keys: readonly (readonly (number | undefined)[])[], c: number, t: number, secs: number) =>
  through(
    keys.length + 2,
    (i) => (i === 0 ? 0 : i > keys.length ? secs : keys[i - 1]![0]!),
    (i) => (i === 0 || i > keys.length ? 0 : (keys[i - 1]![c] ?? 0)),
    t,
  );

/** Seconds into a beat of a line that its stroke lands, so it can set off that much early. */
export const strokeAt = (b: LineBeat): number => (b.hands ? HANDS[b.hands] : b.do ? beatInfo(b.do).hit : 0);

/** Which arms are free to do it: not cuffed, not propping the body up, not in somebody's grip. */
export type FreeArms = 'both' | 'left' | 'right' | 'none';

export type Lay = {
  arms?: FreeArms;
  hand?: 'left' | 'right';
  /** How big this person makes it this time (1: as written). */
  size?: number;
  /** Seconds the hands stay up before going back, because the next gesture follows at once. */
  hold?: number;
};

/** The elbow arrives this much after the shoulder: a hand is thrown, not placed. */
const WHIP = 0.045;

/** When the hands start going back (seconds into it), or undefined for one without hands. */
export const armsUntil = (name: BeatName): number | undefined => DEFS[name].arm?.at(-1)![0];

/** How long a beat takes in all, with its hold. */
export const beatSecs = (name: BeatName, hold = 0): number => DEFS[name].secs + hold;

/** Lays one beat, `t` seconds in, on top of the pose `out`. */
export function layBeat(out: number[], name: BeatName, t: number, how: Lay = {}): void {
  const { arms = 'both', hand = 'right', size = 1, hold = 0 } = how;
  const b = DEFS[name];
  if (t <= 0 || t >= b.secs + hold) return;
  if (b.lean && t < b.secs) HEAD.forEach((i, c) => (out[i]! += size * track(b.lean!, c + 1, t, b.secs)));
  if (b.legs && t < b.secs && onFeet(out)) bend(out, track(b.legs, 1, t, b.secs), track(b.legs, 2, t, b.secs), hand); // prettier-ignore
  if (!b.arm || arms === 'none') return;
  const use = arms === 'both' ? hand : arms;
  const off = use === 'left' ? 'right' : 'left';
  reach(out, b.arm, use, t, b.secs, size, hold);
  if (arms !== 'both') return;
  if (b.both) reach(out, b.arm, off, t - OFF_HAND, b.secs - OFF_HAND, size, hold);
  else if (b.other) reach(out, b.other, off, t, b.secs, size, hold);
}
/** A gesture somebody is in the middle of (or, `from` still to come, about to make). */
export type Doing = { do: BeatName; from: number; hand?: 'left' | 'right'; hold?: number };
/**
 * Lays everything somebody is doing over their pose at `t`, and says what each hand is making of it (left,
 * right) for the fingers. For anybody at all: the sim does it for suspects and bystanders, whose poses it
 * keeps, and the picture for everyone else.
 */
export function layGestures(
  out: number[],
  beats: readonly Doing[],
  t: number,
  how: { arms: FreeArms; seed: number; temper?: string | undefined },
): readonly [string | null, string | null] | undefined {
  let fingers: readonly [string | null, string | null] | undefined;
  for (const b of beats) {
    if (t < b.from || t >= b.from + beatSecs(b.do, b.hold)) continue;
    const [l, r] = beatHands(b.do, how.arms, b.hand);
    if (l || r) fingers = [l ? b.do : (fingers?.[0] ?? null), r ? b.do : (fingers?.[1] ?? null)];
    layBeat(out, b.do, t - b.from, {
      arms: how.arms,
      ...(b.hand ? { hand: b.hand } : {}),
      ...(b.hold ? { hold: b.hold } : {}),
      size: beatSize(how.seed, b.from, how.temper),
    });
  }
  return fingers;
}
/** Which hands a beat uses, left then right: the same choice `layBeat` makes. */
export function beatHands(
  name: BeatName,
  arms: FreeArms = 'both',
  hand: 'left' | 'right' = 'right',
): [boolean, boolean] {
  const b = DEFS[name];
  if (!b.arm || arms === 'none') return [false, false];
  if (arms === 'both' && (b.both || b.other)) return [true, true];
  const use = arms === 'both' ? hand : arms;
  return [use === 'left', use === 'right'];
}

/** Two hands never move as one: the second is a hair late. */
const OFF_HAND = 0.03;

function reach(
  out: number[],
  keys: readonly Reach[],
  side: 'left' | 'right',
  t: number,
  secs: number,
  size: number,
  hold: number,
): void {
  const first = keys[0]![0];
  const last = keys.at(-1)![0];
  if (t <= 0 || t >= secs + hold) return;
  const back = t - last - hold;
  const w = (t < first ? ease(t / first) : back > 0 ? 1 - ease(back / (secs - last)) : 1) * Math.min(1, size);
  (side === 'left' ? LEFT : RIGHT).forEach((i, c) => {
    // Going back: the last place it was, fading out.
    const at = Math.min(Math.max(t - (c === 2 ? WHIP : 0), first), last);
    const goal = through(
      keys.length,
      (k) => keys[k]![0],
      (k) => keys[k]![c + 1]!,
      at,
    );
    // Angles out to the side are mirrored on the left arm.
    out[i]! += (goal * (side === 'left' && c === 1 ? -1 : 1) - out[i]!) * w;
  });
}

const [HIPS, LEAN, HIP_L, KNEE_L, HIP_R, KNEE_R] = (
  ['hipsY', 'hipsRX', 'hipLx', 'kneeL', 'hipRx', 'kneeR'] as const
).map(ix) as [number, number, number, number, number, number];
/** Standing still, both feet under them: the only time the knees join in. */
const onFeet = (p: readonly number[]) =>
  p[HIPS]! > 0.88 && Math.abs(p[LEAN]!) < 0.2 && [HIP_L, HIP_R].every((i) => Math.abs(p[i]!) < 0.3);

/** Bends both knees over the feet and drops the hips to match; `one` lets one leg go slack. */
function bend(out: number[], both: number, one: number, side: 'left' | 'right'): void {
  out[HIPS]! -= 0.97 * (1 - Math.cos(both / 2)) - 0.07 * both;
  for (const [h, k] of [
    [HIP_L, KNEE_L],
    [HIP_R, KNEE_R],
  ] as const) {
    // prettier-ignore
    out[h]! -= both / 2;
    out[k]! += both;
  }
  const [h, k] = side === 'left' ? [HIP_R, KNEE_R] : [HIP_L, KNEE_L];
  out[h]! -= one / 2;
  out[k]! += one;
}

/** Someone's own size for a gesture: never quite the same twice, bigger when they are drunk or angry. */
export function beatSize(seed: number, from: number, temper?: string): number {
  const h = Math.imul(Math.round(from * 30) + 7919 * seed + 31, 0x9e3779b1) >>> 0;
  const own = 0.82 + (0.3 * (h % 1000)) / 1000;
  return own * (temper === 'drunk' ? 1.2 : temper === 'hostile' ? 1.12 : temper === 'nervous' ? 0.92 : 1);
}

/** Longest a hand waits in the air for its next gesture (seconds). */
const LINGER = 0.9;
/**
 * Lets one gesture run into the next: where the same person's hands are wanted again soon, they stay
 * up in between instead of dropping and starting over. `acts` in any order.
 */
export function joinBeats<T extends { at: number; who: string; do?: BeatName; hold?: number }>(
  acts: T[],
): T[] {
  return acts.map((a) => {
    const down = a.do && armsUntil(a.do);
    if (!a.do || down === undefined) return a;
    const next = acts
      .filter((b) => b.who === a.who && b.at > a.at && b.do && armsUntil(b.do) !== undefined)
      .reduce((n, b) => Math.min(n, b.at), Infinity);
    const gap = next - (a.at + down);
    return gap > 0 && gap < LINGER ? { ...a, hold: gap } : a;
  });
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
  [/\b(swear|swear to god|honest|honestly|on my mother|promise|the truth)\b/i, ['swear', 'openUp']],
  [/\b(calm down|relax|easy|whoa|hold on|hang on|wait|back up)\b/i, ['whoa', 'stop']],
  [/\b(please|begging|come on|sorry)\b/i, ['plead', 'openUp', 'leanIn']],
  [/\b(i don't know|i dunno|no idea|not sure|i forget|can't remember)\b/i, ['shrug', 'scratch', 'openUp']],
  [/\b(i think|think about it|crazy|insane|brain|smart|stupid|idiot)\b/i, ['temple', 'lookUp', 'twist']],
  [
    /\b(jesus|christ|oh my god|lord|unbelievable|ridiculous|seriously|kidding me)\b/i,
    ['lookUp', 'facepalm', 'twist'],
  ],
  [/\b(ha ha|haha|hilarious|that's funny|that is funny)\b/i, ['laugh']],
  [/\b(little|tiny|small|one beer|two beers|a couple|a bit)\b/i, ['pinch']],
  [/\b(huge|giant|big|enormous)\b/i, ['thisBig']],
  [/\b(first of all|secondly|number one|number two|for one thing|two things|three things)\b/i, ['count']],
  [/\b(done|finished|it's over|none|zero|gone|that's it)\b/i, ['sweep', 'chop']],
  [/\b(right here|this house|my property|my house|this spot)\b/i, ['pointDown']],
  [/\b(and then|so then|blah|et cetera|and so on)\b/i, ['roll']],
  [/\b(excuse me|what did you|say that again)\b/i, ['cock', 'doubleTake']],
  [
    /\b(no|nope|not|never|nobody|nothing|can't|don't|won't|didn't|haven't|isn't|wouldn't)\b/i,
    ['shake', 'shake', 'noNo'],
  ],
  [/\b(i don't know|probably|maybe|i guess|somehow|whatever|or something|what)\b/i, ['shrug', 'palm']],
  [/\b(over there|up here|out here|down there|the road|the street|the interstate|drive|driving|going to)\b/i, ['outThere', 'thumb']], // prettier-ignore
  [/\b(yeah|yes|okay|all right|right|sure|exactly|mm-hm)\b/i, ['nod', 'nods', 'slowNod']],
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
      ? ['shrug', 'palm', 'leanIn', 'chinUp', 'openUp', 'cock']
      : text.endsWith('!')
        ? ['fling', 'leanIn', 'chops', 'twist', 'openUp']
        : [
            'palm',
            'shrug',
            'chop',
            'wave',
            'nods',
            'chinUp',
            'headBack',
            'openUp',
            'roll',
            'shift',
            'lookUp',
          ];
    out.push({ do: any[pick(text, any.length)]! });
  }
  if (listener && officer) {
    const last = text.split(' ').at(-1)!;
    const soft: readonly BeatName[] = text.endsWith('?')
      ? ['leanIn', 'chinUp', 'cock']
      : /!$/.test(text)
        ? ['drawBack', 'recoil', 'flinch']
        : ['nod', 'lookDown', 'lookAway', 'chinUp', 'slowNod', 'shift', 'scan'];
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
