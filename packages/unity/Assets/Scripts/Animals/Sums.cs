using System;
using System.Runtime.CompilerServices;

namespace PaidLeave.Animals
{
    /// Sines, cosines and powers of e worked out digit for digit as the browser and bridge/sums.ts do. An animal that falls
    /// is worked out step upon step, so another last digit would soon have it lie differently from the browser's.
    ///
    /// ====================================================
    /// Copyright (C) 1993 by Sun Microsystems, Inc. All rights reserved.
    ///
    /// Developed at SunSoft, a Sun Microsystems, Inc. business.
    /// Permission to use, copy, modify, and distribute this
    /// software is freely granted, provided that this notice
    /// is preserved.
    /// ====================================================
    public static class Sums
    {
        public const double Pi = Math.PI, Tau = Math.PI * 2;

        [MethodImpl(MethodImplOptions.AggressiveInlining)] public static double Min(double a, double b) => a < b ? a : b;
        [MethodImpl(MethodImplOptions.AggressiveInlining)] public static double Max(double a, double b) => a > b ? a : b;
        [MethodImpl(MethodImplOptions.AggressiveInlining)] public static double Abs(double a) => Math.Abs(a);
        [MethodImpl(MethodImplOptions.AggressiveInlining)] public static double Sqrt(double a) => Math.Sqrt(a);
        [MethodImpl(MethodImplOptions.AggressiveInlining)] public static double Floor(double a) => Math.Floor(a);
        public static double Pow(double a, double b) => Math.Pow(a, b);
        public static double Square(double a) => a * a;
        public static double Clamp(double v, double least, double most) => Max(least, Min(most, v));
        /// As the browser rounds: a half goes up.
        public static int Round(double a) => (int)Math.Floor(a + 0.5);
        public static double Mix(double a, double b, double t) => a + (b - a) * t;
        /// The same, in the order three.js works it out.
        public static double Lerp(double a, double b, double t) => (1 - t) * a + t * b;
        public static double Smooth(double x, double from, double to)
        {
            if (x <= from) return 0;
            if (x >= to) return 1;
            x = (x - from) / (to - from);
            return x * x * (3 - 2 * x);
        }

        /// How V8 adds up a hypotenuse.
        public static double Hypot(double x, double y)
        {
            x = Math.Abs(x);
            y = Math.Abs(y);
            var most = x > y ? x : y;
            if (most == 0) return 0;
            double sum = 0, left = 0;
            Add(x / most, ref sum, ref left);
            Add(y / most, ref sum, ref left);
            return Math.Sqrt(sum) * most;
        }
        public static double Hypot(double x, double y, double z)
        {
            x = Math.Abs(x);
            y = Math.Abs(y);
            z = Math.Abs(z);
            var most = x > y ? x : y;
            if (z > most) most = z;
            if (most == 0) return 0;
            double sum = 0, left = 0;
            Add(x / most, ref sum, ref left);
            Add(y / most, ref sum, ref left);
            Add(z / most, ref sum, ref left);
            return Math.Sqrt(sum) * most;
        }
        [MethodImpl(MethodImplOptions.AggressiveInlining)]
        static void Add(double n, ref double sum, ref double left)
        {
            var more = n * n - left;
            var next = sum + more;
            left = next - sum - more;
            sum = next;
        }

        /// The upper half of a number's 64 bits.
        [MethodImpl(MethodImplOptions.AggressiveInlining)] static int Top(double x) => (int)(BitConverter.DoubleToInt64Bits(x) >> 32);
        [MethodImpl(MethodImplOptions.AggressiveInlining)] static double From(int top) => BitConverter.Int64BitsToDouble((long)top << 32);
        static int Size(double x) => (Top(x) >> 20) & 0x7ff;

