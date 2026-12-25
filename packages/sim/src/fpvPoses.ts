import { add, ix, over, type Angles } from './moveKit';
import { pose, POSES } from './skeleton';
import { pullAt } from './fpvNetActs';

/**
 * How somebody runs from a drone (made for the drone call, any runner can use them): bag swinging,
 * neck pulled in, a look back over the shoulder, arms over the head and folded nearly double when it comes past,
 * a swing with the bag, down behind a car, and bent over with nothing left.
 */
export type FpvMode =
  | 'run'
  | 'look'
  | 'duck'
  | 'swat'
  | 'hide'
  | 'help'
  | 'tangle'
  | 'netrun'
  | 'peel'
  | 'hood'
  | 'fallen'
  | 'spent'
  | PairMode;
/** What two of them do together: pull the other one up, hold on to each other, stand like shop dummies, hide
 * behind the other one, and tiptoe off as if nothing happened. */
type PairMode = 'tug' | 'hug' | 'statue' | 'shield' | 'sneak';

const { sin, abs } = Math;
const crouched = (b: number): Angles => ({
  hipsY: 0.97 - 0.97 * (1 - Math.cos(b / 2)) + 0.07 * b,
  hipLx: -b / 2,
  kneeL: b,
  hipRx: -b / 2,
  kneeR: b,
});
const RUN = pose({ spineX: 0.34, headX: -0.12, elR: -1.35, elL: -1.3, shRz: -0.16, shLz: 0.16 });
const LOOK = over(RUN, { spineX: 0.24, shRz: -0.5, elR: -1.0 });
const DUCK = pose({ ...crouched(0.75), hipsRX: 0.3, spineX: 0.72, headX: 0.42, shLx: -2.05, shLz: 0.42, elL: -1.75, shRx: -2.05, shRz: -0.42, elR: -1.75 }); // prettier-ignore
const DIVE = pose({ ...crouched(1.15), hipsRX: 0.42, spineX: 0.8, headX: 0.3, shLx: -1.5, shLz: 0.75, elL: -0.7, shRx: -2.2, shRz: -0.35, elR: -1.7 }); // prettier-ignore
const WIND = pose({ ...crouched(0.35), spineX: -0.12, spineY: -0.55, headX: -0.35, shRx: -2.5, shRz: -0.55, elR: -1.0, hipRx: 0.14 }); // prettier-ignore
const SWING = pose({ ...crouched(0.3), spineX: 0.38, spineY: 0.6, headX: -0.25, shRx: -1.25, shRz: 0.35, elR: -0.15, hipLx: -0.35 }); // prettier-ignore
const HIDE = pose({ hipsY: 0.42, hipsRX: 0.35, spineX: 0.4, headX: -0.25, shLx: -1.55, shLz: 0.3, elL: -1.9, shRx: -1.55, shRz: -0.3, elR: -1.9, hipLx: -1.75, kneeL: 2.0, hipRx: -1.6, kneeR: 1.9 }); // prettier-ignore
const SPENT = pose({ ...crouched(0.5), hipsRX: 0.4, spineX: 0.5, headX: -0.4, shLx: -1.0, shLz: 0.12, elL: -0.25, shRx: -1.0, shRz: -0.12, elR: -0.25 }); // prettier-ignore

/** How many different ways there are of doing it. The caller picks, never the same one twice running. */
export const VARIANTS = { run: 7, duck: 8, swat: 5, hide: 3, statue: 4, help: 4 } as const satisfies Partial<
  Record<FpvMode, number>
>;

// Ways to run. 1: both arms waving overhead. 2: the bag held over the head like an umbrella. 3: bent right over with
// the arms trailing behind. 4: hands clamped over the ears.
const FLAIL = pose({ spineX: 0.12, headX: 0.1, shLx: -2.65, shLz: 0.45, elL: -0.5, shRx: -2.65, shRz: -0.45, elR: -0.5 }); // prettier-ignore
const UMBRELLA = pose({
  spineX: 0.3,
  headX: 0.12,
  shRx: -2.55,
  shRz: -0.12,
  elR: -0.75,
  elL: -1.3,
  shLz: 0.16,
});
const TRAIL = pose({ spineX: 0.85, headX: -0.55, shLx: 0.75, shLz: 0.3, elL: -0.12, shRx: 0.75, shRz: -0.3, elR: -0.12 }); // prettier-ignore
const EARS = pose({ spineX: 0.38, headX: 0.22, shLx: -1.55, shLz: 0.75, elL: -2.3, shRx: -1.55, shRz: -0.75, elR: -2.3 }); // prettier-ignore

