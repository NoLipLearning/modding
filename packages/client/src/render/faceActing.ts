/**
 * A face that acts: every feature is its own control on a spring, so any expression can slide into
 * any other at any moment. The game's expressions set where the controls are heading, each time a
 * little differently; the recording moves the mouth and picks the moments the brows and head hit.
 */
import type { Expression, Face } from '@ci/sim';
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
  drunk: 0, // the red nose
  gone: 0, // out cold: crosses for eyes, a slack mouth
  cross: 0, // eyes turned in at the nose; below 0, drifting apart
  side: 0, // the whole mouth pulled over to one side
  star: 0, // stars for pupils
  heart: 0, // hearts for pupils
  vein: 0, // the vein in the forehead
  snot: 0, // a nose that runs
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
  listening: { pupil: 1.12, lean: 0.06 },
  suspicious: { sq: 0.45, pucker: 0.3, lean: 0.12, side: 0.4, nose: 0.15 },
  skeptical: { side: 0.9, pucker: 0.2, gx: 0.15, sq: 0.15 },
  nervousLaugh: { sweat: 1, open: 0.3, sq: 0.5, tremble: 0.3, white: 0.3, blush: 0.3 },
  caught: { white: 1, pupil: 0.5, clench: 0.7, sweat: 0.8, wide: 0.86, st: 1.04, pop: 0.6 },
  scheming: { sq: 0.7, gx: 0.45, sneer: 0.3, open: 0.12, clench: 0.6, lean: 0.08 },
  bragging: { sq: 0.5, open: 0.14, st: 1.04, puffL: 0.15, puffR: 0.15 },
  bored: { gx: 0.55, gy: 0.35, puffL: 0.25, puffR: 0.1, side: 0.3 },
  spacedOut: { cross: -0.6, open: 0.2, pupil: 1.25, white: 0.35 },
  proud: { sq: 0.55, puffL: 0.2, puffR: 0.2, st: 1.05, blush: 0.25 },
  jealous: { gx: 0.85, pucker: 0.55, nose: 0.25, side: -0.4 },
  gagging: { tongue: 1, open: 0.42, puffL: 0.35, puffR: 0.35, nose: 0.6, sweat: 0.5, tear: 0.4, sq: 0.4 },
  wincing: { clench: 1, nose: 0.6, sq: 0.7, st: 0.96, wide: 1.25 },
  sulking: { pucker: 0.6, puffL: 0.5, puffR: 0.5, gx: -0.6, gy: -0.3, blush: 0.25 },
  begging: { white: 0.5, pupil: 1.45, tear: 0.6, open: 0.2, clench: 0.25, lean: 0.14, tremble: 0.4 },
  stunned: { white: 0.9, pupil: 0.7, open: 0.55, wide: 0.82, st: 1.05 },
  chokingUp: { tear: 0.75, tremble: 0.7, bite: 0.4, gy: 0.4, pupil: 1.2, blush: 0.35, snot: 0.4 },
  fuming: {
    vein: 1,
    blush: 1,
    clench: 0.35,
    puffL: 0.5,
    puffR: 0.5,
    nose: 0.6,
    tremble: 0.5,
    st: 0.97,
    white: 0.4,
    pupil: 0.65,
  },
  fakeCrying: { open: 0.5, wide: 1.2, sq: 0.5, tear: 0.2 },
  whispering: { side: 1, gx: 0.6, lean: 0.18, pucker: 0.45, sq: 0.2, open: 0.12 },
  shushing: { pucker: 1, white: 0.4, lean: 0.12, open: 0.24, wide: 0.7 },
  mockShock: { white: 0.9, open: 0.6, pucker: 0.5, pupil: 0.8, st: 1.06, pop: 0.4 },
  remembering: { gx: 0.55, gy: 0.9, side: 0.6, tongue: 0.5, open: 0.14, white: 0.4 },
  lightbulb: { white: 0.8, open: 0.42, pupil: 1.1, sq: 0.35, st: 1.07, pop: 0.5 },
  sniffling: { snot: 1, nose: 0.4, tear: 0.4, blush: 0.4, pucker: 0.15, gy: -0.3 },
  starstruck: { star: 1, white: 1, open: 0.5, sq: 0.45, blush: 0.5, st: 1.05 },
  lovestruck: { heart: 1, white: 1, sq: 0.35, blush: 0.9, open: 0.16 },
  scoffing: { sneer: 0.9, side: 0.9, gx: -0.6, gy: 0.4, puffL: 0.45, open: 0.14, nose: 0.4 },
  snarling: { clench: 1, sneer: 1, nose: 1, sq: 0.5, open: 0.18, lean: 0.16, blush: 0.4 },
  dreading: { white: 0.8, pupil: 0.65, sweat: 1, clench: 0.55, wide: 1.1, tremble: 0.3 },
  hopeful: { pupil: 1.35, white: 0.4, clench: 0.2, blush: 0.2 },
  grateful: { sq: 0.7, tear: 0.35, blush: 0.4, pucker: 0.1 },
  bargaining: { sq: 0.35, open: 0.12, gx: -0.2, clench: 0.5, lean: 0.08 },
  stubborn: { pucker: 0.4, puffL: 0.25, puffR: 0.25, nose: 0.3, sq: 0.2 },
  bitingBack: { bite: 0.6, puffL: 0.8, puffR: 0.8, sq: 0.8, blush: 0.7, tear: 0.3 },
  resigned: { gy: -0.6, puffL: 0.2, puffR: 0.2, st: 0.98 },
  delirious: { cross: 1.3, tongue: 0.9, open: 0.34, white: 0.8, blush: 0.5, sweat: 0.5 },
  manic: { white: 1, pupil: 0.5, clench: 0.8, open: 0.25, sq: 0.3, sweat: 0.4, st: 1.04, lean: 0.1 },
  wailing: { open: 1, wide: 1.15, tear: 1, snot: 1, sq: 0.7, nose: 0.4, blush: 0.6, tremble: 0.4 },
};
/** The moods the game keeps a person in when no line asks for an expression. */
const MOODS: Record<Exclude<Face, 'calm'>, Partial<Controls>> = {
  nervous: {
    tl: 0.55,
    tr: 0.55,
    bl: 0.4,
    br: 0.4,
    white: 0.4,
    pupil: 0.85,
    smile: -0.35,
    wide: 0.82,
    pucker: 0.12,
    bite: 0.25,
    sweat: 0.9,
    tremble: 0.35,
  },
  drunk: {
    el: 0.52,
    er: 0.42,
    bl: 0.35,
    br: -0.15,
    smile: 0.45,
    slant: 0.7,
    pupil: 1.12,
    roll: 0.07,
    blush: 0.8,
    drunk: 1,
  },
  hostile: {
    bl: -0.75,
    br: -0.75,
    tl: -0.75,
    tr: -0.75,
    el: 0.8,
    er: 0.8,
    sq: 0.3,
    nose: 0.65,
    smile: -0.5,
    clench: 0.2,
    sneer: 0.25,
    lean: 0.05,
  },
  pain: {},
  out: { gone: 1, open: 0.24, smile: -0.25, wide: 0.9, slant: 0.25, el: 0.42, er: 0.34, gy: 0.9, white: 0.8 },
};
/** The same mood worn another way: which one somebody wears is theirs for good. */
const OTHERS: Record<Face, Partial<Controls>> = {
  // People-watching: brows up, lips pursed on a tune.
  calm: { bl: 0.3, br: 0.3, pucker: 0.45, smile: 0.2, side: 0.35 },
  // The brave smile that fools nobody.
  nervous: { tl: 0.8, tr: 0.8, bl: 0.5, br: 0.3, white: 0.55, pupil: 0.8, smile: 0.35, clench: 0.75, wide: 1.15, sweat: 1, tremble: 0.3 }, // prettier-ignore
  // The weepy drunk: everybody is his best friend and it is all so sad.
  drunk: { el: 0.62, er: 0.55, bl: 0.2, br: 0.25, tl: 0.9, tr: 0.9, smile: -0.35, slant: -0.5, pupil: 1.35, tear: 0.6, snot: 0.6, blush: 0.9, drunk: 1, roll: -0.08 }, // prettier-ignore
  // Cold: nothing moves but the eyes.
  hostile: { bl: -0.6, br: -0.45, tl: -0.4, tr: -0.35, el: 0.6, er: 0.62, sq: 0.35, smile: -0.3, wide: 0.86, slant: 0.5, pupil: 0.75, white: 0.3, pitch: 0.12 }, // prettier-ignore
  // Furious about it: teeth, veins, brows right down.
  pain: { bl: -0.8, br: -0.8, tl: -0.3, tr: -0.3, sq: 0.6, nose: 0.8, clench: 1, vein: 0.8, wide: 1.2, smile: 0.2, blush: 0.6 }, // prettier-ignore
  // Eyes rolled up, mouth hanging to one side.
  out: { gone: 1, open: 0.32, smile: -0.1, wide: 0.85, slant: -0.6, side: 0.6, el: 0.3, er: 0.42, gy: 0.9, white: 0.8 }, // prettier-ignore
};
/** Being hurt is not one face held: teeth, then a groan, then eyes to the sky. */
const HURTS: Partial<Controls>[] = [
  {},
  { smile: -0.5, open: 0.5, clench: 0.1, bl: 0.4, br: 0.4, tl: 0.9, tr: 0.9 },
  {
    smile: -0.8,
    el: 0.75,
    er: 0.75,
    white: 0.6,
    pupil: 0.7,
    sq: 0.2,
    gy: 0.7,
    open: 0.3,
    clench: 0.3,
    tl: 1,
    tr: 1,
  },
  { el: 0.06, er: 0.06, pucker: 0.6, clench: 0, puffL: 0.7, puffR: 0.7 },
  // The howl; the hiss, with one eye to see how bad it is; biting it back; gone grey and dizzy.
  { open: 0.85, clench: 0, wide: 1.1, tl: 1.1, tr: 1.1, bl: 0.3, br: 0.3, pitch: -0.2, tear: 0.7 },
  {
    el: 0.7,
    er: 0.04,
    clench: 1,
    smile: -0.6,
    wide: 1.25,
    slant: 0.8,
    white: 0.5,
    bl: 0.6,
    br: -0.6,
    pitch: 0.12,
    gy: -0.7,
  },
  { bite: 1, clench: 0, open: 0, wide: 0.85, tremble: 0.8, vein: 1, blush: 0.8 },
  { el: 0.45, er: 0.38, cross: 0.6, clench: 0, open: 0.25, sweat: 1, sq: 0.1, tl: 0.6, tr: 0.6, nose: 0.2 },
];
export type Mood = Expression | Face;
/** For previews and checks: settle what is otherwise left to chance. */
export const pin: { other?: boolean; hurt?: number; flinch?: number } = {};
/** One of eight dumb resting faces, a different one from person to person; older people have two of their own. */
export const restingFace = (quirk: number, old: boolean): Partial<Controls> =>
  old
    ? quirk & 1
      ? { el: 0.62, er: 0.66, smile: 0.4, wide: 1.12, bl: 0.35, br: 0.3, tl: 0.35, tr: 0.35, sq: 0.35 }
      : { el: 0.76, er: 0.72, smile: -0.12, wide: 0.92, bl: 0.12, slant: 0.1 }
    : (
        [
          { smile: 0.55, wide: 1.2, slant: 0.75, bl: 0.3, br: 0.08 },
          { el: 1.1, er: 0.66, bl: 0.7, br: -0.25, smile: 0.35, slant: -0.5, open: 0.2, tongue: 0.9 },
          { el: 0.5, er: 0.44, bl: -0.25, br: -0.2, smile: -0.05, slant: 0.55, gy: -0.15 },
          { smile: 1, wide: 1.25, open: 0.42, sq: 0.45, bl: 0.4, br: 0.4 },
          { el: 0.8, er: 0.8, side: -0.8, pucker: 0.5, bl: -0.1, br: 0.45, smile: -0.1 },
          { open: 0.24, wide: 0.82, smile: -0.1, bl: 0.5, br: 0.5, white: 0.35, cross: 0.3 },
          { smile: -0.55, wide: 1.1, el: 0.7, er: 0.72, tl: 0.4, tr: 0.4, puffL: 0.35, puffR: 0.35 },
          { smile: 0.5, wide: 0.9, clench: 0.8, open: 0.1, tl: 0.5, tr: 0.5, bl: 0.5, br: 0.5, el: 1, er: 1 },
        ] as Partial<Controls>[]
      )[quirk & 7]!;
