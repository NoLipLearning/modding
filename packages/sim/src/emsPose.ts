import { AT_WHEEL, CAR_HIPS, pose, seatHips } from './skeleton';

/**
 * What a medic is doing. The pose is worked out from this and the time (`medicPose`), the way the
 * firefighters' is (`fireCrewPose.ts`). Legs that walk are the client's.
 */
export type MedicAct =
  | 'stand'
  | 'walk'
  | 'push'
  | 'lift'
  // Driving, and getting in and out.
  | 'drive'
  | 'ride'
  | 'climb'
  | 'attend'
  | 'doors'
  | 'pull'
  | 'shut'
  // Out of the cab and back into it, a hand on its door.
  | 'stepOut'
  | 'cabDoor'
  // On their knees beside somebody on the ground.
  | 'check'
  | 'press'
  | 'wrap'
  | 'cpr'
  | 'pads'
  | 'clear'
  | 'mask'
  | 'legs'
  | 'sheet'
  | 'comfort'
  // On their feet, at somebody standing or in a car.
  | 'light'
  | 'pulse'
  | 'dab'
  | 'narcan'
  | 'bag'
  | 'notes'
  | 'shrug'
  // Working the stretcher.
  | 'lower'
  | 'strap'
  | 'drip';

/** Chest compressions a minute: the real rate, and the song. */
export const CPR_BPM = 112;

const STAND = pose({ spineX: 0.04 });
const PUSH = pose({
  spineX: 0.16,
  shLx: -0.95,
  shLz: 0.12,
  elL: -0.45,
  shRx: -0.95,
  shRz: -0.12,
  elR: -0.45,
});
const PULL = pose({ ...{ spineX: -0.14 }, shLx: -1.2, shLz: 0.12, elL: -0.2, shRx: -1.2, shRz: -0.12, elR: -0.2 }); // prettier-ignore
/** Down on the right knee, left foot flat. */
const KNEEL = {
  hipsY: 0.52,
  spineX: 0.5,
  headX: 0.3,
  hipLx: -1.5,
  kneeL: 1.5,
  hipRx: 0.05,
  kneeR: 1.6,
} as const;
/** On both knees, square over him. */
const BOTH = { hipsY: 0.5, spineX: 0.62, headX: 0.2, hipLx: -0.1, kneeL: 1.65, hipRx: -0.1, kneeR: 1.65 } as const; // prettier-ignore
const CHECK = pose({ ...KNEEL, spineX: 0.75, spineY: 0.25, headX: 0.15, headY: 0.55, shLx: -1.0, shLz: 0.1, elL: -0.5, shRx: -1.25, shRz: 0.15, elR: -0.25 }); // prettier-ignore
const PRESS = pose({ ...BOTH, shLx: -1.05, shLz: -0.38, elL: -0.12, shRx: -1.05, shRz: 0.38, elR: -0.12 });
const WRAP = pose({ ...KNEEL, spineX: 0.6, shLx: -1.0, shLz: -0.1, elL: -0.7, shRx: -1.05, shRz: 0.1, elR: -0.7 }); // prettier-ignore
const CPR_UP = pose({ ...BOTH, spineX: 0.52, shLx: -1.0, shLz: -0.42, elL: -0.05, shRx: -1.0, shRz: 0.42, elR: -0.05 }); // prettier-ignore
const CPR_DOWN = pose({ ...BOTH, hipsY: 0.46, spineX: 0.88, headX: 0.05, shLx: -1.1, shLz: -0.42, elL: -0.05, shRx: -1.1, shRz: 0.42, elR: -0.05 }); // prettier-ignore
const PADS = pose({ ...KNEEL, spineX: 0.46, headX: 0.3, shLx: -1.3, shLz: 0.1, elL: -0.1, shRx: -1.15, shRz: -0.1, elR: -0.3 }); // prettier-ignore
/** Hands up and off him: "Clear!" */
const CLEAR = pose({ ...BOTH, spineX: 0.08, headX: 0.25, shLx: -1.5, shLz: 0.75, elL: -1.0, shRx: -1.5, shRz: -0.75, elR: -1.0 }); // prettier-ignore
const MASK = pose({ ...BOTH, spineX: 0.42, headX: 0.4, shLx: -1.0, shLz: 0.05, elL: -0.2, shRx: -1.05, shRz: -0.05, elR: -0.2 }); // prettier-ignore
const LEGS = pose({
  ...KNEEL,
  spineX: 0.55,
  shLx: -0.95,
  shLz: 0.1,
  elL: -0.4,
  shRx: -0.95,
  shRz: -0.1,
  elR: -0.4,
});
const SHEET_UP = pose({ ...KNEEL, spineX: 0.1, headX: 0.1, shLx: -1.9, shLz: 0.45, elL: -0.2, shRx: -1.9, shRz: -0.45, elR: -0.2 }); // prettier-ignore
const SHEET_DOWN = pose({ ...KNEEL, spineX: 0.7, shLx: -1.05, shLz: 0.35, elL: -0.15, shRx: -1.05, shRz: -0.35, elR: -0.15 }); // prettier-ignore
const HEAD_LOW = pose({ ...KNEEL, spineX: 0.35, headX: 0.6, shLx: -0.5, shLz: -0.2, elL: -0.9, shRx: -0.5, shRz: 0.2, elR: -0.9 }); // prettier-ignore

