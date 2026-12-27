/**
 * Unity's engine works out some sines and cosines differently from the co-op server, in the very last digit. A call is
 * worked out again on every computer, thirty times a second, each step from the one before, so a last digit grows until
 * somebody stands somewhere else, and the game has to be put right by the server. Here both are worked out exactly the way
 * the server's Node does it (Sun's fdlibm, which V8 also has inside).
 * Import this before anything of the game: some angles are worked out while its files load.
 *
 * ====================================================
 * Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
 *
 * Developed at SunSoft, a Sun Microsystems, Inc. business.
 * Permission to use, copy, modify, and distribute this
 * software is freely granted, provided that this notice
 * is preserved.
 * ====================================================
 */
const whole = new Float64Array(1);
const half = new Uint32Array(whole.buffer);
/** The upper half of a number's 64 bits: its sign, its size and its first digits. */
const top = (x: number): number => {
  whole[0] = x;
  return half[1]!;
};
/** The smallest number with this upper half. fdlibm compares upper halves; comparing numbers is the same, and quicker. */
const from = (upper: number): number => {
  half[1] = upper;
  half[0] = 0;
  return whole[0]!;
};
const TINY = from(0x3e400000);
const THIRD = from(0x3fd33333);
const LARGE = from(0x3fe90001);
const QUARTER_PI = from(0x3fe921fc);
const NEAR_HALF_PI = [from(0x3ff921fb), from(0x3ff921fc)] as const;
const THREE_QUARTERS = from(0x4002d97c);

/** The sine of x + y, for x up to a quarter of pi; y is what did not fit into x. */
function smallSin(x: number, y: number): number {
  if (Math.abs(x) < TINY) return x;
  const z = x * x;
  const v = z * x;
  const r =
    8.33333333332248946124e-3 +
    z *
      (-1.98412698298579493134e-4 +
        z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)));
  const s = -1.66666666666666324348e-1;
  return y === 0 ? x + v * (s + z * r) : x - (z * (0.5 * y - v * r) - y - v * s);
}
function smallCos(x: number, y: number): number {
  const a = Math.abs(x);
  if (a < TINY) return 1;
  const z = x * x;
  const r =
    z *
    (4.16666666666666019037e-2 +
      z *
        (-1.38888888888741095749e-3 +
          z *
            (2.48015872894767294178e-5 +
              z *
                (-2.75573143513906633035e-7 +
                  z * (2.0875723212981748279e-9 + z * -1.13596475577881948265e-11)))));
  if (a < THIRD) return 1 - (0.5 * z - (z * r - x * y));
  // About a quarter of it.
  const q = a < LARGE ? from(top(a) - 0x00200000) : 0.28125;
  return 1 - q - (0.5 * z - q - (z * r - x * y));
}

// Half of pi in three pieces, each with what is left of it after that.
const P1 = 1.57079632673412561417;
const P1T = 6.07710050650619224932e-11;
const P2 = 6.0771005063039659766e-11;
const P2T = 2.02226624879595063154e-21;
const P3 = 2.0222662487111664558e-21;
const P3T = 8.47842766036889956997e-32;
/** What `quarter` leaves over: a number, and what did not fit into it. */
const rest = new Float64Array(2);
/** How large it is, in doublings. */
const exp = (v: number): number => (top(v) >>> 20) & 0x7ff;
/** Takes off as many halves of pi as fit, leaves the rest in `rest`, and says how many it were. */
function quarter(x: number): number {
  const t = Math.abs(x);
  let n = 1;
  let x0: number;
  let x1: number;
  if (t < THREE_QUARTERS) {
    let z = t - P1;
    let less = P1T;
    if (t >= NEAR_HALF_PI[0] && t < NEAR_HALF_PI[1]) {
      z -= P2;
      less = P2T;
    }
    x0 = z - less;
    x1 = z - x0 - less;
  } else {
    n = Math.trunc(t * 6.36619772367581382433e-1 + 0.5);
    let r = t - n * P1;
    let w = n * P1T;
    x0 = r - w;
    if (exp(t) - exp(x0) > 16) {
      let was = r;
      w = n * P2;
      r = was - w;
      w = n * P2T - (was - r - w);
      x0 = r - w;
      if (exp(t) - exp(x0) > 49) {
        was = r;
        w = n * P3;
        r = was - w;
        w = n * P3T - (was - r - w);
        x0 = r - w;
      }
    }
    x1 = r - x0 - w;
  }
  rest[0] = x < 0 ? -x0 : x0;
  rest[1] = x < 0 ? -x1 : x1;
  return x < 0 ? -n : n;
}

const engine = { sin: Math.sin, cos: Math.cos };
/** Beyond this many turns fdlibm goes another way. No angle in the game comes near. */
const FAR = 500_000;
export function sin(x: number): number {
  if (Math.abs(x) < QUARTER_PI) return smallSin(x, 0);
  if (!(Math.abs(x) < FAR)) return engine.sin(x);
  const n = quarter(x) & 3;
  const v = n & 1 ? smallCos(rest[0]!, rest[1]!) : smallSin(rest[0]!, rest[1]!);
  return n & 2 ? -v : v;
}
export function cos(x: number): number {
  if (Math.abs(x) < QUARTER_PI) return smallCos(x, 0);
  if (!(Math.abs(x) < FAR)) return engine.cos(x);
  const n = quarter(x) & 3;
  const v = n & 1 ? smallSin(rest[0]!, rest[1]!) : smallCos(rest[0]!, rest[1]!);
  return n === 1 || n === 2 ? -v : v;
}
Math.sin = sin;
Math.cos = cos;