// Ways to duck. 1: down low with an arm out. 2: onto one knee under the bag. 3: over backward, limbo, arms wide.
// 4: a flinch to one side with an elbow up.
const KNEE = pose({ hipsY: 0.5, spineX: 0.55, headX: 0.45, hipLx: -1.45, kneeL: 1.5, hipRx: 0.05, kneeR: 1.5, shRx: -2.45, shRz: 0.1, elR: -1.1, shLx: -1.9, shLz: 0.3, elL: -2 }); // prettier-ignore
const LIMBO = pose({ ...crouched(1.0), spineX: -0.75, headX: -0.25, shLx: -0.5, shLz: 1.25, elL: -0.35, shRx: -0.5, shRz: -1.25, elR: -0.35 }); // prettier-ignore
const FLINCH = pose({ ...crouched(0.6), spineX: 0.4, spineY: 0.7, headX: 0.3, headY: 0.5, shRx: -1.75, shRz: -0.5, elR: -2.1, shLx: 0.35, shLz: 0.7, elL: -0.6 }); // prettier-ignore

// Ways to hit back. 1: both hands slapping overhead. 2: a high kick. 3: the bag straight down from above.
// 4: one hand over the eyes, the other pushing it away.
const SLAP_L = pose({ ...crouched(0.2), headX: -0.3, shLx: -2.8, shLz: 0.2, elL: -0.3, shRx: -1.9, shRz: -0.4, elR: -1.4 }); // prettier-ignore
const SLAP_R = pose({ ...crouched(0.2), headX: -0.3, shRx: -2.8, shRz: -0.2, elR: -0.3, shLx: -1.9, shLz: 0.4, elL: -1.4 }); // prettier-ignore
const CHAMBER = pose({ ...crouched(0.3), spineX: 0.1, hipRx: -1.5, kneeR: 1.8, shLx: -0.9, shLz: 0.5, elL: -1.5, shRx: -0.5, shRz: -0.7, elR: -1.2 }); // prettier-ignore
const KICK = pose({ hipsY: 0.95, spineX: -0.42, headX: 0.1, hipLx: 0.1, kneeL: 0.15, hipRx: -1.85, kneeR: 0.12, shLx: -0.4, shLz: 1.1, elL: -0.4, shRx: 0.5, shRz: -0.9, elR: -0.4 }); // prettier-ignore
const RAISED = pose({ spineX: -0.22, headX: -0.4, shLx: -2.9, shLz: -0.1, elL: -0.7, shRx: -2.9, shRz: 0.1, elR: -0.7 }); // prettier-ignore
const SLAM = pose({ ...crouched(0.6), hipsRX: 0.2, spineX: 0.75, headX: -0.3, shLx: -1.2, shLz: -0.12, elL: -0.15, shRx: -1.2, shRz: 0.12, elR: -0.15 }); // prettier-ignore
const FEND = pose({ ...crouched(0.35), spineX: -0.15, headX: 0.25, headY: -0.45, shLx: -1.9, shLz: -0.35, elL: -2, shRx: -1.6, shRz: -0.1, elR: -0.2 }); // prettier-ignore

// Ways to hide. 1: flat to it, peeking out. 2: curled right up with the arms over the head.
const PEEK = over(HIDE, { hipsY: 0.55, spineX: 0.15, spineY: 0.35, headX: -0.1, hipLx: -1.5, kneeL: 1.75, hipRx: -1.35, kneeR: 1.6, shLx: -0.9, elL: -1.4 }); // prettier-ignore
const BALL = over(HIDE, { hipsY: 0.38, spineX: 0.8, headX: 0.55, shLx: -2.2, shLz: 0.35, elL: -2, shRx: -2.2, shRz: -0.35, elR: -2 }); // prettier-ignore

