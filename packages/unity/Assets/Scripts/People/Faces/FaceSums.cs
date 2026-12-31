using System;
using System.Globalization;
using System.Text;
using PaidLeave.Animals;

namespace PaidLeave.People
{
    /// What the faces need beyond `Animals.Sums`.
    static class FaceSums
    {
        public static double Clamp(double x) => Sums.Max(0, Sums.Min(1, x));
        /// From 0 at `a` to 1 at `b`, slow at both ends.
        public static double Ease(double a, double b, double x)
        {
            var k = Clamp((x - a) / (b - a));
            return k * k * (3 - 2 * k);
        }
        public static double Sign(double x) => x > 0 ? 1 : x < 0 ? -1 : x;

        /// What `>>> 0` makes of a whole number.
        public static uint Whole(double x) => unchecked((uint)(long)x);

        static int Top(double x) => (int)(BitConverter.DoubleToInt64Bits(x) >> 32);
        static double Power2(int k) => BitConverter.Int64BitsToDouble((long)(0x3ff + k) << 52);
        /// e to the x, less one: fdlibm's, as in V8 (see the notice in Animals/Sums.cs).
        static double Expm1(double x)
        {
            const double high = 6.93147180369123816490e-01, low = 1.90821492927058770002e-10;
            var hx = Top(x) & 0x7fffffff;
            var minus = x < 0;
            double c = 0;
            var k = 0;
            if (hx > 0x3fd62e42)
            {
                double hi, lo;
                if (hx < 0x3ff0a2b2)
                {
                    k = minus ? -1 : 1;
                    hi = x - k * high;
                    lo = k * low;
                }
                else
                {
                    k = (int)(1.44269504088896338700 * x + (minus ? -0.5 : 0.5));
                    hi = x - k * high;
                    lo = k * low;
                }
                x = hi - lo;
                c = hi - x - lo;
            }
            else if (hx < 0x3c900000) return x;
            var hfx = 0.5 * x;
            var hxs = x * hfx;
            var r1 = 1 + hxs * (-3.33333333333331316428e-02 + hxs * (1.58730158725481460165e-03 + hxs * (-7.93650757867487942473e-05 + hxs * (4.00821782732936239552e-06 + hxs * -2.01099218183624371326e-07))));
            var t = 3 - r1 * hfx;
            var e = hxs * ((r1 - t) / (6 - x * t));
            if (k == 0) return x - (x * e - hxs);
            e = x * (e - c) - c;
            e -= hxs;
            if (k == -1) return 0.5 * (x - e) - 0.5;
            if (k == 1) return x < -0.25 ? -2 * (e - (x + 0.5)) : 1 + 2 * (x - e);
            if (k <= -2 || k > 56) return (1 - (e - x)) * Power2(k) - 1;
            if (k < 20) return (1 - Power2(-k) - (e - x)) * Power2(k);
            return (x - (e + Power2(-k)) + 1) * Power2(k);
        }
        public static double Tanh(double x)
        {
            if (double.IsNaN(x)) return x;
            var ix = Top(x) & 0x7fffffff;
            double z = 1;
            if (ix < 0x40360000)
            {
                if (ix < 0x3e300000) return x;
                if (ix >= 0x3ff00000) z = 1 - 2 / (Expm1(2 * Math.Abs(x)) + 2);
                else
                {
                    var t = Expm1(-2 * Math.Abs(x));
                    z = -t / (t + 2);
                }
            }
            return x >= 0 ? z : -z;
        }

        /// A number as JavaScript writes it.
        public static string Text(double x)
        {
            if (x == 0) return "0";
            if (double.IsNaN(x)) return "NaN";
            if (double.IsInfinity(x)) return x > 0 ? "Infinity" : "-Infinity";
            var s = x.ToString("R", CultureInfo.InvariantCulture);
            var e = s.IndexOf('E');
            var size = Math.Abs(x);
            if (e < 0) return s;
            var power = int.Parse(s.Substring(e + 1), NumberStyles.AllowLeadingSign, CultureInfo.InvariantCulture);
            if (size < 1e-6 || size >= 1e21) return s.Substring(0, e) + (power < 0 ? "e-" : "e+") + Math.Abs(power).ToString(CultureInfo.InvariantCulture);
            var digits = s.Substring(0, e).Replace(".", "").Replace("-", "");
            var to = new StringBuilder(x < 0 ? "-" : "");
            if (power < 0) return to.Append("0.").Append('0', -power - 1).Append(digits).ToString();
            return to.Append(digits).Append('0', Math.Max(0, power + 1 - digits.Length)).ToString();
        }
    }
}
