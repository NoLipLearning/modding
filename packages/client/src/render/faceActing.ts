/**
 * A face that acts: every feature is its own control on a spring, so any expression can slide into
 * any other at any moment. The game's expressions set where the controls are heading, each time a
 * little differently; the recording moves the mouth and picks the moments the brows and head hit.
 */
import type { Expression } from '@ci/sim';
import { readLip, type LipTrack } from '../audio/lipSync';
import { motion, shape } from './expressionStyles';

export const REST = {
  bl: 0,
  br: 0, // brow lift (l = the picture's right, side +1)
  tl: 0,
  tr: 0, // brow tilt: + worried, - angry
  el: 0.92,
  er: 0.92, // how open each eye is; past 1 the whites show
  gx: 0,
  gy: 0, // where the eyes look
  white: 0, // whites showing whatever the opening
  pupil: 1,
  sq: 0, // cheeks up under the eyes
  puffL: 0,
  puffR: 0,
  nose: 0, // wrinkled up
  smile: 0.08,
  wide: 1,
  open: 0,
  slant: 0,
  clench: 0,
  pucker: 0,
  bite: 0,
  sneer: 0,
  tongue: 0,
  tremble: 0,
  pitch: 0,
  yaw: 0,
  roll: 0,
  lean: 0,
  pop: 0,
  st: 1,
  tear: 0,
  sweat: 0,
  blush: 0,
};
export type Controls = typeof REST;
const names = Object.keys(REST) as (keyof Controls)[];
const clamp = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));

/** What the game's own numbers for an expression do not say. */
const EXTRA: Partial<Record<Expression, Partial<Controls>>> = {
  terrified: { white: 1, pupil: 0.55, open: 0.4, pop: 0.8, sweat: 1, tremble: 0.6, st: 1.05, pitch: -0.12 },
  panicked: { white: 1, pupil: 0.6, open: 0.22, pop: 0.6, sweat: 1, tremble: 0.4 },
  trembling: { tremble: 1, sweat: 0.6, pucker: 0.1 },
  frozen: { white: 1, pupil: 0.42, pop: 0.5, open: 0.06, st: 1.03 },
  furious: {
    nose: 1,
    clench: 0.8,
    sq: 0.35,
    sneer: 0.3,
    st: 0.97,
    blush: 0.6,
    lean: 0.12,
    puffL: 0.2,
    puffR: 0.2,
  },
  irritated: { nose: 0.35, sq: 0.3, slant: 0.5 },
  resentful: { sq: 0.2, pucker: 0.25, gx: -0.4 },
  offended: { open: 0.15, pop: 0.2, nose: 0.2, st: 1.03 },
  guilty: { gx: 0.5, gy: -0.6, bite: 0.7, sweat: 0.5 },
  evasive: { gx: -0.95, white: 0.7, pucker: 0.15 },
  innocent: { white: 0.75, pupil: 1.15, pucker: 0.15, roll: 0.13 },
  forcedSmile: { white: 0.5, clench: 1, sq: 0.1, tremble: 0.25, sweat: 0.4 },
  sarcastic: { sq: 0.25, sneer: 0.35, gx: 0.3 },
  laughing: { sq: 1, open: 0.62, tear: 0.35, pitch: -0.2, st: 1.03, blush: 0.4 },
  goofy: { white: 0.9, tongue: 1, open: 0.35, sq: 0.4 },
  eyeRoll: { white: 1, gy: 1, gx: 0.35, pupil: 0.75 },
  tearful: { tear: 1, tremble: 0.5, pupil: 1.2, white: 0.25 },
  devastated: { tear: 0.8, tremble: 0.35, sq: 0.35, open: 0.12 },
  disappointed: { gy: -0.35, puffL: 0.25, puffR: 0.25 },
  ashamed: { gy: -0.8, gx: -0.3, bite: 0.6, blush: 0.7 },
  flirty: { sq: 0.4, blush: 0.5, gx: 0.2, bite: 0.25 },
  impressed: { white: 0.6, pucker: 0.5, open: 0.25 },
  judgmental: { gx: 0.6, nose: 0.4, sneer: 0.3, pucker: 0.3 },
  embarrassed: { blush: 1, gx: -0.5, gy: -0.3, clench: 0.25 },
  disbelief: { white: 0.45, open: 0.1, pop: 0.2 },
  sheepish: { blush: 0.8, gy: -0.5, sq: 0.3 },
  smug: { sq: 0.55, gx: 0.15 },
  alarmed: { white: 1, pupil: 0.62, open: 0.3, pop: 0.9, st: 1.06 },
  amused: { sq: 0.75, open: 0.14, blush: 0.25 },
  sideeye: { white: 1, gx: -1, pupil: 0.8, pucker: 0.2 },
  pleading: { white: 0.45, pupil: 1.3, tremble: 0.2, roll: 0.14 },
  disgusted: { nose: 1, sq: 0.6, sneer: 0.9, tongue: 0.3, open: 0.1 },
  confused: { gx: 0.3, gy: 0.45, pucker: 0.25, slant: -0.5 },
  exhausted: { gy: -0.5, puffL: 0.3, puffR: 0.3, open: 0.07 },
  relieved: { sq: 0.5, open: 0.12, puffL: 0.2, puffR: 0.2 },
  yelling: { open: 0.65, nose: 0.6, sq: 0.25, blush: 0.6, lean: 0.14, st: 1.03, clench: 0.25 },
  defiant: { pucker: 0.2, sneer: 0.25, st: 1.02 },
  hurt: { clench: 1, sq: 1, nose: 0.8, open: 0.12, tear: 0.3, st: 0.95 },
};
export const EXPRESSIONS = Object.keys(shape) as Expression[];
export function aim(name: Expression | 'calm'): Controls {
  if (name === 'calm') return { ...REST };
  const [a, b, la, lb, sa, sb, half, curve, slant] = shape[name];
  const m = motion[name];
  const eye = (v: number) => clamp(v, 0, 1.3);
  return {
    ...REST,
    er: eye(a),
    el: eye(b),
    br: la / 22,
    bl: lb / 22,
    tr: sa / 21,
    tl: sb / 21,
    wide: 1 + (half / 49 - 1) * 0.7,
    smile: curve / 32,
    slant: slant / 15,
    pitch: m[0],
    yaw: m[1],
    roll: m[2],
    ...EXTRA[name],
  };
}