// Pulling a net off somebody on the ground: down with both hands, and lean back.
const REACH = pose({ ...crouched(0.95), hipsRX: 0.35, spineX: 0.8, headX: -0.3, shLx: -1.3, shLz: 0.12, elL: -0.2, shRx: -1.3, shRz: -0.12, elR: -0.2 }); // prettier-ignore
const HAUL = pose({ ...crouched(0.8), spineX: 0.1, headX: 0.15, shLx: -1.15, shLz: 0.25, elL: -1.2, shRx: -1.15, shRz: -0.25, elR: -1.2 }); // prettier-ignore

// The other ways to get somebody out of it: run round them with an end of it, walk off backward with their ankles, and
// one foot on them.
const UNWIND = pose({ spineX: 0.25, spineY: 0.5, headX: 0.1, headY: 0.55, shLx: -1.0, shLz: 0.95, elL: -0.25, shRx: -1.35, shRz: 0.35, elR: -0.7 }); // prettier-ignore
const ANKLES = pose({ ...crouched(0.7), spineX: -0.12, headX: 0.3, shLx: -0.75, shLz: 0.08, elL: -0.45, shRx: -0.75, shRz: -0.08, elR: -0.45 }); // prettier-ignore
const BOOT_ON = pose({ ...crouched(0.25), spineX: 0.55, headX: -0.1, hipRx: -1.15, kneeR: 0.95, shLx: -1.0, shLz: 0.1, elL: -0.15, shRx: -1.0, shRz: -0.1, elR: -0.15 }); // prettier-ignore
const BOOT_UP = over(BOOT_ON, { spineX: -0.3, headX: -0.25, shLx: -1.75, elL: -0.9, shRx: -1.75, elR: -0.9 });
// Inside one: both hands out against it with the knees together, and blind under it, feeling about.
const TANGLE = pose({ ...crouched(0.45), spineX: 0.15, headX: -0.15, shLx: -1.6, shLz: 0.75, elL: -0.7, shRx: -1.6, shRz: -0.75, elR: -0.7 }); // prettier-ignore
const HOOD = pose({ ...crouched(0.25), spineX: -0.08, headX: -0.2, shLx: -1.5, shLz: 0.25, elL: -0.15, shRx: -1.5, shRz: -0.25, elR: -0.15 }); // prettier-ignore

// Running on in one, and getting out of it: both hands to the edge at the waist, up over the head, and away behind.
const NETRUN = pose({ spineX: 0.32, headX: -0.1, shLx: -1.45, shLz: 0.6, elL: -1.0, shRx: -1.45, shRz: -0.6, elR: -1.0 }); // prettier-ignore
const EDGE = pose({ spineX: 0.42, headX: 0.25, shLx: -0.35, shLz: 0.12, elL: -0.75, shRx: -0.35, shRz: -0.12, elR: -0.75 }); // prettier-ignore
const OVERHEAD = pose({ spineX: 0.05, headX: 0.3, shLx: -2.85, shLz: 0.3, elL: -0.35, shRx: -2.85, shRz: -0.3, elR: -0.35 }); // prettier-ignore
const BEHIND_HEAD = pose({ spineX: 0.38, headX: 0.35, shLx: -3.1, shLz: 0.5, elL: -1.5, shRx: -3.1, shRz: -0.5, elR: -1.5 }); // prettier-ignore

// 5: elbows out and flapping. 6: a hand over the eyes and the other one feeling the way.
const CHICKEN = pose({ spineX: 0.42, headX: -0.3, shLx: -0.35, shLz: 1.15, elL: -2.2, shRx: -0.35, shRz: -1.15, elR: -2.2 }); // prettier-ignore
const BLIND = pose({ spineX: 0.05, headX: 0.25, shLx: -1.95, shLz: -0.3, elL: -2.05, shRx: -1.6, shRz: -0.15, elR: -0.1 }); // prettier-ignore

