import { pose } from './skeleton';
import { tasedPose } from './tased';

/** What a firefighter is doing. Their pose is worked out from this and the time (`crewPose`), never recorded. */
export type CrewAct =
  | 'stand'
  | 'walk'
  | 'run'
  | 'panic'
  | 'bucketRun'
  | 'hose'
  | 'hoseBack'
  | 'whip'
  | 'throw'
  | 'extinguish'
  | 'chop'
  | 'megaphone'
  | 'wave'
  | 'fallen'
  | 'tased'
  | 'getUp'
  | 'down';

/** How long a bucket takes to throw, and when in that the water leaves it. */
export const THROW_S = 0.8;
export const THROW_AT = 0.42;
/** Getting back on their feet. */
export const GET_UP_S = 0.9;
export const CHOP_S = 1.1;

const STAND = pose({ spineX: 0.05 });
const RUN = pose({ spineX: 0.22, shLx: -0.5, elL: -1.2, shRx: -0.5, elR: -1.2 });
const PANIC = pose({
  spineX: -0.05,
  headX: -0.25,
  shLx: -2.5,
  shLz: 0.5,
  elL: -0.5,
  shRx: -2.5,
  shRz: -0.5,
  elR: -0.5,
});
const BUCKET = pose({ spineX: 0.2, shLx: -0.75, shLz: -0.2, elL: -0.95, shRx: -0.75, shRz: 0.2, elR: -0.95 });
const HOSE = pose({
  hipsY: 0.86,
  spineX: 0.28,
  headX: -0.12,
  shLx: -1.15,
  shLz: -0.45,
  elL: -0.4,
  shRx: -0.7,
  shRz: 0.3,
  elR: -1.0,
  hipLx: -0.6,
  kneeL: 0.6,
  hipRx: 0.25,
  kneeR: 0.35,
});
const BACK = pose({
  ...{ hipsY: 0.84, spineX: 0.45, headX: -0.2 },
  shLx: -1.2,
  shLz: -0.2,
  elL: -0.25,
  shRx: -1.2,
  shRz: 0.2,
  elR: -0.25,
  hipLx: -0.55,
  kneeL: 0.7,
  hipRx: 0.35,
  kneeR: 0.35,
});
const WHIP = pose({
  hipsY: 0.93,
  spineX: -0.35,
  headX: -0.5,
  shLx: -2.0,
  shLz: -0.2,
  elL: -0.1,
  shRx: -2.0,
  shRz: 0.2,
  elR: -0.1,
  hipLx: -0.7,
  kneeL: 0.2,
  hipRx: 0.5,
  kneeR: 0.8,
});
const THROW_BACK = pose({
  spineX: -0.1,
  spineY: -0.7,
  shLx: 0.1,
  shLz: -0.5,
  elL: -0.7,
  shRx: 0.5,
  shRz: -0.2,
  elR: -0.7,
  hipLx: -0.3,
  kneeL: 0.3,
});
const THROW_OUT = pose({
  spineX: 0.35,
  spineY: 0.35,
  shLx: -1.7,
  shLz: -0.2,
  elL: -0.1,
  shRx: -1.7,
  shRz: 0.2,
  elR: -0.1,
  hipLx: -0.6,
  kneeL: 0.6,
  hipRx: 0.4,
  kneeR: 0.2,
});
const SPRAY = pose({
  spineX: 0.1,
  spineY: 0.15,
  headY: 0.7,
  headX: 0.2,
  shLx: -1.3,
  shLz: -0.4,
  elL: -0.2,
  shRx: -0.6,
  shRz: 0.1,
  elR: -1.0,
});
const AXE_UP = pose({
  spineX: -0.25,
  headX: -0.1,
  shLx: -2.7,
  shLz: -0.3,
  elL: -0.7,
  shRx: -2.7,
  shRz: 0.3,
  elR: -0.7,
  hipLx: -0.35,
  kneeL: 0.35,
  hipRx: 0.25,
  kneeR: 0.2,
});
const AXE_DOWN = pose({
  hipsY: 0.86,
  spineX: 0.75,
  headX: -0.2,
  shLx: -0.95,
  shLz: -0.3,
  elL: -0.15,
  shRx: -0.95,
  shRz: 0.3,
  elR: -0.15,
  hipLx: -0.6,
  kneeL: 0.75,
  hipRx: 0.2,
  kneeR: 0.5,
});
const MEGA = pose({ spineX: 0.08, shRx: -1.75, shRz: 0.45, elR: -1.75, shLx: -1.45, shLz: 0.25, elL: -0.05 });
const ON_BACK = pose({
  hipsY: 0.14,
  hipsRX: -1.5,
  headX: 0.35,
  shLx: -0.9,
  shLz: 1.1,
  elL: -0.6,
  shRx: -1.2,
  shRz: -0.9,
  elR: -0.7,
  hipLx: -0.9,
  kneeL: 1.0,
  hipRx: -0.4,
  kneeR: 0.5,
});
const KNEEL = pose({
  hipsY: 0.56,
  spineX: 0.6,
  shLx: -0.8,
  elL: -0.2,
  shRx: -0.6,
  elR: -0.6,
  hipLx: -1.4,
  kneeL: 1.5,
  hipRx: 0.05,
  kneeR: 1.55,
});
const DEAD = pose({
  hipsY: 0.14,
  hipsRX: -1.52,
  headY: 0.5,
  headX: 0.2,
  shLx: -0.2,
  shLz: 1.45,
  elL: -0.4,
  shRx: -0.5,
  shRz: -1.2,
  elR: -0.9,
  hipLx: -0.25,
  kneeL: 0.4,
  hipRx: 0.05,
  kneeR: 0.1,
});

