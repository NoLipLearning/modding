import { add, ix, over, type Angles } from './moveKit';
import { pose, POSES } from './skeleton';

/**
 * How somebody runs from a drone (made for the drone call, any runner can use them): bag swinging,
 * neck pulled in, a look back over the shoulder, arms over the head and folded nearly double when it comes past,
 * a swing with the bag, down behind a car, and bent over with nothing left.
 */
export type FpvMode = 'run' | 'look' | 'duck' | 'swat' | 'hide' | 'help' | 'fallen' | 'spent';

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
export const VARIANTS = { run: 5, duck: 5, swat: 5, hide: 3 } as const satisfies Partial<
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

const RUNS = [RUN, FLAIL, UMBRELLA, TRAIL, EARS];
const DUCKS = [DUCK, DIVE, KNEE, LIMBO, FLINCH];
const HIDES = [HIDE, PEEK, BALL];
/** Wind up, land it at 0.45 s, and what the arm does after. */
const SWATS = [[WIND, SWING, WIND], [SLAP_R, SLAP_L, SLAP_R], [CHAMBER, KICK, CHAMBER], [RAISED, SLAM, RAISED], [FEND, over(FEND, { elR: -1.5, spineX: -0.3 }), FEND]] as const; // prettier-ignore

const mix = (a: readonly number[], b: readonly number[], k: number): number[] =>
  a.map((v, i) => v + (b[i]! - v) * Math.min(1, Math.max(0, k)));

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
    case 'help': {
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