/** Ducks that need more than a pose: right round with the arms out, and hopping on one leg. */
export const SPIN = 5;
export const HOP = 6;
const TWIRL = pose({ ...crouched(0.3), spineX: -0.1, headX: -0.35, shLx: -0.3, shLz: 1.5, elL: -0.15, shRx: -0.3, shRz: -1.5, elR: -0.15 }); // prettier-ignore
const HOPPING = pose({ ...crouched(0.35), spineX: 0.2, headX: 0.1, hipRx: -1.6, kneeR: 1.7, shLx: -2.5, shLz: 0.35, elL: -1.9, shRx: -2.5, shRz: -0.35, elR: -1.9 }); // prettier-ignore
/** 7: nearly sitting, both hands up and shaking. */
const NOPE = pose({ ...crouched(1.25), spineX: 0.15, headX: 0.35, headY: 0.4, shLx: -1.7, shLz: 0.55, elL: -1.0, shRx: -1.7, shRz: -0.55, elR: -1.0 }); // prettier-ignore

// Shop dummies: hand on hip and one out, a wave, a stroll that stopped, and arms straight out.
const STATUES = [
  pose({ spineX: -0.05, headY: 0.35, shLx: -0.2, shLz: 0.75, elL: -1.75, shRx: -0.7, shRz: -0.5, elR: -0.7 }),
  pose({ spineX: -0.06, headY: -0.3, shRx: -2.5, shRz: -0.45, elR: -0.7, shLx: 0.1, shLz: 0.18, elL: -0.3 }),
  pose({ hipLx: -0.45, kneeL: 0.25, hipRx: 0.35, kneeR: 0.3, hipsY: 0.92, shRx: -0.75, elR: -0.9, shLx: 0.5, elL: -0.7 }), // prettier-ignore
  pose({ headX: -0.1, shLx: -0.1, shLz: 1.4, elL: -0.05, shRx: -0.1, shRz: -1.4, elR: -0.05 }),
] as const;
const HUG = pose({ ...crouched(0.45), spineX: 0.12, headX: 0.15, headY: 0.5, shLx: -1.35, shLz: 0.05, elL: -1.15, shRx: -1.35, shRz: -0.05, elR: -1.15 }); // prettier-ignore
const BEHIND = pose({ ...crouched(0.85), spineX: 0.2, headX: 0.05, headY: 0.35, shLx: -1.5, shLz: 0.15, elL: -0.75, shRx: -1.5, shRz: -0.15, elR: -0.75 }); // prettier-ignore
const TIPTOE = pose({ ...crouched(0.5), spineX: 0.35, headX: -0.25, shLx: -0.95, shLz: 0.2, elL: -1.6, shRx: -0.95, shRz: -0.2, elR: -1.6 }); // prettier-ignore

const RUNS = [RUN, FLAIL, UMBRELLA, TRAIL, EARS, CHICKEN, BLIND];
const DUCKS = [DUCK, DIVE, KNEE, LIMBO, FLINCH, TWIRL, HOPPING, NOPE];
const HIDES = [HIDE, PEEK, BALL];
/** Wind up, land it at 0.45 s, and what the arm does after. */
const SWATS = [[WIND, SWING, WIND], [SLAP_R, SLAP_L, SLAP_R], [CHAMBER, KICK, CHAMBER], [RAISED, SLAM, RAISED], [FEND, over(FEND, { elR: -1.5, spineX: -0.3 }), FEND]] as const; // prettier-ignore

const mix = (a: readonly number[], b: readonly number[], k: number): number[] =>
  a.map((v, i) => v + (b[i]! - v) * Math.min(1, Math.max(0, k)));

/** Out against the net, shaking there, and snapped back (0 in, 1 out), once a turn. */
const punch = (turn: number): number => {
  const u = turn % 1;
  return u < 0.2 ? u / 0.2 : u < 0.65 ? 1 : Math.max(0, 1 - (u - 0.65) / 0.12);
};

