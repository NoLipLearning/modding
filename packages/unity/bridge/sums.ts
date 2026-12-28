/**
 * Unity's engine works out some sines and cosines differently from the co-op server, in the very last digit. A call is
 * worked out again on every computer, thirty times a second, each step from the one before, so a last digit grows until
 * somebody stands somewhere else, and the game has to be put right by the server. Here both are worked out exactly the way
 * the server's Node does it (Sun's fdlibm, which V8 also has inside). So are tangents, their inverses and powers of e:
 * the engine agrees with the server about those today, but the next one may not. Chromium's no longer does.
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
const size = (v: number): number => (top(v) >>> 20) & 0x7ff;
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
    if (size(t) - size(x0) > 16) {
      let was = r;
      w = n * P2;
      r = was - w;
      w = n * P2T - (was - r - w);
      x0 = r - w;
      if (size(t) - size(x0) > 49) {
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

const engine = { sin: Math.sin, cos: Math.cos, tan: Math.tan };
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
const PI = Math.PI;
const PI_LO = 1.2246467991473532e-16;

const T = [3.33333333333334091986e-1, 1.33333333333201242699e-1, 5.39682539762260521377e-2, 2.18694882948595424599e-2, 8.86323982359930005737e-3, 3.59207910759131235356e-3, 1.45620945432529025516e-3, 5.88041240820264096874e-4, 2.46463134818469906812e-4, 7.81794442939557092300e-5, 7.14072491382608190305e-5, -1.85586374855275456654e-5, 2.59073051863633712884e-5] as const; // prettier-ignore
/** -1 / (x + r), where w is their sum as far as it fits. */
function minusOneOver(w: number, x: number, r: number): number {
  const z = upper(w);
  const v = r - (z - x);
  const a = -1 / w;
  const t = upper(a);
  return t + a * (1 + t * z + t * v);
}
/** The tangent of x + y, or minus one over it. */
function smallTan(x: number, y: number, over: boolean): number {
  const least = Math.abs(x);
  if (least < from(0x3e300000)) return over ? minusOneOver(x + y, x, y) : x;
  const large = least >= from(0x3fe59428);
  const sign = x < 0 ? -1 : 1;
  if (large) {
    x = PI / 4 - x * sign + (3.06161699786838301793e-17 - y * sign);
    y = 0;
  }
  const z = x * x;
  const w = z * z;
  const odd = T[1] + w * (T[3] + w * (T[5] + w * (T[7] + w * (T[9] + w * T[11]))));
  const even = z * (T[2] + w * (T[4] + w * (T[6] + w * (T[8] + w * (T[10] + w * T[12])))));
  const s = z * x;
  const r = y + z * (s * (odd + even) + y) + T[0] * s;
  const sum = x + r;
  if (large) {
    const v = over ? -1 : 1;
    return sign * (v - 2 * (x - ((sum * sum) / (sum + v) - r)));
  }
  return over ? minusOneOver(sum, x, r) : sum;
}
export function tan(x: number): number {
  if (Math.abs(x) < QUARTER_PI) return smallTan(x, 0, false);
  if (!(Math.abs(x) < FAR)) return engine.tan(x);
  const n = quarter(x);
  return smallTan(rest[0]!, rest[1]!, (n & 1) !== 0);
}

/** The number without the lower half of its digits. */
const upper = (x: number): number => from(top(x));

const HI = [4.63647609000806093515e-1, 7.85398163397448278999e-1, 9.82793723247329054082e-1, 1.57079632679489655800]; // prettier-ignore
const LO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17]; // prettier-ignore
const AT = [3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.11111104054623557880e-1, 9.09088713343650656196e-2, -7.69187620504482999495e-2, 6.66107313738753120669e-2, -5.83357013379057348645e-2, 4.97687799461593236017e-2, -3.65315727442169155270e-2, 1.62858201153657823623e-2] as const; // prettier-ignore
export function atan(x: number): number {
  const hx = top(x) | 0;
  const ix = hx & 0x7fffffff;
  if (Number.isNaN(x)) return x;
  if (ix >= 0x44100000) return hx > 0 ? HI[3]! + LO[3]! : -HI[3]! - LO[3]!;
  let id = -1;
  if (ix < 0x3fdc0000) {
    if (ix < 0x3e400000) return x;
  } else {
    x = Math.abs(x);
    if (ix < 0x3ff30000) {
      if (ix < 0x3fe60000) [id, x] = [0, (2 * x - 1) / (2 + x)];
      else [id, x] = [1, (x - 1) / (x + 1)];
    } else if (ix < 0x40038000) [id, x] = [2, (x - 1.5) / (1 + 1.5 * x)];
    else [id, x] = [3, -1 / x];
  }
  const z = x * x;
  const w = z * z;
  const s1 = z * (AT[0] + w * (AT[2] + w * (AT[4] + w * (AT[6] + w * (AT[8] + w * AT[10])))));
  const s2 = w * (AT[1] + w * (AT[3] + w * (AT[5] + w * (AT[7] + w * AT[9]))));
  if (id < 0) return x - x * (s1 + s2);
  const r = HI[id]! - (x * (s1 + s2) - LO[id]! - x);
  return hx < 0 ? -r : r;
}
export function atan2(y: number, x: number): number {
  if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
  if (x === 1) return atan(y);
  const m = (Object.is(y, -0) || y < 0 ? 1 : 0) + (Object.is(x, -0) || x < 0 ? 2 : 0);
  if (y === 0) return m < 2 ? y : m === 2 ? PI : -PI;
  if (x === 0) return y < 0 ? -PI / 2 : PI / 2;
  if (!Number.isFinite(x)) {
    const z = Number.isFinite(y) ? (x > 0 ? 0 : PI) : x > 0 ? PI / 4 : 3 * (PI / 4);
    return m % 2 ? -z : z;
  }
  if (!Number.isFinite(y)) return y > 0 ? PI / 2 : -PI / 2;
  const k = (((top(y) | 0) & 0x7fffffff) - ((top(x) | 0) & 0x7fffffff)) >> 20;
  let sign = m;
  let z;
  if (k > 60) {
    z = PI / 2 + 0.5 * PI_LO;
    sign &= 1;
  } else if (x < 0 && k < -60) z = 0;
  else z = atan(Math.abs(y / x));
  if (sign === 0) return z;
  if (sign === 1) return -z;
  return sign === 2 ? PI - (z - PI_LO) : z - PI_LO - PI;
}