const LIGHT = pose({ spineX: 0.16, headX: -0.05, shRx: -1.62, shRz: 0.12, elR: -0.55, shLx: -1.25, shLz: 0.1, elL: -0.75 }); // prettier-ignore
const PULSE = pose({ spineX: 0.14, headX: 0.35, shRx: -0.85, shRz: 0.1, elR: -0.55, shLx: -0.75, shLz: -0.35, elL: -1.45 }); // prettier-ignore
const DAB = pose({ spineX: 0.2, shRx: -1.5, shRz: 0.12, elR: -0.5, shLx: -0.6, elL: -0.9 });
const NARCAN = pose({ spineX: 0.5, headX: -0.1, shRx: -1.75, shRz: 0.1, elR: -0.2, shLx: -1.4, shLz: 0.1, elL: -0.4, hipLx: -0.35, kneeL: 0.35, hipRx: 0.15, kneeR: 0.15 }); // prettier-ignore
const BAG = pose({ spineX: 0.5, headX: -0.1, shRx: -1.6, shRz: 0.1, elR: -0.4, shLx: -1.6, shLz: -0.1, elL: -0.4, hipLx: -0.35, kneeL: 0.35, hipRx: 0.15, kneeR: 0.15 }); // prettier-ignore
const NOTES = pose({ spineX: 0.06, headX: 0.42, shRx: -0.75, shRz: 0.15, elR: -1.25, shLx: -0.85, shLz: -0.3, elL: -1.35 }); // prettier-ignore
const SHRUG = pose({ headX: -0.1, headY: 0.2, shLx: -0.55, shLz: 0.55, elL: -1.5, shRx: -0.55, shRz: -0.55, elR: -1.5 }); // prettier-ignore

const GRIP = pose({ hipsY: 0.52, spineX: 0.7, headX: -0.15, shLx: -1.0, shLz: 0.1, elL: -0.1, shRx: -1.0, shRz: -0.1, elR: -0.1, hipLx: -1.45, kneeL: 1.7, hipRx: -1.0, kneeR: 1.75 }); // prettier-ignore
const HOLD = pose({ spineX: 0.06, headX: 0.2, shLx: -0.55, shLz: 0.08, elL: -0.25, shRx: -0.55, shRz: -0.08, elR: -0.25 }); // prettier-ignore
const LOWER = pose({ hipsY: 0.78, spineX: 0.55, headX: -0.1, shLx: -1.0, shLz: 0.1, elL: -0.15, shRx: -1.0, shRz: -0.1, elR: -0.15, hipLx: -0.7, kneeL: 0.95, hipRx: -0.3, kneeR: 0.8 }); // prettier-ignore
const STRAP = pose({ spineX: 0.45, headX: 0.2, shLx: -0.95, shLz: -0.1, elL: -0.5, shRx: -0.95, shRz: 0.1, elR: -0.5 }); // prettier-ignore
/** The bag of fluid held up high, the other hand on the rail. */
const DRIP = pose({ headX: 0.15, shRx: -2.55, shRz: -0.12, elR: -0.35, shLx: -0.6, shLz: 0.1, elL: -0.4 });