/**
 * The pose for `mode`, `t` seconds in. `clock` runs on, for what never stops moving. `up` and `side`: where the
 * drone is, from their eyes. `bag`: there is still something to hold on to.
 */
export function fpvPose(
  mode: FpvMode,
  t: number,
  clock: number,
  at: { up: number; side: number; bag: boolean; panic: number; v?: number },
): number[] {
  const v = at.v ?? 0;
  const o = shape(mode, t, clock, at);
  // The bag swings out wide from the hand that has it: that arm hangs straighter than the other.
  if (at.bag && (mode === 'look' || (mode === 'run' && v === 0))) {
    o[ix('elR')] = -0.55;
    o[ix('shRz')] = -0.42;
  }
  return o;
}

function shape(
  mode: FpvMode,
  t: number,
  clock: number,
  { up, side, panic, v = 0 }: { up: number; side: number; panic: number; v?: number },
): number[] {
  switch (mode) {
    case 'run': {
      const o = RUNS[v]!.slice();
      if (v === 1) {
        add(o, 'shLx', 0.45 * sin(clock * 10));
        add(o, 'shRx', 0.45 * sin(clock * 10 + 2.2));
        add(o, 'shLz', 0.25 * sin(clock * 7));
        add(o, 'shRz', 0.25 * sin(clock * 7.7));
      } else if (v === 3) {
        add(o, 'shLz', 0.2 * sin(clock * 9));
        add(o, 'shRz', 0.2 * sin(clock * 9));
      }
      if (v === 5) {
        const flap = 0.4 * sin(clock * 15);
        add(o, 'shLz', flap);
        add(o, 'shRz', -flap);
      } else if (v === 6) {
        add(o, 'shRz', 0.5 * sin(clock * 4.5));
        add(o, 'spineY', 0.25 * sin(clock * 3));
      }
      // Shoulders up, head going from side to side to find where the noise is.
      add(o, 'headY', 0.4 * sin(clock * 2.1) + 0.12 * sin(clock * 5.3));
      add(o, 'spineX', 0.08 * panic + 0.05 * sin(clock * 1.3));
      add(o, 'spineY', 0.1 * sin(clock * 1.7));
      return o;
    }
    case 'look': {
      const o = LOOK.slice();
      const s = side || 1;
      add(o, 'headY', Math.max(-1, Math.min(1, s)) * 0.95);
      add(o, 'spineY', Math.max(-1, Math.min(1, s)) * 0.45);
      add(o, 'headX', -Math.max(0, Math.min(0.5, up)) * 0.6);
      return o;
    }
    case 'duck': {
      const o = mix(DUCK, DUCKS[v]!, v ? t / 0.16 : 0);
      if (v === 3) {
        // Arms going round to stay up.
        add(o, 'shLx', 0.5 * sin(clock * 12));
        add(o, 'shRx', 0.5 * sin(clock * 12 + 1.6));
        return o;
      }
      if (v === SPIN) return o;
      if (v === HOP) {
        const up = abs(sin(clock * 9));
        add(o, 'hipsY', 0.07 * up);
        add(o, 'spineX', 0.12 * sin(clock * 9));
        return o;
      }
      if (v === 7) {
        add(o, 'shLz', 0.3 * sin(clock * 20));
        add(o, 'shRz', 0.3 * sin(clock * 20));
        add(o, 'headY', 0.45 * sin(clock * 11));
        return o;
      }
      // Comes up for a peek and goes straight back down.
      const peek = Math.max(0, sin((t - 0.55) * 5)) * (t > 0.55 ? 0.16 : 0);
      add(o, 'spineX', -peek + 0.05 * sin(clock * 17));
      add(o, 'headX', -peek);
      return o;
    }
    case 'swat': {
      // Back, round, and a second, worse one the other way.
      const [wind, hit, after] = SWATS[v]!;
      const o = t < 0.35 ? mix(LOOK, wind, t / 0.2) : t < 0.7 ? mix(wind, hit, (t - 0.35) / 0.12) : mix(hit, after, (t - 0.7) / 0.3); // prettier-ignore
      if (v === 1) add(o, 'spineY', 0.35 * sin(clock * 16));
      add(o, 'headX', -Math.max(0, Math.min(0.7, up)) * 0.5);
      return o;
    }
    case 'hide': {
      const o = HIDES[v]!.slice();
      add(o, 'headY', Math.max(-0.7, Math.min(0.7, side)) * 0.6 + 0.12 * sin(clock * 3.4));
      add(o, 'spineX', 0.05 * abs(sin(clock * 2.9)));
      add(o, 'shLx', 0.05 * sin(clock * 21));
      add(o, 'shRx', 0.05 * sin(clock * 19));
      return o;
    }
    case 'statue': {
      const o = mix(RUN, STATUES[v]!, t / 0.12);
      // Not a muscle. Well, one: the head follows it a little, and the knees go.
      if (t > 0.5) add(o, 'headY', Math.max(-0.5, Math.min(0.5, side)) * Math.min(1, (t - 0.5) * 2) * 0.5);
      add(o, 'spineY', 0.012 * sin(clock * 34));
      return o;
    }
    case 'hug': {
      const o = mix(RUN, HUG, t / 0.2);
      // Up and down together, screaming.
      add(o, 'spineX', 0.07 * sin(clock * 14));
      add(o, 'spineY', 0.16 * sin(clock * 6));
      return o;
    }
    case 'shield': {
      const o = mix(RUN, BEHIND, t / 0.2);
      // Out from behind on one side, then on the other.
      add(o, 'spineY', 0.4 * sin(clock * 5));
      add(o, 'headY', 0.3 * sin(clock * 5));
      return o;
    }
    case 'sneak': {
      const o = TIPTOE.slice();
      const step = sin(clock * 4.6);
      add(o, 'shLx', 0.35 * step);
      add(o, 'shRx', -0.35 * step);
      add(o, 'hipsY', 0.045 * abs(step));
      add(o, 'headY', 0.75 * sin(clock * 1.5));
      return o;
    }
    case 'tangle': {
      const o = mix(RUN, TANGLE, t / 0.15);
      // Little hops, elbows and knees poking out all over it.
      add(o, 'hipsY', 0.09 * abs(sin(t * 9)));
      add(o, 'spineX', 0.3 * sin(t * 7));
      add(o, 'spineY', 0.55 * sin(t * 11));
      // One arm punches out against it and gets snapped back, then the other.
      const [l, r] = [punch(t * 1.7), punch(t * 1.7 + 0.5)];
      add(o, 'elL', 0.65 * l - 0.9 * (1 - l));
      add(o, 'elR', 0.65 * r - 0.9 * (1 - r));
      add(o, 'shLx', 0.35 * l + 0.08 * sin(t * 43) * l);
      add(o, 'shRx', 0.35 * r + 0.08 * sin(t * 41) * r);
      return o;
    }
    case 'netrun': {
      const o = mix(RUN, NETRUN, t / 0.15);
      // Legs run, arms look for the way out: one shoves out and is snapped back, then the other.
      const [l, r] = [punch(t * 1.9), punch(t * 1.9 + 0.5)];
      add(o, 'elL', 0.8 * l - 0.7 * (1 - l));
      add(o, 'elR', 0.8 * r - 0.7 * (1 - r));
      add(o, 'shLx', -0.45 * l + 0.07 * sin(t * 43) * l);
      add(o, 'shRx', -0.45 * r + 0.07 * sin(t * 41) * r);
      add(o, 'spineY', 0.35 * sin(t * 6));
      add(o, 'headY', 0.45 * sin(t * 8.5));
      return o;
    }
    case 'peel': {
      const e = (from: number, secs: number) => {
        const k = Math.min(1, Math.max(0, (t - from) / secs));
        return k * k * (3 - 2 * k);
      };
      return mix(mix(mix(NETRUN, EDGE, e(0, 0.18)), OVERHEAD, e(0.3, 0.26)), BEHIND_HEAD, e(0.62, 0.3));
    }
    case 'hood': {
      const o = mix(HAUL, HOOD, t / 0.25);
      // Feeling the way with one hand, dragging at the net on their face with the other. Then they swap.
      for (const [s, z, k] of [
        ['L', 1, (sin(t * 4.5) + 1) / 2],
        ['R', -1, (1 - sin(t * 4.5)) / 2],
      ] as const) {
        add(o, `sh${s}x`, -0.35 * k + 0.12 * sin(t * 21) * k);
        add(o, `el${s}`, -1.75 * k);
        add(o, `sh${s}z`, z * 0.35 * k);
      }
      add(o, 'spineY', 0.4 * sin(t * 5));
      add(o, 'spineX', 0.18 * sin(t * 7.7));
      return o;
    }
    case 'help':
      if (v === 1) {
        const o = mix(REACH, UNWIND, t / 0.3);
        add(o, 'spineX', 0.06 * sin(clock * 13));
        return o;
      }
      if (v === 2) {
        const o = mix(REACH, ANKLES, t / 0.35);
        add(o, 'spineX', -0.14 * pullAt(t));
        add(o, 'headY', 0.6 * sin(t * 3));
        return o;
      }
      if (v === 3) {
        const o = mix(REACH, mix(BOOT_ON, BOOT_UP, pullAt(t)), t / 0.25);
        add(o, 'spineY', 0.12 * sin(t * 23) * pullAt(t));
        return o;
      }
      return mix(REACH, HAUL, pullAt(t) * 1.15);
    case 'tug': {
      // Three pulls, each worse than the last, and a look up for the noise.
      const pull = (1 - Math.cos(clock * 7)) / 2;
      const o = mix(REACH, HAUL, pull);
      add(o, 'spineY', 0.18 * sin(clock * 3.5));
      add(o, 'headX', -0.5 * Math.max(0, sin(clock * 1.9)) * Math.max(0, up));
      return o;
    }
    case 'spent': {
      const o = mix(POSES.idle, SPENT, t / 0.6);
      const breath = sin(clock * 5.6);
      add(o, 'spineX', 0.07 * breath);
      add(o, 'headX', -0.05 * breath);
      return o;
    }
    default:
      return POSES.prone.slice();
  }
}