function random(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s ^ (s >>> 15), 1 | s) + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 7), 61 | s);
    t ^= t >>> 14;
    return ((t >>> 0) % 100000) / 100000;
  };
}
/** How quick each part is: eyes lead, brows and mouth follow, the heavy head comes last. */
const QUICK: Partial<Record<keyof Controls, [w: number, bounce: number, ease: number]>> = {
  gx: [42, 0.95, 0.004],
  gy: [42, 0.95, 0.004],
  el: [24, 0.85, 0.02],
  er: [24, 0.85, 0.02],
  pitch: [9.5, 0.72, 0.07],
  yaw: [8.5, 0.76, 0.07],
  roll: [8, 0.7, 0.08],
  lean: [7, 0.8, 0.08],
  st: [17, 0.36, 0.025],
  pop: [20, 0.55, 0.02],
  tear: [2, 1, 0.2],
  sweat: [3, 1, 0.2],
  blush: [2.5, 1, 0.2],
  tremble: [6, 1, 0.05],
};
const USUAL: [number, number, number] = [15, 0.7, 0.035];

/** How long before a line starts the mouth begins to move, in seconds. */
const LEAD = 0.15;

export type Mouth = {
  jaw: number;
  open: number;
  wide: number;
  round: number;
  shut: number;
  bite: number;
  teeth: number;
  tongue: number;
  loud: number;
};
const QUIET: Mouth = { jaw: 0, open: 0, wide: 0, round: 0, shut: 0, bite: 0, teeth: 0, tongue: 0, loud: 0 };
export type ActorFrame = Controls & { lip: Mouth; shake: number; t: number; talk: number };
export type Input = {
  mood: Expression | 'calm';
  /** 0 to 1.3: how strongly. */
  level?: number;
  lips?: LipTrack | null;
  /** Seconds into the recording, by the audio clock; below 0 just before it starts. */
  at?: number;
  /** Being tased: everything shakes and clenches. */
  shock?: boolean;
};
export function createActor(seed: number) {
  const rnd = random(seed * 7919 + 17);
  const near = (k: number) => (rnd() * 2 - 1) * k;
  const now = { ...REST },
    mid = { ...REST },
    v = Object.fromEntries(names.map((k) => [k, 0])) as Controls;
  let t = 0,
    mood: Expression | 'calm' = 'calm',
    want = { ...REST },
    drift = 0,
    turnOver = 0,
    lookAt = 0,
    nextBlink = 0.8 + rnd() * 2,
    blinkFrom = -9,
    twice = false,
    shock = 0,
    talk = 0,
    lastAt = 0;
  const glance = { x: 0, y: 0 };
  /** Short pushes on top of the expression: a brow flash, a nod. */
  let hits: { from: number; len: number; c: Partial<Controls> }[] = [];
  const lip = { ...QUIET };
  /** The same expression, played another way: stronger here, lopsided there, sometimes mirrored. */
  function take(level: number, flip: boolean) {
    const a = aim(mood);
    const s = level * (0.88 + rnd() * 0.24);
    const o = { ...a };
    for (const k of names) o[k] = REST[k] + (a[k] - REST[k]) * s;
    if (flip) {
      [o.bl, o.br, o.tl, o.tr, o.el, o.er, o.puffL, o.puffR] = [
        o.br,
        o.bl,
        o.tr,
        o.tl,
        o.er,
        o.el,
        o.puffR,
        o.puffL,
      ];
      o.slant *= -1;
      o.yaw *= -1;
      o.roll *= -1;
      o.gx *= -1;
    }
    const loose = mood === 'calm' ? 0.55 : 1;
    o.bl += near(0.16) * loose;
    o.br += near(0.16) * loose;
    o.tl += near(0.1);
    o.tr += near(0.1);
    o.el *= 1 + near(0.06);
    o.er *= 1 + near(0.06);
    o.smile += near(0.1);
    o.slant += near(0.22);
    o.wide *= 1 + near(0.05);
    o.pitch += near(0.03);
    o.yaw += near(0.07);
    o.roll += near(0.055);
    o.sq += rnd() * 0.12 * loose;
    return o;
  }
  function hit(k: number) {
    // Not the same nod every time.
    const way = Math.floor(rnd() * 6),
      side = rnd() < 0.5;
    const c: Partial<Controls> =
      way === 0
        ? { pitch: 0.13, bl: 0.35, br: 0.35 }
        : way === 1
          ? { bl: 0.85, br: 0.85, el: 0.12, er: 0.12 }
          : way === 2
            ? { [side ? 'bl' : 'br']: 0.95, roll: side ? 0.07 : -0.07 }
            : way === 3
              ? { pitch: 0.1, lean: 0.08, bl: -0.35, br: -0.35 }
              : way === 4
                ? { yaw: side ? 0.1 : -0.1, pitch: 0.05, bl: 0.3, br: 0.3 }
                : { pitch: -0.09, bl: 0.6, br: 0.6 };
    c.st = 0.018 * k;
    for (const q of Object.keys(c) as (keyof Controls)[]) if (q !== 'st') c[q] = c[q]! * k;
    hits.push({ from: t - 0.05, len: 0.34 + rnd() * 0.16, c });
  }
  let flip = false;
  const STEP = 1 / 240;
  let owed = 0;
  function tick(input: Input) {
    t += STEP;
    const at = input.at ?? 0;
    const speaking = !!input.lips && at > 0 && at < input.lips.n / 100;
    talk += ((speaking ? 1 : 0) - talk) * 0.02;
    if (input.mood !== mood || t > drift) {
      const fresh = input.mood !== mood;
      mood = input.mood;
      if (fresh) {
        flip = rnd() < 0.5;
        hits = [];
        // A big change is wound up: a blink and a dip the other way, then the face.
        if (mood !== 'calm') {
          blinkFrom = t;
          hits.push({ from: t, len: 0.16, c: { pitch: 0.05, st: -0.03, bl: -0.25, br: -0.25 } });
        }
        turnOver = t;
      }
      want = take(input.level ?? 1, flip);
      drift = t + 0.9 + rnd() * 1.5;
    }
    if (speaking) for (const b of input.lips!.beats) if (b.t > lastAt && b.t <= at) hit(0.45 + 0.75 * b.k);
    lastAt = speaking ? at : 0;
    // Eyes flick, rest, flick back; they stay put more while making a point.
    if (t > lookAt) {
      const away = rnd() < (talk > 0.5 ? 0.3 : 0.45);
      glance.x = away ? near(0.75) : near(0.12);
      glance.y = away ? near(0.4) : near(0.07);
      lookAt = t + (away ? 0.35 + rnd() * 0.7 : 0.7 + rnd() * 1.9);
      if (away && rnd() < 0.4 && t - blinkFrom > 1) blinkFrom = t;
    }
    if (t > nextBlink) {
      blinkFrom = t;
      twice = !twice && rnd() < 0.18;
      nextBlink = t + (twice ? 0.3 : 1.6 + rnd() * 3.4);
    }
    shock += ((input.shock ? 1 : 0) - shock) * (input.shock ? 0.06 : 0.018);
    for (const k of names) {
      let to = want[k];
      if (k === 'gx') to = clamp(to + glance.x * (Math.abs(want.gx) > 0.5 ? 0.3 : 1), -1.1, 1.1);
      if (k === 'gy') to = clamp(to + glance.y * (Math.abs(want.gy) > 0.5 ? 0.3 : 1), -1.1, 1.1);
      for (const h of hits) {
        const a = (t - h.from) / h.len;
        if (a > 0 && a < 1 && h.c[k]) to += h.c[k]! * Math.sin(Math.PI * a) ** 2 * 1.35;
      }
      const [w, z, ease] = QUICK[k] ?? USUAL;
      // Two steps: the aim itself is eased, so nothing ever starts with a jerk.
      mid[k] += (to - mid[k]) * (STEP / (ease + STEP));
      v[k] += (w * w * (mid[k] - now[k]) - 2 * z * w * v[k]) * STEP;
      now[k] += v[k] * STEP;
    }
    hits = hits.filter((h) => t < h.from + h.len);
  }
  return {
    update(dt: number, input: Input): ActorFrame {
      owed = Math.min(owed + dt, 0.1);
      for (; owed >= STEP; owed -= STEP) tick(input);
      const o: ActorFrame = { ...now, lip, shake: shock, t, talk };
      const at = input.at ?? 0;
      const L = input.lips;
      const on = !!L && at > -LEAD && at < L.n / 100;
      // The mouth is in place for the first sound before it is heard, not on it.
      const ready = clamp((at + LEAD) / LEAD);
      for (const k of Object.keys(QUIET) as (keyof Mouth)[]) {
        const to = on ? readLip(L![k], Math.max(0, at)) * ready * ready * (3 - 2 * ready) : 0;
        // The track is already smooth and already on time: only the end of a cut-off line needs easing.
        lip[k] = on ? to : lip[k] * Math.exp(-dt * 18);
      }
      // A blink: quick down, slower up.
      const b = t - blinkFrom;
      const k =
        b < 0 || b > 0.26
          ? 0
          : b < 0.075
            ? Math.sin((b / 0.075) * (Math.PI / 2)) ** 2
            : Math.cos(((b - 0.075) / 0.185) * (Math.PI / 2)) ** 2;
      o.el *= 1 - k;
      o.er *= 1 - k;
      o.bl -= 0.18 * k;
      o.br -= 0.18 * k;
      // Never quite still, never in a loop.
      o.yaw +=
        0.016 * Math.sin(t * 0.83 + seed) + 0.011 * Math.sin(t * 1.71) + 0.02 * talk * Math.sin(t * 2.63);
      o.pitch += 0.011 * Math.sin(t * 1.13 + seed) + 0.012 * talk * Math.sin(t * 3.37) - 0.035 * lip.jaw;
      o.roll += 0.012 * Math.sin(t * 0.67 + 2 * seed) + 0.016 * talk * Math.sin(t * 1.93);
      o.st += 0.004 * Math.sin(t * 1.9);
      const tr = o.tremble;
      o.smile += tr * 0.12 * Math.sin(t * 31) * Math.sin(t * 5.1);
      o.yaw += tr * 0.008 * Math.sin(t * 37);
      if (mood === 'laughing' || mood === 'amused') {
        const h = (mood === 'laughing' ? 1 : 0.35) * clamp((t - turnOver) * 3);
        o.pitch += 0.05 * h * Math.sin(t * 17);
        o.st += 0.02 * h * Math.sin(t * 17 + 0.8);
        o.open += 0.12 * h * (0.5 + 0.5 * Math.sin(t * 17));
      }
      if (shock > 0.01) {
        o.roll += shock * 0.04 * Math.sin(t * 95);
        o.yaw += shock * 0.035 * Math.sin(t * 81 + 1);
        o.clench = Math.max(o.clench, shock * 0.7);
        o.gx += shock * 0.3 * Math.sin(t * 53);
      }
      return o;
    },
    /** Which way the last change turned (for tests). */
    get since() {
      return t - turnOver;
    },
  };
}
export type Actor = ReturnType<typeof createActor>;
