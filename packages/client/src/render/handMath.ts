/**
 * How a gesture's few keys become a move that looks like a real arm's. Everything here is a pure
 * function of the time since the gesture started, so play and the incident video draw the same thing.
 *
 *  1. A smooth curve runs through the keys: it only stops where two keys hold the same place.
 *  2. The hand follows that curve like a weight on a spring: it leans into a stop, runs a touch over
 *     and settles. The wrist turns a little after the arm, the fingers after the wrist and the little
 *     finger last, which is what makes a hand look loose rather than moulded.
 */

/** One row per key: [seconds, value, value...]. */
export type Curve = readonly (readonly number[])[];

/** The slope at each key that never overshoots it (Fritsch and Carlson), per value. */
export function slopes(c: Curve): number[][] {
  const n = c.length;
  const out = c.map((r) => r.map(() => 0));
  for (let j = 1; j < c[0]!.length; j++)
    for (let i = 1; i < n - 1; i++) {
      const h0 = c[i]![0]! - c[i - 1]![0]!;
      const h1 = c[i + 1]![0]! - c[i]![0]!;
      if (h0 <= 0 || h1 <= 0) continue;
      const d0 = (c[i]![j]! - c[i - 1]![j]!) / h0;
      const d1 = (c[i + 1]![j]! - c[i]![j]!) / h1;
      if (d0 * d1 <= 0) continue;
      const w0 = 2 * h1 + h0;
      const w1 = h1 + 2 * h0;
      out[i]![j] = (w0 + w1) / (w0 / d0 + w1 / d1);
    }
  return out;
}

/** The curve at time `t`, values `from`..`to` (exclusive), added into `out` times `w`. */
export function addCurve(
  c: Curve,
  m: readonly number[][],
  t: number,
  w: number,
  from: number,
  to: number,
  out: number[] | Float32Array,
): void {
  const n = c.length;
  let i = 1;
  while (i < n - 1 && t > c[i]![0]!) i++;
  const a = c[i - 1]!;
  const b = c[i]!;
  const h = b[0]! - a[0]!;
  const x = h <= 0 ? 1 : Math.max(0, Math.min(1, (t - a[0]!) / h));
  const x2 = x * x;
  const x3 = x2 * x;
  const h1 = 2 * x3 - 3 * x2 + 1;
  const h2 = x3 - 2 * x2 + x;
  const h4 = x3 - x2;
  for (let j = from; j < to; j++)
    out[j]! +=
      w * (h1 * a[j + 1]! + (1 - h1) * b[j + 1]! + h * (h2 * m[i - 1]![j + 1]! + h4 * m[i]![j + 1]!));
}

export type Spring = { lag: number; w: Float64Array; step: number };
const TAPS = 18;
/**
 * A spring's answer to a push, sampled: `hz` how quick, `damp` under 1 runs over and settles. `lag` is
 * how late it is on the whole; the caller looks that much ahead, so the stroke lands when it is meant to.
 */
export function spring(hz: number, damp: number): Spring {
  const om = hz * Math.PI * 2;
  const od = om * Math.sqrt(1 - damp * damp);
  const step = 4.2 / (damp * om) / TAPS;
  const w = new Float64Array(TAPS);
  let sum = 0;
  let lag = 0;
  for (let i = 0; i < TAPS; i++) {
    const t = (i + 0.5) * step;
    w[i] = Math.exp(-damp * om * t) * Math.sin(od * t);
    sum += w[i]!;
    lag += w[i]! * t;
  }
  for (let i = 0; i < TAPS; i++) w[i]! /= sum;
  return { lag: lag / sum, w, step };
}

/** Values `from`..`to` of the curve as the spring `s` follows them, `late` seconds behind the keys. */
export function follow(
  c: Curve,
  m: readonly number[][],
  t: number,
  s: Spring,
  late: number,
  from: number,
  to: number,
  out: number[] | Float32Array,
): void {
  for (let i = 0; i < TAPS; i++)
    addCurve(c, m, t + s.lag - late - (i + 0.5) * s.step, s.w[i]!, from, to, out);
}

/** A steady 0..1 number out of a time and a salt: the same in the call and in its video. */
export function roll(t: number, salt: number): number {
  let h = (Math.round(t * 30) * 374761393 + salt * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