        /// The sine of x + y, for x up to a quarter of pi; y is what did not fit into x.
        static double SmallSin(double x, double y)
        {
            if ((Top(x) & 0x7fffffff) < 0x3e400000) return x;
            var z = x * x;
            var v = z * x;
            var r = 8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10)));
            const double s = -1.66666666666666324348e-1;
            return y == 0 ? x + v * (s + z * r) : x - (z * (0.5 * y - v * r) - y - v * s);
        }
        static double SmallCos(double x, double y)
        {
            var top = Top(x) & 0x7fffffff;
            if (top < 0x3e400000) return 1;
            var z = x * x;
            var r = z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.0875723212981748279e-9 + z * -1.13596475577881948265e-11)))));
            if (top < 0x3fd33333) return 1 - (0.5 * z - (z * r - x * y));
            var q = top > 0x3fe90000 ? 0.28125 : From(top - 0x00200000);
            return 1 - q - (0.5 * z - q - (z * r - x * y));
        }

        // Half of pi in three pieces, each with what is left of it after that.
        const double P1 = 1.57079632673412561417, P1T = 6.07710050650619224932e-11, P2 = 6.0771005063039659766e-11, P2T = 2.02226624879595063154e-21, P3 = 2.0222662487111664558e-21, P3T = 8.47842766036889956997e-32;
        /// Takes off as many halves of pi as fit and says how many it were.
        static int Quarter(double x, out double rest, out double more)
        {
            var t = Math.Abs(x);
            var n = 1;
            double x0, x1;
            if (t < From(0x4002d97c))
            {
                var z = t - P1;
                var less = P1T;
                if (Top(t) == 0x3ff921fb) { z -= P2; less = P2T; }
                x0 = z - less;
                x1 = z - x0 - less;
            }
            else
            {
                n = (int)(t * 6.36619772367581382433e-1 + 0.5);
                var r = t - n * P1;
                var w = n * P1T;
                x0 = r - w;
                if (Size(t) - Size(x0) > 16)
                {
                    var was = r;
                    w = n * P2;
                    r = was - w;
                    w = n * P2T - (was - r - w);
                    x0 = r - w;
                    if (Size(t) - Size(x0) > 49)
                    {
                        was = r;
                        w = n * P3;
                        r = was - w;
                        w = n * P3T - (was - r - w);
                        x0 = r - w;
                    }
                }
                x1 = r - x0 - w;
            }
            rest = x < 0 ? -x0 : x0;
            more = x < 0 ? -x1 : x1;
            return x < 0 ? -n : n;
        }

        const int QuarterPi = 0x3fe921fc;
        /// Beyond this fdlibm goes another way. No angle in the game comes near.
        const double Far = 500000;
        public static double Sin(double x)
        {
            if ((Top(x) & 0x7fffffff) < QuarterPi) return SmallSin(x, 0);
            if (!(Math.Abs(x) < Far)) return Math.Sin(x);
            var n = Quarter(x, out var a, out var b) & 3;
            var v = (n & 1) != 0 ? SmallCos(a, b) : SmallSin(a, b);
            return (n & 2) != 0 ? -v : v;
        }
        public static double Cos(double x)
        {
            if ((Top(x) & 0x7fffffff) < QuarterPi) return SmallCos(x, 0);
            if (!(Math.Abs(x) < Far)) return Math.Cos(x);
            var n = Quarter(x, out var a, out var b) & 3;
            var v = (n & 1) != 0 ? SmallSin(a, b) : SmallCos(a, b);
            return n == 1 || n == 2 ? -v : v;
        }

        static double Atan(double x)
        {
            if (double.IsNaN(x)) return x;
            var hx = Top(x);
            var ix = hx & 0x7fffffff;
            if (ix >= 0x44100000) return hx > 0 ? 1.57079632679489655800 + 6.12323399573676603587e-17 : -1.57079632679489655800 - 6.12323399573676603587e-17;
            double hi = 0, lo = 0;
            var whole = false;
            if (ix < 0x3fdc0000)
            {
                if (ix < 0x3e400000) return x;
                whole = true;
            }
            else
            {
                x = Math.Abs(x);
                if (ix < 0x3fe60000) (hi, lo, x) = (4.63647609000806093515e-1, 2.26987774529616870924e-17, (2 * x - 1) / (2 + x));
                else if (ix < 0x3ff30000) (hi, lo, x) = (7.85398163397448278999e-1, 3.06161699786838301793e-17, (x - 1) / (x + 1));
                else if (ix < 0x40038000) (hi, lo, x) = (9.82793723247329054082e-1, 1.39033110312309984516e-17, (x - 1.5) / (1 + 1.5 * x));
                else (hi, lo, x) = (1.57079632679489655800, 6.12323399573676603587e-17, -1 / x);
            }
            var z = x * x;
            var w = z * z;
            var s1 = z * (3.33333333333329318027e-1 + w * (1.42857142725034663711e-1 + w * (9.09088713343650656196e-2 + w * (6.66107313738753120669e-2 + w * (4.97687799461593236017e-2 + w * 1.62858201153657823623e-2)))));
            var s2 = w * (-1.99999999998764832476e-1 + w * (-1.11111104054623557880e-1 + w * (-7.69187620504482999495e-2 + w * (-5.83357013379057348645e-2 + w * -3.65315727442169155270e-2))));
            if (whole) return x - x * (s1 + s2);
            var r = hi - (x * (s1 + s2) - lo - x);
            return hx < 0 ? -r : r;
        }
        public static double Atan2(double y, double x)
        {
            const double low = 1.2246467991473532e-16;
            if (double.IsNaN(x) || double.IsNaN(y)) return double.NaN;
            if (double.IsInfinity(x) || double.IsInfinity(y)) return Math.Atan2(y, x);
            if (x == 1) return Atan(y);
            var m = (Top(y) < 0 ? 1 : 0) + (Top(x) < 0 ? 2 : 0);
            if (y == 0) return m < 2 ? y : m == 2 ? Pi : -Pi;
            if (x == 0) return y < 0 ? -Pi / 2 : Pi / 2;
            var k = ((Top(y) & 0x7fffffff) - (Top(x) & 0x7fffffff)) >> 20;
            double z;
            if (k > 60) { z = Pi / 2 + 0.5 * low; m &= 1; }
            else if (x < 0 && k < -60) z = 0;
            else z = Atan(Math.Abs(y / x));
            return m == 0 ? z : m == 1 ? -z : m == 2 ? Pi - (z - low) : z - low - Pi;
        }

        const double HalfLow = 6.12323399573676603587e-17;
        static double Part(double z) =>
            z * (1.66666666666666657415e-1 + z * (-3.25565818622400915405e-1 + z * (2.01212532134862925881e-1 + z * (-4.00555345006794114027e-2 + z * (7.91534994289814532176e-4 + z * 3.47933107596021167570e-5)))))
            / (1 + z * (-2.40339491173441421878 + z * (2.02094576023350569471 + z * (-6.88283971605453293030e-1 + z * 7.70381505559019352791e-2))));
        public static double Acos(double x)
        {
            if (!(Math.Abs(x) <= 1)) return double.NaN;
            if (Math.Abs(x) == 1) return x > 0 ? 0 : Pi + 2 * HalfLow;
            var ix = Top(x) & 0x7fffffff;
            if (ix < 0x3fe00000) return ix <= 0x3c600000 ? Pi / 2 + HalfLow : Pi / 2 - (x - (HalfLow - x * Part(x * x)));
            if (x < 0)
            {
                var y = (1 + x) * 0.5;
                var r = Math.Sqrt(y);
                return Pi - 2 * (r + (Part(y) * r - HalfLow));
            }
            var z = (1 - x) * 0.5;
            var s = Math.Sqrt(z);
            var f = From(Top(s));
            return 2 * (f + (Part(z) * s + (z - f * f) / (s + f)));
        }

        /// For powers that shrink something: never beyond what fits.
        public static double Exp(double x)
        {
            var hx = Top(x) & 0x7fffffff;
            var minus = x < 0;
            if (double.IsNaN(x) || x > 700 || x < -700) return Math.Exp(x);
            double hi = 0, lo = 0;
            var k = 0;
            if (hx > 0x3fd62e42)
            {
                if (hx < 0x3ff0a2b2)
                {
                    if (x == 1) return Math.E;
                    hi = x - (minus ? -1 : 1) * 6.9314718036912381649e-1;
                    lo = (minus ? -1 : 1) * 1.90821492927058770002e-10;
                    k = minus ? -1 : 1;
                }
                else
                {
                    k = (int)(1.442695040888963387 * x + (minus ? -0.5 : 0.5));
                    hi = x - k * 6.9314718036912381649e-1;
                    lo = k * 1.90821492927058770002e-10;
                }
                x = hi - lo;
            }
            else if (hx < 0x3e300000) return 1 + x;
            var t = x * x;
            var c = x - t * (1.66666666666666019037e-1 + t * (-2.77777777770155933842e-3 + t * (6.61375632143793436117e-5 + t * (-1.65339022054652515390e-6 + t * 4.13813679705723846039e-8))));
            if (k == 0) return 1 - (x * c / (c - 2) - x);
            return (1 - (lo - x * c / (2 - c) - hi)) * From(0x3ff00000 + (k << 20));
        }
    }
}