export const EXPRESSIONS = Object.keys(shape) as Expression[];
/** `other`: the mood's second way of being worn. */
export function aim(name: Mood, rest: Partial<Controls> = {}, other = false): Controls {
  if (name === 'calm') return other ? { ...REST, ...rest, ...OTHERS.calm } : { ...REST, ...rest };
  if (name === 'pain') return other ? { ...aim('hurt'), ...OTHERS.pain } : aim('hurt');
  if (name in MOODS) return { ...REST, ...(other ? OTHERS : MOODS)[name as keyof typeof MOODS] };
  name = name as Expression;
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
  bl: [19, 0.5, 0.018],
  br: [19, 0.5, 0.018],
  tl: [18, 0.6, 0.02],
  tr: [18, 0.6, 0.02],
  smile: [15, 0.55, 0.03],
  open: [16, 0.55, 0.03],
  sq: [17, 0.6, 0.025],
  puffL: [14, 0.35, 0.03],
  puffR: [14, 0.35, 0.03],
  gx: [42, 0.95, 0.004],
  gy: [42, 0.95, 0.004],
  el: [28, 0.7, 0.012],
  er: [28, 0.7, 0.012],
  pitch: [9.5, 0.72, 0.07],
  yaw: [8.5, 0.76, 0.07],
  roll: [8, 0.7, 0.08],
  lean: [7, 0.8, 0.08],
  st: [18, 0.28, 0.02],
  pop: [20, 0.42, 0.02],
  tear: [2, 1, 0.2],
  sweat: [3, 1, 0.2],
  blush: [2.5, 1, 0.2],
  tremble: [6, 1, 0.05],
  drunk: [4, 1, 0.1],
  star: [16, 0.4, 0.02],
  heart: [14, 0.35, 0.02],
  cross: [12, 0.6, 0.05],
  vein: [5, 0.8, 0.1],
  snot: [2, 1, 0.2],
  gone: [11, 1, 0.12],
};
const USUAL: [number, number, number] = [15, 0.7, 0.035];

/**
 * A new expression crosses the face in this order (seconds): the eyes go first, the brows follow, then
 * the mouth, and the heavy head arrives last. Everything at once is what makes a face look switched.
 */
const LATE: Partial<Record<keyof Controls, number>> = {
  gx: 0,
  gy: 0,
  white: 0.02,
  pupil: 0.02,
  el: 0.025,
  er: 0.025,
  bl: 0.055,
  br: 0.055,
  tl: 0.055,
  tr: 0.055,
  pitch: 0.12,
  yaw: 0.12,
  roll: 0.14,
  lean: 0.15,
  tongue: 0.18,
  tear: 0.3,
  sweat: 0.2,
};
const LATER = 0.095;
/** How long each part hangs on to a face that is fading (seconds): a smile outlives the eyes that meant it. */
const LINGER: Partial<Record<keyof Controls, number>> = {
  gx: 0.03,
  gy: 0.03,
  white: 0.05,
  pupil: 0.05,
  el: 0.05,
  er: 0.05,
  smile: 0.3,
  slant: 0.3,
  side: 0.3,
  wide: 0.3,
  sq: 0.22,
  pucker: 0.22,
  blush: 0.6,
  tear: 0.6,
  pitch: 0.24,
  yaw: 0.2,
  roll: 0.28,
};
/** What the voice leans on: louder is more of it. */
const SWELLS = new Set<keyof Controls>([
  'bl',
  'br',
  'tl',
  'tr',
  'smile',
  'nose',
  'sneer',
  'sq',
  'puffL',
  'puffR',
]);
/** The ones that hit like a cold bucket: the face scrunches shut first, then flies open. */
const JUMPY = new Set<Mood>([
  'terrified',
  'alarmed',
  'panicked',
  'frozen',
  'offended',
  'disbelief',
  'impressed',
  'caught',
  'stunned',
  'mockShock',
  'lightbulb',
  'starstruck',
  'gagging',
]);
/** Blinks by mood: how often against the usual, and how slowly. */
export const BLINKS: Partial<Record<Mood, [often: number, slow: number]>> = {
  nervous: [2.1, 0.8],
  panicked: [2.4, 0.75],
  trembling: [2.2, 0.8],
  terrified: [0.45, 0.8],
  frozen: [0.15, 1],
  furious: [0.4, 0.9],
  hostile: [0.5, 0.95],
  yelling: [0.6, 0.85],
  drunk: [1.1, 2.6],
  exhausted: [1.1, 2.4],
  tearful: [1.9, 1.3],
  smug: [0.7, 1.9],
  judgmental: [0.6, 1.9],
  sideeye: [0.4, 1.6],
  flirty: [1.6, 1.2],
  innocent: [2.2, 0.9],
  caught: [0.3, 0.8],
  stunned: [0.5, 1.8],
  spacedOut: [0.35, 2.6],
  bored: [0.8, 2.6],
  suspicious: [0.4, 1.6],
  skeptical: [0.6, 1.5],
  fuming: [0.4, 0.8],
  snarling: [0.3, 0.9],
  begging: [1.8, 0.9],
  chokingUp: [2.6, 1.2],
  sniffling: [2, 1.2],
  nervousLaugh: [2, 0.8],
  dreading: [1.6, 0.9],
  hopeful: [1.8, 0.9],
  manic: [0.25, 0.6],
  starstruck: [0.3, 0.8],
  lovestruck: [0.6, 2.4],
  resigned: [0.9, 2.4],
  delirious: [1.2, 2.2],
  listening: [1.2, 1],
};
/** What a knock does to a face, one of three ways: [when, how long, what]. */
const KNOCKS: [from: number, len: number, c: Partial<Controls>][][] = [
  // Screwed up tight, and then the eyes come up wide: what was THAT?
  [
    [-0.05, 0.36, { sq: 1, nose: 0.8, el: -0.8, er: -0.8, bl: -0.7, br: -0.7, open: 0.5, clench: 0.5 }],
    [0.27, 0.5, { el: 0.3, er: 0.3, white: 0.7, pupil: -0.35, bl: 0.6, br: 0.6 }],
  ],
  // The wind goes out of them: eyes bulging, cheeks blown out, a round mouth with nothing in it.
  [
    [-0.05, 0.3, { white: 1, pupil: -0.4, el: 0.35, er: 0.35, puffL: 1, puffR: 1, bl: 0.7, br: 0.7, pop: 1 }],
    [0.16, 0.75, { open: 0.7, pucker: 0.8, clench: -1, white: 0.6, tl: 0.7, tr: 0.7 }],
  ],
  // Rung like a bell: one eye shut, the mouth knocked sideways, and the other eye a moment finding its way back.
  [
    [-0.05, 0.42, { el: -1, sq: 0.5, side: 1.3, slant: 1.2, open: 0.35, bl: -0.8, br: 0.5, white: 0.5 }],
    [0.3, 0.8, { cross: 0.9, white: 0.6, el: -0.2, open: 0.2, clench: -0.6, br: 0.5 }],
  ],
];
/** Swinging about after a knock: springy, on top of whatever the face is doing. */
const SNAP: [number, number] = [15, 0.26];