/** At a door: leant in to it, one foot ahead. Their hands go where the door is (`emsDoors.ts`). */
const AT_DOOR = pose({ spineX: 0.16, headX: 0.05, shLx: -0.9, shLz: 0.1, elL: -0.6, shRx: -0.9, shRz: -0.1, elR: -0.6, hipLx: -0.22, kneeL: 0.2, hipRx: 0.14, kneeR: 0.12 }); // prettier-ignore
/** Both doors thrown wide: arms out, chest up. */
const FLUNG = pose({ spineX: -0.1, headX: -0.08, shLx: -0.95, shLz: 1.15, elL: -0.35, shRx: -0.95, shRz: -1.15, elR: -0.35 }); // prettier-ignore
/** Out of a high seat: one foot down first, knees giving as it lands. */
const STEP_OUT = pose({ hipsY: 0.86, spineX: 0.3, headX: -0.1, shLx: -0.7, shLz: 0.5, elL: -0.6, shRx: -0.7, shRz: -0.5, elR: -0.6, hipLx: -0.75, kneeL: 0.9, hipRx: 0.1, kneeR: 0.35 }); // prettier-ignore
const CLIMB = pose({ spineX: 0.45, headX: -0.2, shLx: -1.9, shLz: 0.35, elL: -0.3, shRx: -1.9, shRz: -0.3, elR: -0.3, hipLx: -1.3, kneeL: 1.35, hipRx: 0.1, kneeR: 0.15 }); // prettier-ignore
const WHEEL = pose({ hipsY: CAR_HIPS, headX: -0.05, ...AT_WHEEL, hipLx: -1.45, kneeL: 1.0, hipRx: -1.45, kneeR: 1.0 }); // prettier-ignore
const RIDE = pose({ hipsY: CAR_HIPS, headX: 0.05, shLx: -0.6, elL: -0.7, shRx: -0.6, elR: -0.7, hipLx: -1.45, kneeL: 1.0, hipRx: -1.45, kneeR: 1.0 }); // prettier-ignore
/** Sat on the bench in the back, leaning over whoever is on the stretcher. */
const ATTEND = pose({ hipsY: seatHips(0.6), spineX: 0.35, headX: 0.15, shLx: -1.1, elL: -0.4, shRx: -1.1, elR: -0.4, hipLx: -1.45, kneeL: 1.4, hipRx: -1.45, kneeR: 1.4 }); // prettier-ignore

/** Flat on their back on the stretcher, arms at their sides. */
export const ON_COT = pose({ hipsY: 0.14, hipsRX: -1.5, spineX: 0.12, headX: 0.22, shLx: 0, shLz: 0.12, elL: -0.1, shRx: 0, shRz: -0.12, elR: -0.1, hipLx: 0, kneeL: 0.05, hipRx: 0, kneeR: 0.05 }); // prettier-ignore
/** Held up by the shoulders and the legs: they sag in the middle and their arms hang. */
export const CARRIED = pose({ hipsY: 0.14, hipsRX: -1.35, spineX: 0.35, headX: -0.5, headY: 0.3, shLx: 0.5, shLz: 0.5, elL: -0.15, shRx: 0.55, shRz: -0.45, elR: -0.15, hipLx: -0.55, kneeL: 0.45, hipRx: -0.5, kneeR: 0.4 }); // prettier-ignore

export const mix = (a: readonly number[], b: readonly number[], k: number): number[] =>
  a.map((v, i) => v + ((b[i] ?? 0) - v) * k);
export const ease = (k: number) => {
  const c = Math.max(0, Math.min(1, k));
  return c * c * (3 - 2 * c);
};
/** The same pose with some of it moving: `[key index, how far, how fast]`. */
const stir = (p: readonly number[], t: number, ...by: [number, number, number][]): number[] => {
  const out = p.slice();
  by.forEach(([i, a, w], n) => (out[i]! += Math.sin(t * w + n * 1.9) * a));
  return out;
};

/** Lifting: down for a grip, up with him, over, down onto the stretcher. `k` is how high he is held, 0 to 1. */
export const liftPose = (k: number): number[] => mix(GRIP, HOLD, ease(k));