/** The pilot's goggles are on his face from here (seconds into the opening). */
export const FPV_GOGGLES_ON = 7.3;
const CARRY = over(POSES.idle, {
  headX: 0.05,
  shRx: -0.55,
  shRz: -0.1,
  elR: -1.25,
  shLx: 0.05,
  shLz: 0.14,
  elL: -0.2,
});
const RADIO = over(CARRY, { headX: 0.1, headY: 0.25, shLx: -0.95, shLz: -0.3, elL: -2.15 });
const FACE = over(POSES.idle, { headX: 0.12, shLx: -1.55, shLz: 0.12, elL: -1.75, shRx: -1.55, shRz: -0.12, elR: -1.75 }); // prettier-ignore
const STICKS = over(POSES.idle, { headX: 0.02, shLx: -0.45, shLz: -0.2, elL: -1.4, shRx: -0.45, shRz: 0.2, elR: -1.4 }); // prettier-ignore
/** The officer who flies it, `t` seconds into the opening: a hand to the radio, goggles up and on, thumbs on the sticks. */
export function fpvPilotPose(t: number, clock: number): number[] {
  const ease = (from: number, secs: number) => {
    const k = Math.min(1, Math.max(0, (t - from) / secs));
    return k * k * (3 - 2 * k);
  };
  let o = mix(CARRY, RADIO, ease(0.2, 0.5) * (1 - ease(5.2, 0.5)));
  o = mix(o, FACE, ease(6.2, 0.9));
  // Pulled down over the eyes, then a shake of the head to see that they stay.
  add(o, 'headY', 0.22 * sin((t - 7.6) * 11) * ease(7.6, 0.1) * (1 - ease(8.05, 0.3)));
  o = mix(o, STICKS, ease(8, 0.6));
  // He leans with it, as they all do.
  add(o, 'headY', 0.12 * sin(clock * 0.9) * ease(9, 1));
  add(o, 'spineY', 0.06 * sin(clock * 0.9) * ease(9, 1));
  return o;
}