const mix = (a: readonly number[], b: readonly number[], k: number): number[] =>
  a.map((v, i) => v + (b[i]! - v) * k);
const ease = (k: number) => {
  const c = Math.max(0, Math.min(1, k));
  return c * c * (3 - 2 * c);
};
/** The same pose with some of it shaking: `[key index, how far, how fast]`. */
const shake = (p: readonly number[], t: number, ...by: [number, number, number][]): number[] => {
  const out = p.slice();
  by.forEach(([i, a, w], n) => (out[i]! += Math.sin(t * w + n * 1.9) * a));
  return out;
};

/** How they stand `t` seconds into `act` (legs that walk are the client's). `i` keeps two from moving alike. */
export function crewPose(act: CrewAct, t: number, i = 0): number[] {
  const u = t + i * 0.37;
  switch (act) {
    case 'run':
      return RUN;
    case 'panic':
      return shake(PANIC, u, [6, 0.45, 15], [9, 0.45, 17], [5, 0.5, 7], [2, 0.12, 9]);
    case 'bucketRun':
      return shake(BUCKET, u, [6, 0.12, 13], [9, 0.12, 12], [3, 0.12, 6]);
    case 'hose':
      return shake(HOSE, u, [3, 0.16, 5.1], [2, 0.08, 11], [6, 0.08, 17], [9, 0.08, 19], [0, 0.02, 7]);
    case 'hoseBack':
      return shake(BACK, u, [3, 0.14, 4.7], [2, 0.09, 9], [5, 0.3, 2.3]);
    case 'whip':
      return shake(
        WHIP,
        u,
        [3, 0.5, 6.3],
        [2, 0.3, 8.1],
        [12, 0.6, 9],
        [14, 0.6, 10],
        [7, 0.3, 11],
        [10, 0.3, 12],
      );
    case 'throw':
      return t < THROW_AT * 0.7
        ? mix(BUCKET, THROW_BACK, ease(t / (THROW_AT * 0.7)))
        : t < THROW_AT + 0.08
          ? mix(THROW_BACK, THROW_OUT, ease((t - THROW_AT * 0.7) / (THROW_AT * 0.3 + 0.08)))
          : mix(THROW_OUT, STAND, ease((t - THROW_AT - 0.08) / (THROW_S - THROW_AT)));
    case 'extinguish':
      return shake(SPRAY, u, [3, 0.3, 3.4], [6, 0.12, 6], [5, 0.12, 4]);
    case 'chop': {
      const k = (t % CHOP_S) / CHOP_S;
      return k < 0.55
        ? mix(AXE_DOWN, AXE_UP, ease(k / 0.55))
        : mix(AXE_UP, AXE_DOWN, Math.min(1, ((k - 0.55) / 0.14) ** 2));
    }
    case 'megaphone':
      return shake(MEGA, u, [6, 0.4, 5], [7, 0.4, 3.3], [3, 0.35, 2.1], [2, 0.08, 8]);
    case 'wave':
      return shake(PANIC, u, [7, 0.5, 9], [10, 0.5, 9], [3, 0.2, 3]);
    case 'tased':
      return tasedPose(STAND, t, true);
    case 'fallen':
      return shake(
        mix(STAND, ON_BACK, ease(t / 0.32)),
        u,
        [12, 0.35, 9],
        [14, 0.35, 8],
        [6, 0.3, 7],
        [9, 0.3, 8],
      );
    case 'getUp':
      return t < GET_UP_S * 0.5
        ? mix(ON_BACK, KNEEL, ease(t / (GET_UP_S * 0.5)))
        : mix(KNEEL, STAND, ease(t / (GET_UP_S * 0.5) - 1));
    case 'down':
      return mix(STAND, DEAD, ease(t / 0.4));
    default:
      return STAND;
  }
}