/** How they hold themselves `t` seconds into `act`. */
export function medicPose(act: MedicAct, t: number): number[] {
  switch (act) {
    case 'push':
      return PUSH;
    case 'pull':
      return PULL;
    case 'lift':
      return GRIP;
    case 'drive':
      return stir(WHEEL, t, [6, 0.05, 2.1], [9, 0.05, 2.3], [5, 0.15, 0.7]);
    case 'ride':
      return stir(RIDE, t, [5, 0.2, 0.9], [4, 0.05, 1.7]);
    case 'climb':
      return t < 0.55 ? CLIMB : mix(CLIMB, ATTEND, ease((t - 0.55) / 0.4));
    case 'attend':
      return stir(ATTEND, t, [6, 0.1, 2.6], [9, 0.12, 3.1], [5, 0.12, 1.1]);
    case 'doors':
      // In for the handles, back with both of them, and a flourish.
      return t < 0.85 ? AT_DOOR : mix(AT_DOOR, FLUNG, Math.sin(Math.min(1, (t - 0.85) / 0.6) * Math.PI));
    case 'shut':
    case 'cabDoor':
      return AT_DOOR;
    case 'stepOut':
      return mix(STEP_OUT, STAND, ease((t - 0.35) / 0.3));
    case 'check':
      return stir(CHECK, t, [2, 0.03, 2.4], [9, 0.04, 3.3], [5, 0.12, 1.2]);
    case 'press':
      return stir(PRESS, t, [2, 0.05, 5], [0, 0.012, 5]);
    case 'wrap':
      // Round and round, one hand passing the roll to the other.
      return stir(WRAP, t, [6, 0.32, 6.5], [8, 0.35, 6.5], [9, 0.32, 6.5], [11, 0.35, 6.5], [3, 0.1, 6.5]);
    case 'cpr': {
      const beat = (t * CPR_BPM) / 60;
      return mix(CPR_UP, CPR_DOWN, 0.5 - 0.5 * Math.cos(beat * Math.PI * 2));
    }
    case 'pads':
      return stir(PADS, t, [6, 0.25, 4.2], [9, 0.25, 3.6], [3, 0.2, 2.2]);
    case 'clear':
      return mix(CPR_UP, CLEAR, ease(t / 0.18));
    case 'mask':
      return stir(MASK, t, [8, 0.12, 3.2], [2, 0.03, 1.6]);
    case 'legs':
      return stir(LEGS, t, [6, 0.12, 2.8], [9, 0.12, 2.5], [4, 0.1, 1.3]);
    case 'sheet':
      return t < 0.6 ? mix(LEGS, SHEET_UP, ease(t / 0.45)) : mix(SHEET_UP, SHEET_DOWN, ease((t - 0.6) / 0.9));
    case 'comfort':
      return stir(HEAD_LOW, t, [2, 0.03, 1.4]);
    case 'light':
      // One eye, then the other.
      return stir(LIGHT, t, [10, 0.16, 3], [2, 0.03, 1.5]);
    case 'pulse':
      return stir(PULSE, t, [4, 0.05, 6]);
    case 'dab':
      return stir(DAB, t, [9, 0.1, 9], [11, 0.14, 9]);
    case 'narcan':
      return mix(BAG, NARCAN, ease(t / 0.35));
    case 'bag': {
      const k = 0.5 - 0.5 * Math.cos(t * 3.4);
      return mix(BAG, BAG.map((v, i) => (i === 7 ? v - 0.16 : i === 10 ? v + 0.16 : v)), k); // prettier-ignore
    }
    case 'notes':
      return stir(NOTES, t, [6, 0.05, 11], [7, 0.08, 7]);
    case 'shrug':
      return mix(STAND, SHRUG, Math.sin(Math.min(1, t / 1.4) * Math.PI) ** 0.5);
    case 'lower':
      return mix(PUSH, LOWER, Math.sin(Math.min(1, t / 1.0) * Math.PI) ** 0.7);
    case 'strap':
      return stir(STRAP, t, [6, 0.22, 7], [9, 0.22, 6], [3, 0.15, 3.2]);
    case 'drip':
      return stir(DRIP, t, [9, 0.05, 1.9]);
    default:
      return STAND;
  }
}

/** Both hands are busy: no talking with them. */
const FREE: readonly MedicAct[] = ['stand', 'walk'];
const ONE: readonly MedicAct[] = ['drip'];
export const freeHands = (act: MedicAct): 'both' | 'left' | 'none' =>
  FREE.includes(act) ? 'both' : ONE.includes(act) ? 'left' : 'none';

/** What is in their right hand while they do it (drawn by the client's `medicKit.ts`). */
const HELD: Partial<Record<MedicAct, string>> = {
  light: 'penlight',
  dab: 'gauze',
  wrap: 'gauze',
  narcan: 'narcan',
  bag: 'bagMask',
  pads: 'defibPad',
  mask: 'oxygen',
  sheet: 'sheet',
  notes: 'medicBoard',
  drip: 'drip',
};
export const medicHolds = (act: MedicAct, bag: boolean): string | undefined =>
  HELD[act] ?? (bag && (act === 'walk' || act === 'stand') ? 'jumpBag' : undefined);
