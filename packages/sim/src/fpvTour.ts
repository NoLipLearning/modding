import { wrapAngle, type Vec3 } from '@ci/shared';

/**
 * The first flight of the drone call, before the player has it: who is where, second by second, copied from
 * how a real clip was flown (fast in behind them, past and round to face them, over their heads, high, back in
 * behind, over the cars, round them, and a wide low circle at the end). The runners' ways are in here too, so
 * the camera always has them. `drone` looks at `on`: runner 0 (the one ahead), 1 (the one behind) or both (2).
 */
export const TOUR_S = 30.5;

/** The opening before it: he gets the call, puts the goggles on, and the drone goes up behind him (seconds). */
export const OPEN_S = 12.4;
/** When it leaves the hood of his car. */
export const OPEN_UP = 8.6;
/** What falls out of the bags during the first flight, so everybody sees what a close pass does: [when, whose]. */
export const TOUR_DROPS: readonly (readonly [number, 0 | 1])[] = [
  [10.7, 0],
  [11.1, 1],
  [20.6, 1],
];

/** The drone at `t` seconds of the opening, by a pilot who stands at `o` with his back to the car. */
export function openDrone(t: number, o: Vec3): Vec3 {
  const up = Math.max(0, t - OPEN_UP);
  const k = Math.min(1, up / 1.5);
  const s = k * k * (3 - 2 * k);
  // Up, a look around, and away over his head.
  const go = Math.max(0, up - 2.1);
  return {
    x: o.x - 1.75 + go * go * 3.2,
    y: 1.13 + s * 1.15 + 0.04 * Math.sin(up * 5) * k + go * go * 0.35,
    z: o.z - 0.42,
  };
}

type Way = readonly (readonly [t: number, x: number, z: number])[];
/** [0] is the main suspect; [1] runs at her elbow the whole way, on whichever side the drone isn't. */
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
    [0, -5.54, 18.76],
    [3, -5.18, 9.52],
    [3.5, -5, 8.29],
    [4.5, -5.01, 4.74],
    [5, -3.18, 3.68],
    [6, -1.62, 1.35],
    [6.5, -0.75, 0.44],
    [7, 0.72, -0.18],
    [7.5, 2.21, -1.25],
    [8, 3.25, -2.56],
    [9, 4.36, -5.35],
    [9.5, 4.48, -6.76],
    [11.5, 4.48, -11.56],
    [12.5, 4.52, -14.66],
    [13, 4.29, -16.26],
    [14, 4.15, -19.36],
    [14.5, 4.04, -20.75],
    [15, 4.08, -21.43],
    [15.5, 4.55, -21.61],
    [16, 5.46, -22],
    [16.5, 6.05, -22.39],
    [17, 7.15, -21.95],
    [17.5, 8.5, -21.74],
    [19.5, 14.24, -19.87],
    [20, 15.52, -19.35],
    [20.5, 16.66, -19.13],
    [21, 17.73, -19.18],
    [21.5, 17.53, -19.45],
    [22, 18.4, -20.54],
    [23, 16.62, -20.43],
    [23.5, 15.68, -20.58],
    [24, 15.65, -19.4],
    [24.5, 14.4, -20.86],
    [25.5, 15.99, -23.13],
    [26, 16.6, -24.34],
    [26.5, 17.31, -25.2],
    [27, 17.52, -26.3],
    [27.5, 17.91, -27.16],
    [28, 18.39, -27.16],
    [28.5, 18.05, -26.97],
    [29, 17.66, -27.38],
    [29.5, 17.64, -27.25],
    [30, 17.66, -27.52],
    [60, 17.66, -27.52],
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