/** How long before a line starts the mouth begins to move, in seconds. */
const LEAD = 0.15;

/**
 * Ways of talking. The recording says which sounds; the mood says how they come out: through the teeth,
 * round a grin, thick with drink, between sobs, out of one corner, at the top of the voice, into the chest.
 */
export const MANNERS = [
  'gritted',
  'grinning',
  'slurred',
  'sobbing',
  'sideways',
  'shouting',
  'mumbling',
] as const;
export type Manner = (typeof MANNERS)[number];
const TALK: Partial<Record<Mood, Manner>> = {};
for (const [manner, moods] of Object.entries({
  gritted: ['furious', 'fuming', 'snarling', 'hostile', 'irritated', 'resentful', 'pain', 'hurt', 'jealous', 'wincing'],
  grinning: ['amused', 'laughing', 'nervousLaugh', 'forcedSmile', 'bragging', 'goofy', 'starstruck', 'lightbulb', 'manic', 'relieved', 'bargaining', 'hopeful'],
  slurred: ['drunk', 'delirious', 'exhausted', 'spacedOut', 'lovestruck'],
  sobbing: ['tearful', 'devastated', 'chokingUp', 'fakeCrying', 'wailing', 'begging'],
  sideways: ['sarcastic', 'smug', 'whispering', 'scheming', 'skeptical', 'suspicious', 'scoffing', 'sideeye'],
  shouting: ['yelling', 'panicked', 'terrified', 'offended', 'alarmed'],
  mumbling: ['sheepish', 'ashamed', 'guilty', 'embarrassed', 'sulking', 'resigned', 'bored', 'evasive', 'deadpan', 'bitingBack', 'stubborn'],
} satisfies Record<Manner, Mood[]>)) for (const m of moods) TALK[m as Mood] = manner as Manner; // prettier-ignore
export const mannerOf = (mood: Mood): Manner | undefined => TALK[mood];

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
/** The same sounds said in a mood. What makes a sound readable (lips shut on M, teeth on F) is left alone. */
export function sayAs(l: Mouth, o: Controls, how: Manner, k: number, t: number): void {
  const on = k * Math.min(1, 2.5 * l.jaw + 2 * l.open + 1.5 * l.loud);
  const to = (key: keyof Mouth, v: number) => (l[key] += (v - l[key]) * k);
  switch (how) {
    case 'gritted':
      to('teeth', Math.max(l.teeth, 0.85 * Math.min(1, 2 * l.open + 2 * l.jaw)));
      to('jaw', l.jaw * 0.4);
      to('open', l.open * 0.75);
      to('wide', Math.min(1, l.wide + 0.35 * l.open));
      to('round', l.round * 0.7);
      break;
    case 'grinning':
      to('wide', Math.min(1.15, l.wide + 0.45 * (l.open + l.jaw)));
      to('round', l.round * 0.55);
      to('teeth', Math.min(1, l.teeth + 0.3 * l.open));
      o.smile += on * 0.25;
      o.sq += on * 0.2;
      break;
    case 'slurred':
      to('jaw', Math.min(1.2, l.jaw * 1.15 + 0.12 * l.loud));
      to('round', Math.min(1, l.round + 0.25 * l.open));
      to('teeth', l.teeth * 0.4);
      to('tongue', Math.max(l.tongue, 0.35 * l.open));
      o.slant += on * 0.7 * Math.sin(t * 2.3);
      o.side += on * 0.4 * Math.sin(t * 1.7 + 1);
      break;
    case 'sobbing':
      to('wide', Math.min(1.1, l.wide + 0.3 * l.open));
      to('open', Math.min(1.1, l.open * 1.1));
      o.smile -= on * (0.3 + 0.12 * Math.sin(t * 33));
      o.slant += on * 0.35 * Math.sin(t * 27);
      break;
    case 'sideways': {
      const w = (o.slant || o.side) < 0 ? -1 : 1;
      to('jaw', l.jaw * 0.75);
      to('wide', l.wide * 0.8);
      o.side += on * 0.75 * w;
      o.slant += on * 0.6 * w;
      break;
    }
    case 'shouting':
      to('jaw', Math.min(1.3, l.jaw * 1.35 + 0.1 * l.open));
      to('open', Math.min(1.25, l.open * 1.25));
      to('wide', Math.min(1.1, l.wide + 0.2 * l.open));
      o.sq += on * 0.2;
      o.pitch -= on * 0.05;
      o.lean += on * 0.05;
      break;
    case 'mumbling':
      to('jaw', l.jaw * 0.5);
      to('open', l.open * 0.7);
      to('wide', l.wide * 0.6);
      to('teeth', l.teeth * 0.6);
      o.pitch += on * 0.03;
  }
}
const QUIET: Mouth = { jaw: 0, open: 0, wide: 0, round: 0, shut: 0, bite: 0, teeth: 0, tongue: 0, loud: 0 };
export type ActorFrame = Controls & { lip: Mouth; shake: number; t: number; talk: number };
export type Input = {
  mood: Mood;
  /** 0 to 1.3: how strongly, over the mood underneath. */
  level?: number;
  /** The mood the expression came out of and goes back to. */
  under?: Face;
  /** Eyes drawn to somebody on their left or right, above or below (-1 to 1). */
  look?: number;
  lookY?: number;
  /** How open the mouth is by loudness alone (0 to 1), while the sounds are still being worked out. */
  rough?: number;
  /** How badly each side of the face is hurt (0 to 1): the eye swells shut, the cheek hangs. */
  hurtL?: number;
  hurtR?: number;
  lips?: LipTrack | null;
  /** Seconds into the recording, by the audio clock; below 0 just before it starts. */
  at?: number;
  /** Being tased: everything shakes and clenches. */
  shock?: boolean;
  /** Pepper spray: whatever else the face does, the eyes stay shut. */
  blind?: boolean;
};
/**
 * What a held expression does with itself (`k`: how much of it is showing). A face that arrives and then
 * stops is a mask: these breathe, shake, grind and heave, each in its own rhythm.
 */