export function exp(x: number): number {
  const hx = (top(x) | 0) & 0x7fffffff;
  const minus = x < 0 ? 1 : 0;
  if (Number.isNaN(x)) return x;
  if (x > 7.09782712893383973096e2) return Infinity;
  if (x < -7.4513321910194110842e2) return 0;
  let hi = 0;
  let lo = 0;
  let k = 0;
  if (hx > 0x3fd62e42) {
    if (hx < 0x3ff0a2b2) {
      if (x === 1) return Math.E;
      hi = x - (minus ? -1 : 1) * 6.9314718036912381649e-1;
      lo = (minus ? -1 : 1) * 1.90821492927058770002e-10;
      k = 1 - minus - minus;
    } else {
      k = Math.trunc(1.442695040888963387 * x + (minus ? -0.5 : 0.5));
      hi = x - k * 6.9314718036912381649e-1;
      lo = k * 1.90821492927058770002e-10;
    }
    x = hi - lo;
  } else if (hx < 0x3e300000) return 1 + x;
  const t = x * x;
  const c = x - t * (1.66666666666666019037e-1 + t * (-2.77777777770155933842e-3 + t * (6.61375632143793436117e-5 + t * (-1.65339022054652515390e-6 + t * 4.13813679705723846039e-8)))); // prettier-ignore
  if (k === 0) return 1 - ((x * c) / (c - 2) - x);
  const y = 1 - (lo - (x * c) / (2 - c) - hi);
  if (k === 1024) return y * 2 * 2 ** 1023;
  return k >= -1021 ? y * 2 ** k : y * 2 ** (k + 1000) * 2 ** -1000;
}

const P = [1.66666666666666657415e-1, -3.25565818622400915405e-1, 2.01212532134862925881e-1, -4.00555345006794114027e-2, 7.91534994289814532176e-4, 3.47933107596021167570e-5] as const; // prettier-ignore
const Q = [-2.40339491173441421878, 2.02094576023350569471, -6.88283971605453293030e-1, 7.70381505559019352791e-2] as const; // prettier-ignore
const HALF_LO = 6.12323399573676603587e-17;
const part = (z: number) =>
  (z * (P[0] + z * (P[1] + z * (P[2] + z * (P[3] + z * (P[4] + z * P[5])))))) /
  (1 + z * (Q[0] + z * (Q[1] + z * (Q[2] + z * Q[3]))));
export function acos(x: number): number {
  const ix = (top(x) | 0) & 0x7fffffff;
  if (!(Math.abs(x) <= 1)) return NaN;
  if (Math.abs(x) === 1) return x > 0 ? 0 : PI + 2 * HALF_LO;
  if (ix < 0x3fe00000) {
    if (ix <= 0x3c600000) return PI / 2 + HALF_LO;
    return PI / 2 - (x - (HALF_LO - x * part(x * x)));
  }
  if (x < 0) {
    const z = (1 + x) * 0.5;
    const s = Math.sqrt(z);
    return PI - 2 * (s + (part(z) * s - HALF_LO));
  }
  const z = (1 - x) * 0.5;
  const s = Math.sqrt(z);
  const df = upper(s);
  return 2 * (df + (part(z) * s + (z - df * df) / (s + df)));
}
export function asin(x: number): number {
  const ix = (top(x) | 0) & 0x7fffffff;
  if (!(Math.abs(x) <= 1)) return NaN;
  if (Math.abs(x) === 1) return x * (PI / 2) + x * HALF_LO;
  if (ix < 0x3fe00000) return ix < 0x3e400000 ? x : x + x * part(x * x);
  const t = (1 - Math.abs(x)) * 0.5;
  const p = part(t);
  const s = Math.sqrt(t);
  let r;
  if (ix >= 0x3fef3333) r = PI / 2 - (2 * (s + s * p) - HALF_LO);
  else {
    const w = upper(s);
    const c = (t - w * w) / (s + w);
    r = PI / 4 - (2 * s * p - (HALF_LO - 2 * c) - (PI / 4 - 2 * w));
  }
  return x > 0 ? r : -r;
}
Object.assign(Math, { sin, cos, tan, atan, atan2, exp, acos, asin });
