import { wrapAngle, type Vec3 } from '@ci/shared';

/**
 * The first flight of the drone call, before the player has it: who is where, second by second, copied from
 * how a real clip was flown (fast in behind them, past and round to face them, over their heads, high, back in
 * behind, over the cars, round them, and a wide low circle at the end). The runners' ways are in here too, so
 * the camera always has them. `drone` looks at `on`: runner 0 (the one ahead), 1 (the one behind) or both (2).
 */
export const TOUR_S = 30.5;

type Way = readonly (readonly [t: number, x: number, z: number])[];
/** [0] is the main suspect, ahead; [1] is the one lagging behind. */
export const TOUR_WAYS: readonly [Way, Way] = [
  [
    [0, -4.6, 18.6],
    [5, -4, 3.2],
    [6.1, -2.2, 0.2],
    [7.7, 2.3, -2.4],
    [9.1, 3.35, -6],
    [11.6, 3.35, -12],
    [12.7, 3.4, -15.5],
    [14.8, 3.1, -22],
    [16.6, 6.4, -23.4],
    [19.6, 15, -20.6],
    [21, 18.2, -20],
    [21.9, 18.6, -19.6],
    [24, 14.5, -19.4],
    [26.2, 18, -24.4],
    [27.8, 19.3, -27.8],
    [29.2, 17.2, -28.4],
    [30.2, 16.75, -27.9],
    [60, 16.75, -27.9],
  ],
  [
    [0, -6.5, 20],
    [3.2, -6.3, 10.2],
    [5, -5.6, 5.4],
    [6.7, -2.9, 1],
    [8.4, 2.3, -2.6],
    [9.8, 3.3, -6.6],
    [12, 3.35, -11.6],
    [13.5, 3.4, -15.5],
    [15.4, 2.9, -21.3],
    [17, 5, -22.9],
    [19.8, 12.8, -21.2],
    [21.2, 16.4, -20.9],
    [22.2, 16.9, -20.4],
    [24, 12.9, -20.4],
    [26.4, 17.5, -23.3],
    [28.6, 18, -26.1],
    [29.7, 16.75, -26],
    [60, 16.75, -26],
  ],
];
/** When each of them ducks in the first flight (the drone is right over them): [from, seconds]. */
export const TOUR_DUCKS: readonly (readonly (readonly [number, number])[])[] = [
  [
    [1.6, 0.8],
    [10.2, 1.3],
    [20.3, 0.9],
    [29.9, 5],
  ],
  [
    [2.9, 1],
    [8.1, 0.7],
    [10.6, 1.4],
    [20, 1.2],
    [29.6, 5],
  ],
];
/** When the one behind swings the bottle at it. */
export const TOUR_SWAT = 15.9;

type Key = readonly [t: number, x: number, y: number, z: number, on: 0 | 1 | 2];
const DRONE: readonly Key[] = [
  [0, -5.6, 1.9, 26, 2],
  [1.5, -5.45, 1.6, 17, 2],
  [2.1, -3.2, 1.6, 12.2, 0],
  [2.7, -3.4, 1.7, 7, 0],
  [3.2, -5.2, 2.1, 6.6, 1],
  [3.7, -6.3, 2.7, 8.8, 1],
  [4.3, -6.9, 4, 12.6, 1],
  [5.1, -6.4, 5, 12.4, 2],
  [6.6, -4.6, 3, 6.2, 1],
  [8, 0.1, 2.2, 0.9, 1],
  [8.7, 2.2, 1.9, -1.6, 1],
  [9.5, 5.2, 2.7, -4.8, 1],
  [10.4, 6.3, 3.2, -10, 1],
  [11.3, 5, 3, -15.4, 1],
  [12.1, 2.9, 3.1, -14, 1],
  [12.9, 3, 2.9, -10.6, 1],
  [14.5, 3.5, 2, -16.4, 2],
  [15.4, 5.7, 1.8, -19, 1],
  [16, 7.4, 1.8, -20.7, 1],
  [16.6, 6.2, 1.7, -20.2, 1],
  [17.3, 3.1, 1.9, -20.4, 2],
  [19, 8, 1.7, -22, 2],
  [20.4, 14, 3, -21, 1],
  [21.4, 20.4, 2.7, -18.6, 2],
  [22.6, 19.6, 2.1, -17, 2],
  [24, 18, 1.7, -17.8, 2],
  [25, 22.4, 1.5, -19.6, 2],
  [26, 23.7, 1.4, -25.4, 2],
  [27, 20.8, 1.5, -30.8, 2],
  [28, 23.8, 1.8, -29.2, 2],
  [29, 22.6, 1.9, -26, 2],
  [30.5, 20, 1.8, -27, 2],
  [32, 20, 1.8, -27, 2],
];

/** Runner `i` at `t` seconds of the first flight. */
export function tourRunner(i: 0 | 1, t: number): { x: number; z: number; yaw: number; speed: number } {
  const w = TOUR_WAYS[i];
  let k = 0;
  while (k < w.length - 2 && w[k + 1]![0] <= t) k++;
  const [a, b] = [w[k]!, w[k + 1]!];
  const f = Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0])));
  const [dx, dz] = [b[1] - a[1], b[2] - a[2]];
  const run = Math.hypot(dx, dz);
  return { x: a[1] + dx * f, z: a[2] + dz * f, yaw: Math.atan2(dx, dz), speed: run / (b[0] - a[0]) };
}

const spline = (a: number, b: number, c: number, d: number, ta: number[], t: number): number => {
  // Hermite with slopes from the neighbours, keys unevenly spaced: no speeding up between close ones.
  const [t0, t1, t2, t3] = ta as [number, number, number, number];
  const m1 = t2 > t0 ? (c - a) / (t2 - t0) : 0;
  const m2 = t3 > t1 ? (d - b) / (t3 - t1) : 0;
  const h = t2 - t1;
  const s = (t - t1) / h;
  const [s2, s3] = [s * s, s * s * s];
  return (2 * s3 - 3 * s2 + 1) * b + (s3 - 2 * s2 + s) * h * m1 + (3 * s2 - 2 * s3) * c + (s3 - s2) * h * m2;
};

/** Where the drone is at `t`, and who it is looking at. */
export function tourDrone(t: number): Vec3 & { on: 0 | 1 | 2 } {
  let k = 0;
  while (k < DRONE.length - 2 && DRONE[k + 1]![0] <= t) k++;
  const at = (i: number) => DRONE[Math.min(DRONE.length - 1, Math.max(0, i))]!;
  const [a, b, c, d] = [at(k - 1), at(k), at(k + 1), at(k + 2)];
  const ts = [a[0], b[0], c[0], d[0]];
  const u = Math.min(c[0], Math.max(b[0], t));
  const one = (j: 1 | 2 | 3) => spline(a[j], b[j], c[j], d[j], ts, u);
  return { x: one(1), y: one(2), z: one(3), on: t - b[0] > (c[0] - b[0]) * 0.5 ? c[4] : b[4] };
}

/** Turning from `a` toward `b`, no more than `most` at once. */
export const turnTo = (a: number, b: number, k: number, most: number): number =>
  a + Math.max(-most, Math.min(most, wrapAngle(b - a) * k));