function alive(o: Controls, mood: Mood, k: number, t: number, s = 9, other = false): void {
  if (k <= 0) return;
  const sin = Math.sin;
  const wave = (hz: number, at = 0) => sin(t * hz * 6.2832 + at);
  const shiver = (much: number) => {
    const m = much * k * (0.65 + 0.35 * wave(0.7));
    o.yaw += 0.02 * m * wave(9.3);
    o.roll += 0.014 * m * wave(8.1, 1);
    o.open += 0.05 * m * wave(10.7);
    o.gx += 0.06 * m * wave(7.3);
  };
  /** Chest going: in through the mouth, the head riding on it. */
  const pant = (hz: number, much: number) => {
    const b = wave(hz) * much * k;
    o.st += 0.014 * b;
    o.pitch -= 0.03 * b;
    o.open += 0.1 * Math.max(0, b);
  };
  /** A short burst once every `every` seconds, first at `at`, `len` long: 0 to 1 and back. */
  const now = (every: number, len: number, at = 0) => {
    const p = (((s - at) % every) + every) % every;
    return s < at || p > len ? 0 : sin((p / len) * Math.PI) ** 2;
  };
  /** Slowly to one side, wait, slowly to the other. */
  const scan = (hz: number, at = 0) => Math.tanh(3 * wave(hz, at));
  /** A swallow: lips shut, chin tucked, back up. */
  const gulp = (g: number) => {
    o.open -= k * 0.4 * g;
    o.pitch += k * 0.07 * g;
    o.st -= k * 0.03 * g;
    o.bl += k * 0.3 * g;
    o.br += k * 0.3 * g;
  };
  if (other) {
    if (mood === 'hostile') {
      // The stare does not breathe, blink or shake; the head tips, slowly.
      o.roll += k * 0.06 * wave(0.13);
      o.slant += k * 0.4 * now(3.4, 0.5, 1);
      return;
    }
    if (mood === 'calm') {
      // Whistling a tune under the breath.
      const w = Math.max(0, wave(0.11));
      o.pucker += k * 0.25 * w * wave(2.1);
      o.bl += k * 0.25 * w * Math.max(0, wave(1.05));
      return;
    }
    if (mood === 'drunk') {
      const h = now(2.9, 0.22, 1.2);
      o.st += k * 0.06 * h;
      o.pitch -= k * 0.12 * h;
      o.open += k * 0.25 * h;
    }
  }
  switch (mood) {
    case 'listening': {
      // Mm-hm. Mm-hm.
      const n = now(2.7, 0.42, 0.5) + 0.7 * now(2.7, 0.42, 0.95);
      o.pitch += k * 0.11 * n;
      o.bl += k * 0.35 * n;
      o.br += k * 0.35 * n;
      o.roll += k * 0.04 * scan(0.16);
      break;
    }
    case 'suspicious': {
      const w = scan(0.24);
      o.gx += k * 0.6 * w;
      o.yaw += k * 0.05 * w;
      o.el -= k * 0.12 * Math.max(0, w);
      o.er -= k * 0.12 * Math.max(0, -w);
      o.side += k * 0.3 * w;
      break;
    }
    case 'skeptical': {
      const w = now(2.8, 1.1, 0.5);
      o.br += k * 0.5 * w;
      o.roll += k * 0.07 * w;
      o.side += k * 0.35 * wave(0.36);
      o.pitch -= k * 0.04 * w;
      break;
    }
    case 'nervousLaugh': {
      // Ha ha. Ha. ...Gulp.
      const p = (s % 2.4) / 2.4;
      const run = clamp(p / 0.06) * clamp(1 - p / 0.6);
      const ha = Math.max(0, wave(5)) * run;
      o.open += k * (0.3 * ha - 0.18);
      o.st += k * 0.03 * ha;
      o.pitch -= k * 0.05 * ha;
      o.smile -= k * 0.7 * (1 - run);
      o.gx += k * 0.8 * (1 - run) * scan(0.9);
      gulp(now(2.4, 0.4, 1.7));
      break;
    }
    case 'caught': {
      // Nothing moves but the eyes: left, right, for a way out.
      o.gx += k * 0.95 * (s < 0.5 ? 0 : Math.tanh(5 * sin((s - 0.5) * 4.4)));
      gulp(now(2.6, 0.45, 1.5));
      shiver(0.25);
      break;
    }
    case 'scheming': {
      const w = Math.max(0, wave(2.4)) * now(2.6, 1.2, 0.4);
      o.bl += k * 0.9 * w;
      o.br += k * 0.9 * w;
      o.gx += k * 0.3 * scan(0.3);
      o.smile += k * 0.25 * (0.5 + 0.5 * wave(0.4));
      o.pitch += k * 0.03 * wave(0.4);
      break;
    }
    case 'bragging': {
      const w = now(1.9, 0.6, 0.3);
      o.pitch -= k * 0.07 * w;
      o.bl += k * 0.6 * w;
      o.br += k * 0.6 * w;
      o.roll += k * 0.07 * scan(0.27);
      o.st += k * 0.02 * w;
      break;
    }
    case 'bored': {
      // The lids go, the head goes after them, and a long breath out through loose lips.
      const p = (s % 4) / 4;
      const sink = p < 0.6 ? (p / 0.6) ** 2 : 1 - Math.min(1, (p - 0.6) / 0.06);
      const blow = now(4, 0.9, 2.6);
      o.el -= k * 0.25 * sink;
      o.er -= k * 0.25 * sink;
      o.roll += k * 0.08 * sink;
      o.puffL += k * 0.7 * blow;
      o.puffR += k * 0.7 * blow;
      o.pucker += k * 0.7 * blow;
      o.open += k * 0.1 * blow * (1 + wave(13));
      o.gx -= k * 1.1 * now(4, 1.3, 1);
      break;
    }
    case 'spacedOut':
      o.roll += k * 0.06 * wave(0.14);
      o.pitch += k * 0.05 * wave(0.1, 1);
      o.open += k * 0.1 * wave(0.18);
      o.cross += k * 0.3 * wave(0.12);
      break;
    case 'proud': {
      const w = 0.5 + 0.5 * wave(0.3);
      o.st += k * 0.025 * w;
      o.pitch -= k * 0.04 * w;
      o.puffL += k * 0.15 * w;
      o.puffR += k * 0.15 * w;
      o.pitch += k * 0.08 * now(3.2, 0.5, 0.9);
      break;
    }
    case 'jealous': {
      const w = now(2.3, 0.6, 0.7);
      o.gx -= k * 1.3 * w;
      o.slant += k * 0.6 * wave(1.3) * (1 - w);
      o.nose += k * 0.4 * w;
      o.roll += k * 0.03 * wave(0.4);
      break;
    }
    case 'gagging': {
      // It comes up, is held, goes back down.
      const h = now(1.5, 0.55, 0.15);
      o.pitch += k * (0.16 * h - 0.05);
      o.st += k * (0.05 * h - 0.02);
      o.puffL += k * 0.6 * h;
      o.puffR += k * 0.6 * h;
      o.open += k * 0.3 * now(1.5, 0.35, 0.45);
      o.white += k * 0.8 * h;
      o.el += k * 0.6 * h;
      o.er += k * 0.6 * h;
      shiver(0.4 * h);
      break;
    }
    case 'wincing': {
      // Can't look. Looks. Wishes they had not.
      const w = now(1.7, 0.55, 0.7);
      o.er += k * 0.35 * w;
      o.yaw += k * 0.09 * (1 - w);
      o.sq += k * 0.3 * (1 - w);
      o.clench += k * 0.2;
      o.st -= k * 0.02 * (1 - w);
      shiver(0.3);
      break;
    }
    case 'sulking': {
      const h = now(2.8, 0.5, 0.9);
      o.puffL += k * 0.4 * h;
      o.puffR += k * 0.4 * h;
      o.st += k * 0.03 * h;
      o.pitch -= k * 0.05 * h;
      o.gx += k * 1.1 * now(3.6, 0.6, 1.9);
      o.pucker += k * 0.15 * wave(0.5);
      break;
    }
    case 'begging': {
      const n = Math.max(0, wave(2.6));
      o.pitch += k * 0.06 * n;
      o.bl += k * 0.3 * n;
      o.br += k * 0.3 * n;
      o.roll += k * 0.06 * scan(0.35);
      shiver(0.4);
      break;
    }
    case 'stunned': {
      // The jaw goes on falling long after the news.
      const w = clamp((s - 0.4) / 2.2);
      o.open += k * 0.3 * w;
      o.yaw += k * 0.05 * wave(0.7) * w;
      o.pupil -= k * 0.12 * w;
      o.st += k * 0.03 * w;
      break;
    }
    case 'chokingUp': {
      // Lips pressed on it, chin going, eyes up so it does not spill.
      const w = 0.5 + 0.5 * wave(0.45);
      o.smile += k * (0.1 * wave(6.7) - 0.25 * w);
      o.slant += k * 0.25 * wave(5.3) * w;
      o.bl += k * 0.35 * w;
      o.br += k * 0.35 * w;
      gulp(now(2.5, 0.45, 1));
      o.st += k * 0.03 * now(2.5, 0.25, 1.7);
      break;
    }
    case 'fuming': {
      const w = clamp(s / 2.5);
      o.yaw += k * w * 0.016 * wave(12);
      o.puffL += k * (0.2 + 0.25 * wave(1.1));
      o.puffR += k * (0.2 + 0.25 * wave(1.1));
      o.nose += k * 0.35 * Math.max(0, wave(1.1));
      o.vein += k * 0.35 * wave(1.7);
      // One eye has started to twitch.
      o.er -= k * 0.35 * now(1.9, 0.12, 1) + k * 0.35 * now(1.9, 0.12, 1.16);
      o.st += k * w * 0.02 * wave(1.1);
      break;
    }
    case 'fakeCrying': {
      // Boo hoo... is it working?
      const peek = now(2.3, 0.75, 1.1);
      const boo = Math.max(0, wave(2.7)) * (1 - peek);
      o.open += k * (0.35 * boo - 0.35 * peek);
      o.pitch -= k * 0.06 * boo;
      o.st += k * 0.03 * boo;
      o.er += k * 0.95 * peek;
      o.br += k * 0.6 * peek;
      o.white += k * 0.6 * peek;
      break;
    }
    case 'whispering': {
      const w = scan(0.4);
      o.gx += k * (0.75 * w - 0.6);
      o.yaw += k * 0.07 * w;
      o.pitch += k * 0.03 * wave(0.8);
      break;
    }
    case 'shushing': {
      const w = now(1.7, 0.95, 0.15);
      o.pucker += k * 0.3 * w;
      o.lean += k * 0.1 * w;
      o.bl += k * 0.5 * w;
      o.br += k * 0.5 * w;
      o.st += k * 0.02 * w;
      o.gx += k * 0.7 * now(3.4, 0.5, 1.25);
      break;
    }
    case 'mockShock': {
      const w = now(1.8, 0.8, 0.5);
      o.bl += k * 0.4 * w;
      o.br += k * 0.4 * w;
      o.open += k * 0.18 * w;
      o.yaw += k * 0.06 * scan(0.6);
      o.gx += k * 0.8 * now(2.6, 0.35, 1.5);
      break;
    }
    case 'remembering': {
      // It was up here somewhere. No, here.
      const w = scan(0.32, 1.2);
      o.gx += k * 0.6 * (w - 0.6);
      o.yaw += k * 0.05 * w;
      o.side += k * 0.4 * wave(0.9);
      o.tl += k * 0.4 * w;
      o.tr -= k * 0.4 * w;
      break;
    }
    case 'lightbulb': {
      const w = Math.exp(-s * 2.2) * sin(s * 17);
      o.st += k * 0.05 * w;
      o.pitch += k * 0.07 * now(1.4, 0.35, 0.5);
      o.smile += k * 0.3 * clamp((s - 0.4) * 2);
      o.open -= k * 0.2 * clamp((s - 0.6) * 2);
      break;
    }
    case 'sniffling': {
      const n = now(2.2, 0.26, 0.6) + now(2.2, 0.32, 0.95);
      o.nose += k * 0.8 * n;
      o.pitch -= k * 0.08 * n;
      o.st += k * 0.03 * n;
      o.snot -= k * 0.55 * n;
      o.sq += k * 0.3 * n;
      o.smile += k * 0.08 * wave(5.9);
      break;
    }
    case 'starstruck': {
      const b = Math.abs(wave(1.9));
      o.st += k * 0.035 * b;
      o.pitch -= k * 0.04 * b;
      o.star += k * 0.18 * wave(1.9, 1);
      o.open += k * 0.12 * b;
      break;
    }
    case 'lovestruck': {
      const b = Math.max(0, wave(1.15)) ** 3 + 0.6 * Math.max(0, wave(1.15, -0.9)) ** 3;
      o.heart += k * 0.3 * b;
      o.roll += k * 0.08 * wave(0.22);
      o.st += k * 0.03 * now(3.4, 1.4, 0.8);
      o.pitch -= k * 0.05 * now(3.4, 1.4, 0.8);
      break;
    }
    case 'scoffing': {
      const p = now(2.4, 0.3, 0.12);
      o.puffL += k * 0.6 * p;
      o.puffR += k * 0.6 * p;
      o.open += k * 0.12 * now(2.4, 0.3, 0.3);
      o.pitch -= k * 0.1 * now(2.4, 0.7, 0.3);
      o.yaw += k * 0.08 * now(2.4, 0.9, 0.3);
      break;
    }
    case 'snarling': {
      const w = 0.5 + 0.5 * wave(0.9);
      o.sneer += k * 0.6 * w;
      o.nose += k * 0.3 * w;
      o.slant += k * 0.5 * wave(0.45);
      o.lean += k * 0.06 * w;
      o.yaw += k * 0.013 * wave(10);
      o.st += k * 0.02 * w;
      break;
    }
    case 'dreading': {
      // No, no, no, not the trunk.
      const w = 0.4 + 0.6 * Math.max(0, wave(0.24));
      o.yaw += k * 0.07 * w * wave(1.05);
      o.gx -= k * 0.4 * w * wave(1.05);
      shiver(0.35);
      gulp(now(3.1, 0.45, 1.4));
      break;
    }
    case 'hopeful': {
      const w = 0.5 + 0.5 * wave(0.4);
      o.smile += k * (0.5 * w - 0.15);
      o.bl += k * 0.3 * w;
      o.br += k * 0.3 * w;
      o.clench += k * 0.3 * w;
      o.pitch -= k * 0.03 * w;
      o.gx += k * 0.25 * scan(0.6);
      break;
    }
    case 'grateful': {
      const n = now(2.5, 0.8, 0.35);
      o.pitch += k * 0.13 * n;
      o.el -= k * 0.4 * n;
      o.er -= k * 0.4 * n;
      o.bl += k * 0.3 * n;
      o.br += k * 0.3 * n;
      break;
    }
    case 'bargaining': {
      // On the one hand, on the other.
      const w = scan(0.55);
      o.roll += k * 0.1 * w;
      o.bl += k * 0.4 * Math.max(0, w);
      o.br += k * 0.4 * Math.max(0, -w);
      o.slant += k * 0.4 * w;
      o.gx += k * 0.2 * w;
      break;
    }
    case 'stubborn': {
      const n = now(2.6, 0.8, 0.5);
      o.yaw += k * 0.09 * n * wave(2.6);
      o.pitch -= k * 0.03 * n;
      // One eye opens, to see whether anybody minds.
      o.er += k * 0.4 * now(3.9, 0.5, 2.2);
      o.puffL += k * 0.1 * wave(0.5);
      break;
    }
    case 'bitingBack': {
      // Holding, holding... it gets out through the nose.
      const p = (s % 2.1) / 2.1;
      const m = (p / 0.92) ** 2 * clamp((1 - p) / 0.08);
      const burst = now(2.1, 0.3, 1.95);
      o.puffL += k * (0.5 * m - 0.3 + 0.4 * burst);
      o.puffR += k * (0.5 * m - 0.3 + 0.4 * burst);
      o.yaw += k * 0.018 * m * wave(9);
      o.st += k * (0.05 * burst + 0.012 * m * wave(7));
      o.pitch += k * 0.12 * burst;
      o.blush += k * 0.3 * m;
      o.open += k * 0.16 * burst;
      break;
    }
    case 'resigned': {
      // One long breath, and it is all gone out of them.
      const w = now(4.2, 1.6, 0.2);
      o.st += k * (0.04 * w - 0.015);
      o.pitch += k * (0.06 - 0.12 * w);
      o.puffL += k * 0.4 * now(4.2, 0.9, 1.3);
      o.puffR += k * 0.4 * now(4.2, 0.9, 1.3);
      o.yaw += k * 0.05 * now(4.2, 1.2, 2.6) * wave(1.2);
      break;
    }
    case 'delirious':
      o.roll += k * 0.14 * wave(0.21);
      o.pitch += k * 0.09 * wave(0.27, 1);
      o.yaw += k * 0.09 * wave(0.17, 2);
      o.cross += k * 0.6 * wave(0.5);
      o.gx += k * 0.35 * wave(0.42);
      o.gy += k * 0.4 * wave(0.42, 1.57);
      o.smile += k * 0.35 * wave(0.37);
      o.slant += k * 0.5 * wave(0.3);
      break;
    case 'manic': {
      // Everything a size too quick.
      const jerk = Math.tanh(6 * wave(0.9)) * 0.5 + Math.tanh(6 * wave(1.43, 1)) * 0.5;
      o.yaw += k * 0.07 * jerk;
      o.roll += k * 0.06 * Math.tanh(6 * wave(0.7, 2));
      o.gx += k * 0.35 * jerk;
      o.er -= k * 0.5 * now(1.3, 0.11, 0.6) + k * 0.4 * now(1.3, 0.11, 0.8);
      o.smile += k * 0.25 * wave(1.7);
      o.pupil += k * 0.12 * wave(3.1);
      break;
    }
    case 'wailing': {
      // Waaaah, a great shuddering breath, waaaah.
      const p = (s % 2.6) / 2.6;
      const cry = clamp(p / 0.08) * clamp((0.7 - p) / 0.08) * (1 - 0.35 * (p / 0.68));
      const breath = p < 0.68 ? 0 : sin(((p - 0.68) / 0.32) * Math.PI);
      o.open += k * (0.12 * cry - 0.55 * (1 - cry) + 0.06 * cry * wave(5.4));
      o.pitch += k * (0.09 * (1 - cry) - 0.05 * cry);
      o.st += k * (0.03 * cry * wave(5.4) + 0.05 * breath * (0.5 + 0.5 * wave(3.1)));
      o.slant += k * 0.2 * wave(4.7);
      o.yaw += k * 0.02 * cry * wave(5.4);
      break;
    }
    case 'laughing':
    case 'amused': {
      // Ha-ha-ha-ha, running out of air, then a great gasp and off again.
      const m = k * (mood === 'laughing' ? 1 : 0.4);
      const p = (t % 2.05) / 2.05;
      const run = p < 0.74 ? (1 - 0.6 * (p / 0.74)) * Math.min(1, p / 0.07, (0.74 - p) / 0.07) : 0;
      const gasp = p < 0.74 ? 0 : sin(((p - 0.74) / 0.26) * Math.PI) ** 2;
      const ha = Math.max(0, wave(4.7)) ** 0.8 * run;
      o.open += m * (0.3 * ha - 0.24 * run + 0.22 * gasp);
      o.pitch += m * (0.12 * run * (0.4 - ha) + 0.1 * (1 - run) - 0.2 * gasp);
      o.st += m * (0.045 * ha - 0.025 * run + 0.05 * gasp);
      o.sq += m * 0.25 * ha;
      o.roll += m * 0.05 * wave(0.41);
      o.el += m * 0.35 * gasp;
      o.er += m * 0.35 * gasp;
      o.bl += m * (0.3 * ha + 0.4 * gasp);
      o.br += m * (0.3 * ha + 0.4 * gasp);
      break;
    }
    case 'furious':
    case 'hostile':
    case 'yelling':
    case 'irritated': {
      // Grinding the teeth, breathing through the nose, shaking with it.
      const m = k * (mood === 'furious' || mood === 'yelling' ? 1 : 0.5);
      const swell = 0.5 + 0.5 * wave(0.62);
      const grind = Math.max(0, wave(1.15)) ** 2;
      o.yaw += m * swell * 0.014 * wave(11);
      o.roll += m * swell * 0.009 * wave(9.4, 1);
      o.bl -= m * 0.3 * swell;
      o.br -= m * 0.3 * swell;
      o.nose += m * 0.3 * swell;
      o.puffL += m * 0.35 * swell;
      o.puffR += m * 0.35 * swell;
      o.slant += m * 0.55 * grind * wave(0.29);
      o.clench += m * 0.3 * grind;
      o.st += m * (0.014 * swell - 0.016 * grind);
      o.pitch += m * 0.045 * swell;
      break;
    }
    case 'terrified':
    case 'panicked':
      shiver(1);
      pant(mood === 'panicked' ? 2.3 : 1.7, 1.2);
      break;
    case 'trembling':
      shiver(1.3);
      break;
    case 'nervous':
      shiver(0.35);
      // Chewing it over.
      o.slant += k * 0.5 * Math.max(0, wave(0.45)) * wave(1.6);
      break;
    case 'frozen':
      shiver(0.3);
      break;
    case 'tearful':
    case 'devastated': {
      // A sob comes in hitches, then lets go.
      const p = (t % 2.6) / 2.6;
      const hitch = p < 0.32 ? Math.max(0, sin((p / 0.32) * 3 * Math.PI * 2)) : 0;
      const sag = p < 0.32 ? p / 0.32 : Math.exp(-(p - 0.32) * 5);
      o.pitch -= k * (0.07 * hitch + 0.06 * sag - 0.05);
      o.st += k * (0.035 * hitch + 0.015 * sag);
      o.open += k * 0.14 * hitch;
      o.smile += k * 0.12 * wave(6.3) * (0.4 + 0.6 * sag);
      o.slant += k * 0.2 * wave(5.1, 1);
      o.bl += k * 0.3 * sag;
      o.br += k * 0.3 * sag;
      break;
    }
    case 'drunk': {
      // The head is a boat; the lids sink and are hauled up again.
      o.roll += k * 0.1 * wave(0.23);
      o.pitch += k * 0.07 * wave(0.31, 1);
      o.yaw += k * 0.07 * wave(0.19, 2);
      const p = (t % 3.7) / 3.7;
      const sink = p < 0.85 ? (p / 0.85) ** 2 : 1 - (p - 0.85) / 0.15;
      o.el -= k * 0.3 * sink;
      o.er -= k * 0.22 * sink;
      o.bl += k * 0.5 * (1 - sink);
      o.pitch += k * 0.08 * sink;
      o.slant += k * 0.3 * wave(0.4);
      break;
    }
    case 'pain':
    case 'hurt': {
      // It comes in waves.
      const w = 0.5 + 0.5 * wave(0.68);
      o.sq += k * 0.35 * w;
      o.nose += k * 0.3 * w;
      o.el -= k * 0.2 * w;
      o.er -= k * 0.2 * w;
      o.st -= k * 0.03 * w;
      o.roll += k * 0.05 * wave(0.34);
      o.yaw += k * w * 0.012 * wave(10);
      pant(1.36, 0.9);
      break;
    }
    case 'exhausted':
    case 'relieved':
      pant(mood === 'exhausted' ? 0.55 : 0.4, 1.6);
      break;
    case 'smug':
    case 'sarcastic':
    case 'flirty': {
      // One brow, up and down again: you know what I mean.
      const w = Math.max(0, wave(0.36)) ** 3;
      o.bl += k * 0.75 * w;
      o.roll += k * 0.05 * w;
      o.pitch -= k * 0.035 * w;
      o.slant += k * 0.35 * w;
      break;
    }
    case 'confused':
    case 'pleading':
      o.roll += k * 0.07 * Math.tanh(2.5 * wave(0.3));
      break;
    case 'disbelief':
    case 'judgmental':
      o.yaw += k * 0.05 * wave(0.9) * Math.max(0, wave(0.23));
      // Up, down: the whole outfit is noted.
      if (mood === 'judgmental') o.gy -= k * 1.2 * now(3, 0.9, 0.8);
      else o.side += k * 0.4 * now(2.2, 0.7, 0.9);
      break;
    case 'guilty':
    case 'ashamed': {
      // A glance up to see whether they are still being looked at. They are.
      const up = now(2.7, 0.55, 0.9);
      o.gy += k * 0.95 * up;
      o.pitch -= k * 0.07 * up;
      o.bl += k * 0.4 * up;
      o.br += k * 0.4 * up;
      gulp(now(2.7, 0.4, 1.7));
      break;
    }
    case 'sheepish':
    case 'embarrassed': {
      const up = now(2.3, 0.6, 0.7);
      o.gy += k * 0.6 * up;
      o.smile += k * 0.35 * up;
      o.roll += k * 0.06 * scan(0.28);
      o.puffL += k * 0.2 * up;
      o.puffR += k * 0.2 * up;
      break;
    }
    case 'evasive':
    case 'sideeye': {
      // Away; a quick look back; away again.
      const back = now(2.2, 0.4, 1);
      o.gx += k * 1.15 * back;
      o.pucker += k * 0.3 * Math.max(0, wave(0.6));
      o.roll += k * 0.03 * wave(0.3);
      break;
    }
    case 'innocent': {
      const w = now(2, 0.9, 0.5);
      o.bl += k * 0.35 * w;
      o.br += k * 0.35 * w;
      o.roll += k * 0.05 * scan(0.25);
      o.pucker += k * 0.25 * w;
      o.pupil += k * 0.1 * w;
      break;
    }
    case 'forcedSmile': {
      // It slips, and is put back.
      const slip = now(2.4, 0.7, 1.1);
      o.smile -= k * 0.75 * slip;
      o.sq -= k * 0.1 * slip;
      o.wide += k * 0.12 * now(2.4, 0.3, 1.8);
      o.er -= k * 0.3 * now(2.4, 0.13, 0.7);
      break;
    }
    case 'disappointed':
    case 'resentful': {
      const h = now(3.2, 1.2, 0.5);
      o.st += k * 0.025 * h;
      o.pitch += k * (0.03 - 0.06 * h);
      o.yaw += k * 0.06 * now(3.2, 1, 1.9) * wave(1.3);
      if (mood === 'resentful') o.slant += k * 0.5 * now(1.6, 0.5, 0.4);
      break;
    }
    case 'offended': {
      const h = now(1.9, 0.6, 0.35);
      o.st += k * 0.035 * h;
      o.pitch -= k * 0.06 * h;
      o.open += k * 0.2 * h;
      o.bl += k * 0.3 * h;
      break;
    }
    case 'impressed':
    case 'alarmed': {
      const n = now(2, 0.5, 0.6);
      if (mood === 'impressed') o.pitch += k * 0.09 * n;
      else shiver(0.5);
      o.pucker += k * 0.15 * n;
      o.bl += k * 0.2 * n;
      o.br += k * 0.2 * n;
      break;
    }
    case 'disgusted': {
      const w = now(1.8, 0.6, 0.4);
      o.nose += k * 0.4 * w;
      o.sneer += k * 0.4 * w;
      o.tongue += k * 0.7 * w;
      o.open += k * 0.14 * w;
      o.yaw += k * 0.06 * w;
      break;
    }
    case 'goofy':
      o.cross += k * 0.7 * now(2.6, 1.1, 0.7);
      o.roll += k * 0.09 * wave(0.7);
      o.slant += k * 0.4 * wave(0.7, 1);
      break;
    case 'defiant': {
      const w = now(2.6, 0.6, 0.5);
      o.pitch -= k * 0.06 * w;
      o.sneer += k * 0.3 * w;
      o.slant += k * 0.4 * wave(0.5);
      break;
    }
    case 'eyeRoll':
    case 'deadpan':
      // The slowest blink in the county.
      o.el -= k * 0.5 * now(3.3, 0.9, 1.4);
      o.er -= k * 0.5 * now(3.3, 0.9, 1.4);
      break;
    default:
  }
}
export function createActor(seed: number, resting: Partial<Controls> = {}) {
  const rnd = random(seed * 7919 + 17);
  const near = (k: number) => (rnd() * 2 - 1) * k;
  const now = { ...REST },
    mid = { ...REST },
    v = Object.fromEntries(names.map((k) => [k, 0])) as Controls;
  let t = 0,
    mood: Mood = 'calm',
    under: Face = 'calm',
    want = aim('calm', resting),
    below = want,
    drift = 0,
    turnOver = 0,
    lookAt = 0,
    nextBlink = 0.8 + rnd() * 2,
    blinkFrom = -9,
    twice = false,
    slow = 1,
    /** No blinking before this. */
    stare = 0,
    shock = 0,
    zap = 0,
    /** How hard the last change of mood hit (0 to 1), and how long the face waited to begin it. */
    size = 0,
    wait = 0,
    was = want,
    wasBelow = below,
    lead: 1 | -1 = 1,
    saying: LipTrack | null = null,
    /** The mood before this one, how much of its fidget was showing, and how much of this one's is. */
    before: Mood = 'calm',
    held = 0,
    living = 0,
    talk = 0,
    lastAt = 0,
    /** Since this line's mouth took over from whatever it was doing. */
    into = 0,
    lastLips: LipTrack | null = null;
  /**
   * How much of the expression each part still shows. It arrives everywhere at once with the level, but
   * leaves in order: the eyes are done with it first and the mouth is the last to let go.
   */
  const shows = Object.fromEntries(names.map((k) => [k, 1])) as Controls;
  const showed = { ...shows };
  /** The voice's own push behind the face: up on the loud words, down between them. */
  let swell = 0;
  /** Which way each mood is worn, and what the last mood's clock said when it ended. */
  const worn: Partial<Record<Mood, boolean>> = {};
  const plain = !resting.open && !resting.clench && !resting.pucker;
  const otherWay = (m: Mood) => pin.other ?? (worn[m] ??= m === 'calm' ? plain && rnd() < 0.4 : rnd() < 0.5);
  let beforeFor = 0;
  /** How each way of talking is showing. */
  const manner = Object.fromEntries(MANNERS.map((m) => [m, 0])) as Record<Manner, number>;
  const glance = { x: 0, y: 0 };
  const beat = rnd() * 5;
  /** How much a drunk's sway shows under another face. */
  let swaying = 0;
  /** Still coming round from a tasing until then. */
  let dazed = 0;
  const snap = { pitch: 0, roll: 0, yaw: 0 };
  const snapV = { pitch: 0, roll: 0, yaw: 0 };
  /** Short pushes on top of the expression: a brow flash, a nod. */
  let hits: { from: number; len: number; c: Partial<Controls>; hurt?: boolean }[] = [];
  const push = (after: number, len: number, c: Partial<Controls>) => hits.push({ from: t + after, len, c });
  /** Winding up for a new face: a little of the opposite first, then past it, then into it. */
  function windUp() {
    const gap = (k: keyof Controls) => want[k] - now[k];
    size = clamp(
      (Math.abs(gap('bl') + gap('br')) * 0.5 +
        Math.abs(gap('tl') + gap('tr')) * 0.4 +
        Math.abs(gap('el') + gap('er')) +
        Math.abs(gap('smile')) * 0.7 +
        Math.abs(gap('open')) * 1.2) /
        2.2,
    );
    lead = rnd() < 0.5 ? 1 : -1;
    if (mood === 'calm') size *= 0.45; // calming down is a sigh, not a jump
    if (mood === 'out') {
      // The lights go out: one surprised look, eyes up, and then the lids and the jaw let go.
      wait = 0.16;
      push(0, 0.3, { el: 0.35, er: 0.35, bl: 0.7, br: 0.7, white: 0.8, gy: 0.9, st: 0.03 });
      return;
    }
    if (JUMPY.has(mood)) {
      wait = 0.085;
      push(-0.02, 0.17, { el: -0.95, er: -0.95, bl: -0.6, br: -0.6, sq: 0.7, st: -0.09, pitch: 0.12 });
      push(0.12, 0.3, { el: 0.16, er: 0.16, bl: 0.45, br: 0.45, st: 0.1, pitch: -0.1, open: 0.18 });
      // Nobody blinks away the thing that scared them.
      nextBlink = Math.max(nextBlink, (stare = t + 1.6));
      return;
    }
    wait = 0.05 * size;
    const back = (k: keyof Controls, most: number) => clamp(-0.45 * gap(k), -most, most);
    push(-0.01, 0.17, {
      bl: back('bl', 0.4),
      br: back('br', 0.4),
      smile: back('smile', 0.3),
      pitch: back('pitch', 0.1) + 0.05 * size,
      st: -0.055 * size,
    });
    push(0.13 + wait, 0.3, { st: 0.06 * size, bl: 0.22 * gap('bl'), br: 0.22 * gap('br') });
    // A big change is covered by a blink, as people do; a small one just slides.
    if (size > 0.3 && t - blinkFrom > 0.6) blinkFrom = t + 0.01;
    nextBlink = Math.max(nextBlink, t + 0.9);
  }
  const lip = { ...QUIET };
  /** The same mouth once the mood has had its say. */
  const said = { ...QUIET };
  /** The same expression, played another way: stronger here, lopsided there, sometimes mirrored. */
  function take(mood: Mood, flip: boolean) {
    const a = aim(mood, resting, otherWay(mood));
    if (mood === 'pain') Object.assign(a, HURTS[pin.hurt ?? Math.floor(rnd() * HURTS.length)]);
    if (mood === 'out') {
      if (rnd() < 0.5) Object.assign(a, { tongue: 1, open: 0.34 });
      return a;
    }
    const s = mood === 'calm' ? 1 : 0.88 + rnd() * 0.24;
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
      o.side *= -1;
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
    // Nobody with nothing to do keeps finding a new way to hold their head.
    const settled = mood === 'calm' ? 0.3 : 1;
    o.yaw += near(0.07) * settled;
    o.roll += near(0.055) * settled;
    o.sq += rnd() * 0.12 * loose;
    return o;
  }
  /** Who they are does not go away while they pull a face: a drunk is still drunk, a wreck still sweats. */
  function tint() {
    for (const k of ['bl', 'br', 'tl', 'tr', 'nose', 'sweat', 'tremble'] as const)
      want[k] += 0.22 * (below[k] - REST[k]);
    if (under !== 'drunk') return;
    want.drunk = below.drunk;
    want.blush = Math.max(want.blush, below.blush);
    want.el *= 0.78;
    want.er *= 0.7;
    want.slant += 0.4 * below.slant;
    want.roll += below.roll;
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
    c.st = 0.034 * k;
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
    talk += ((speaking || input.rough ? 1 : 0) - talk) * 0.02;
    swell += (talk * (0.55 * Math.min(1, lip.loud) - 0.16) - swell) * 0.025;
    if (input.mood !== mood || (input.under ?? 'calm') !== under || (t > drift && mood !== 'out')) {
      const fresh = input.mood !== mood;
      const mood0 = mood;
      mood = input.mood;
      under = input.under ?? 'calm';
      if (fresh) {
        flip = rnd() < 0.5;
        hits = hits.filter((h) => h.hurt && (mood !== 'out' || (h.from <= t && h.len < 1)));
        before = mood0;
        beforeFor = t - turnOver;
        held = living;
        living = 0;
        turnOver = t;
        was = want;
        wasBelow = below;
        // A faded one must not flare up again.
        Object.assign(showed, shows);
      }
      want = take(mood, flip);
      if (input.blind) Object.assign(want, { el: 0.04, er: 0.04, white: 0 });
      below = mood === under ? want : take(under, false);
      if (mood !== under && under !== 'calm' && mood !== 'out') tint();
      if (fresh) windUp();
      drift = t + (mood === 'calm' ? 3 + rnd() * 4 : 0.9 + rnd() * 1.5);
    }
    if (speaking) for (const b of input.lips!.beats) if (b.t > lastAt && b.t <= at) hit(0.45 + 0.75 * b.k);
    lastAt = speaking ? at : 0;
    if (mood !== 'out') {
      const line = input.lips && at < input.lips.n / 100 ? input.lips : null;
      if (line && line !== saying)
        push(0, 0.32, { pitch: -0.05, st: 0.03, bl: 0.3, br: 0.3 }); // a breath in
      else if (!line && saying) {
        // The point made: the chin settles, and as often as not a blink.
        push(0, 0.5, { pitch: 0.06, st: -0.02 });
        if (rnd() < 0.6 && t - blinkFrom > 1) blinkFrom = t + 0.08;
      }
      saying = line;
    }
    // Eyes flick, rest, flick back; they stay put more while making a point.
    if (t > lookAt) {
      const away = rnd() < (talk > 0.5 ? 0.2 : 0.28);
      // Watching somebody is a round trip: one of their eyes, the other, their mouth.
      const spot = Math.floor(rnd() * 3);
      glance.x = away ? near(0.75) : (spot - 1) * 0.13 + near(0.04);
      glance.y = away ? near(0.4) : (spot === 1 ? -0.17 : 0.04) + near(0.03);
      lookAt = t + (away ? 0.35 + rnd() * 0.7 : 0.35 + rnd() * 1.1);
      if (away && rnd() < 0.4 && t > Math.max(stare, blinkFrom + 1)) blinkFrom = t;
    }
    if (t > nextBlink && t > blinkFrom + 0.27 * slow) {
      blinkFrom = t;
      twice = !twice && rnd() < 0.18;
      const [often, slowly] = BLINKS[mood] ?? [1, 1];
      slow = slowly;
      nextBlink = t + (twice ? 0.3 * slow : (1.6 + rnd() * 3.4) / often);
    }
    const level = input.level ?? 1,
      still = mood === 'out' ? 0 : 1,
      look = input.look ?? 0;
    if (zap > 0.6 && !input.shock && mood !== 'out')
      if (t > dazed) {
        // The current stops and nobody is home yet: eyes crossed, tongue forgotten, one last twitch.
        dazed = t + 4;
        const c = {
          cross: 0.8,
          el: -0.35,
          er: -0.2,
          open: 0.3,
          tongue: 0.9,
          clench: -1,
          side: 0.5,
          roll: 0.12,
        };
        hits.push({ from: t + 0.1, len: 2.8, hurt: true, c });
        hits.push({ from: t + 1.7, len: 0.16, hurt: true, c: { yaw: 0.16, er: -0.8, slant: 1.2, st: 0.04 } });
      }
    shock += ((input.shock ? 1 : 0) - shock) * (input.shock ? 0.06 : 0.018);
    zap += ((input.shock ? 1 : 0) - zap) * (input.shock ? 0.08 : 0.02);
    for (const k of ['pitch', 'roll', 'yaw'] as const) {
      snapV[k] += (-SNAP[0] * SNAP[0] * snap[k] - 2 * SNAP[1] * SNAP[0] * snapV[k]) * STEP;
      snap[k] += snapV[k] * STEP;
    }
    const s = t - turnOver;
    for (const k of names) {
      // One side of the face is always a hair ahead of the other.
      const side =
        k === 'bl' || k === 'el' || k === 'tl' ? 1 : k === 'br' || k === 'er' || k === 'tr' ? -1 : 0;
      const go = s > wait + (LATE[k] ?? LATER) + (side === -lead ? 0.028 : 0) + (k === 'gone' ? 0.3 : 0);
      const [w0, b0] = go ? [want, below] : [was, wasBelow];
      if (level >= shows[k]) shows[k] = level;
      else shows[k] += (level - shows[k]) * (STEP / (LINGER[k] ?? 0.13));
      const push = SWELLS.has(k) ? 1 + swell : 1;
      let to = b0[k] + (w0[k] - b0[k]) * (go ? shows[k] : showed[k]) * push;
      if (k === 'gx')
        to = clamp(to + (look * 0.9 + glance.x) * still * (Math.abs(want.gx) > 0.5 ? 0.3 : 1), -1.1, 1.1);
      if (k === 'gy')
        to = clamp(
          to + ((input.lookY ?? 0) * 0.9 + glance.y) * still * (Math.abs(want.gy) > 0.5 ? 0.3 : 1),
          -1.1,
          1.1,
        );
      if (mood === 'eyeRoll' && s < 0.85) {
        // All the way round the top, not straight to it.
        if (k === 'gx') to = -Math.cos((Math.PI * s) / 0.85) * lead;
        if (k === 'gy') to = Math.sin((Math.PI * s) / 0.85) * 1.1;
      }
      // The head goes a little way after the eyes, and the chin dips on the way over.
      if (k === 'yaw') to += (mood === 'calm' && !saying ? 0.02 : 0.11) * glance.x * still;
      if (k === 'pitch') to += (0.035 * Math.abs(glance.x) - 0.07 * glance.y) * still;
      const l = input.hurtL ?? 0,
        r = input.hurtR ?? 0;
      if (still && (l || r)) {
        if (k === 'el') to *= 1 - 0.75 * l;
        else if (k === 'er') to *= 1 - 0.75 * r;
        else if (k === 'bl') to -= 0.5 * l;
        else if (k === 'br') to -= 0.5 * r;
        else if (k === 'puffL') to += 0.6 * l;
        else if (k === 'puffR') to += 0.6 * r;
        else if (k === 'slant') to += 0.9 * (r - l); // the hurt corner hangs
      }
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
      const o: ActorFrame = { ...now, lip: said, shake: shock, t, talk };
      const at = input.at ?? 0;
      const L = input.lips;
      const on = !!L && mood !== 'out' && at > -LEAD && at < L.n / 100;
      if (L !== lastLips) into = 0;
      lastLips = L ?? null;
      into += dt;
      // A line that starts with no warning (or has just been worked out) is joined over a few pictures.
      const join = at <= 0 ? 1 : 1 - Math.exp(-dt * (30 + 900 * Math.max(0, into - 0.05)));
      const rough = mood === 'out' ? 0 : (input.rough ?? 0);
      const guess: Partial<Mouth> = { jaw: 0.75 * rough, open: 0.85 * rough, loud: rough };
      // The mouth is in place for the first sound before it is heard, not on it.
      const ready = clamp((at + LEAD) / LEAD);
      for (const k of Object.keys(QUIET) as (keyof Mouth)[]) {
        const to = on ? readLip(L![k], Math.max(0, at)) * ready * ready * (3 - 2 * ready) : 0;
        // The track is already smooth and already on time: only the end of a cut-off line needs easing.
        if (on) lip[k] += (to - lip[k]) * join;
        else if (rough) lip[k] += ((guess[k] ?? 0) - lip[k]) * (1 - Math.exp(-dt * 40));
        else lip[k] *= Math.exp(-dt * 18);
      }
      Object.assign(said, lip);
      const how = mannerOf(mood) ?? mannerOf(under);
      for (const m of MANNERS) {
        const to = m === how && mood !== 'out' ? clamp(mannerOf(mood) ? (input.level ?? 1) * 1.2 : 0.6) : 0;
        manner[m] += (to - manner[m]) * (1 - Math.exp(-dt * 9));
        if (manner[m] > 0.02) sayAs(said, o, m, manner[m] * talk, t);
      }
      // Eyes turned aside show their whites: that is how anybody can tell where they are looking.
      const aside = mood === 'out' ? 0 : clamp((Math.hypot(o.gx, o.gy) - 0.22) / 0.4);
      o.white = Math.max(o.white, 0.8 * aside * aside * (3 - 2 * aside));
      // A blink: quick down, shut for a moment, slower up. Slower altogether when drunk or worn out.
      const b = (t - blinkFrom) / slow;
      const k =
        mood === 'out' || b < 0 || b > 0.27
          ? 0
          : b < 0.06
            ? Math.sin((b / 0.06) * (Math.PI / 2)) ** 2
            : b < 0.09
              ? 1
              : Math.cos(((b - 0.09) / 0.18) * (Math.PI / 2)) ** 2;
      o.el *= 1 - k;
      o.er *= 1 - k;
      o.bl -= 0.18 * k;
      o.br -= 0.18 * k;
      o.st -= 0.008 * k;
      o.pitch += snap.pitch;
      o.roll += snap.roll;
      o.yaw += snap.yaw;
      // The dead and the unconscious are quite still.
      if (mood === 'out') return o;
      // Never quite still, never in a loop.
      o.yaw +=
        0.016 * Math.sin(t * 0.83 + seed) + 0.006 * Math.sin(t * 1.71) + 0.02 * talk * Math.sin(t * 2.63);
      o.pitch += 0.011 * Math.sin(t * 1.13 + seed) + 0.012 * talk * Math.sin(t * 3.37) - 0.035 * lip.jaw;
      o.roll += 0.012 * Math.sin(t * 0.67 + 2 * seed) + 0.016 * talk * Math.sin(t * 1.93);
      o.st += 0.004 * Math.sin(t * 1.9);
      const tr = o.tremble;
      o.smile += tr * 0.12 * Math.sin(t * 31) * Math.sin(t * 5.1);
      o.yaw += tr * 0.008 * Math.sin(t * 37);
      // The old mood's fidget dies away as the new one's starts, so neither is cut off mid-shake.
      const s = t - turnOver;
      alive(o, before, held * clamp(1 - s / 0.22), t + beat, beforeFor + s, otherWay(before));
      living = (input.level ?? 1) * clamp((s - 0.22) * 3);
      alive(o, mood, living, t + beat, s, otherWay(mood));
      swaying += ((under === 'drunk' && mood !== 'drunk' ? 0.6 : 0) - swaying) * (1 - Math.exp(-dt * 5));
      if (swaying > 0.01) alive(o, 'drunk', swaying, t + beat, t);
      if (shock > 0.01) {
        o.roll += shock * 0.04 * Math.sin(t * 95);
        o.yaw += shock * 0.035 * Math.sin(t * 81 + 1);
        o.clench = Math.max(o.clench, shock * 0.7);
        o.gx += shock * 0.3 * Math.sin(t * 53);
      }
      if (zap > 0.01) {
        // 50,000 volts: each eye flutters on its own, the teeth rattle, the cheeks buzz.
        o.el += (0.72 + 0.6 * Math.sin(t * 43) - o.el) * zap * 0.85;
        o.er += (0.72 + 0.6 * Math.sin(t * 37 + 2) - o.er) * zap * 0.85;
        o.white = Math.max(o.white, zap);
        o.pupil += (0.5 - o.pupil) * zap;
        o.bl += zap * (0.9 + 0.5 * Math.sin(t * 41 + 1));
        o.br += zap * (0.9 + 0.5 * Math.sin(t * 33));
        o.open += (0.24 + 0.24 * Math.sin(t * 71) - 0.6 * o.open) * zap;
        o.clench = Math.max(o.clench, zap);
        o.smile += (-0.25 - o.smile) * zap * 0.8;
        o.wide += 0.3 * zap;
        o.slant += zap * 0.6 * Math.sin(t * 29);
        o.puffL += zap * 0.4 * Math.sin(t * 67);
        o.puffR -= zap * 0.4 * Math.sin(t * 67);
        o.st += zap * 0.035 * Math.sin(t * 58);
        o.pitch -= 0.12 * zap;
      }
      return o;
    },
    /**
     * Hit just now, pushed along (`x` to their left, `z` forward): the head snaps that way and swings
     * back, the face screws up and squashes, and then the eyes come up wide: what was THAT?
     */
    flinch(k: number, x = 0, z = -1) {
      snapV.pitch += 5 * k * z;
      snapV.roll -= 5 * k * x;
      snapV.yaw += 3.2 * k * (x || (rnd() < 0.5 ? 0.6 : -0.6));
      v.st -= 2.1 * k;
      for (const [from, len, all] of KNOCKS[pin.flinch ?? Math.floor(rnd() * KNOCKS.length)]!) {
        const c: Partial<Controls> = {};
        for (const q of Object.keys(all) as (keyof Controls)[]) c[q] = all[q]! * k;
        hits.push({ from: t + from, len, hurt: true, c });
      }
      nextBlink = Math.max(nextBlink, (stare = t + 0.9));
      shock = Math.max(shock, Math.min(1, 0.7 * k));
    },
    /** A new call, or the replay wound back: whatever was done to them has not happened. */
    forget() {
      hits = [];
      dazed = shock = zap = swaying = held = 0;
      for (const k of ['pitch', 'roll', 'yaw'] as const) snap[k] = snapV[k] = 0;
    },
    /** Which way the last change turned (for tests). */
    get since() {
      return t - turnOver;
    },
  };
}
export type Actor = ReturnType<typeof createActor>;
