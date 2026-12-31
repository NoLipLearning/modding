using System;

namespace PaidLeave.Replay
{
    /// The sums of packages/shared/src/math.ts, in doubles as JavaScript has them.
    public static class Num
    {
        public const double Tau = Math.PI * 2;
        public static double Clamp(double x, double a, double b) => Math.Max(a, Math.Min(b, x));
        public static double Lerp(double a, double b, double t) => a + (b - a) * t;
        /// Goes from `a` towards `b` the same way however many pictures a second there are.
        public static double Damp(double a, double b, double lambda, double dt) => Lerp(a, b, 1 - Math.Exp(-lambda * dt));
        public static double Wrap(double a)
        {
            while (a > Math.PI) a -= Tau;
            while (a < -Math.PI) a += Tau;
            return a;
        }
        public static double Hypot(double x, double y) => Math.Sqrt(x * x + y * y);
        public static double Hypot(double x, double y, double z) => Math.Sqrt(x * x + y * y + z * z);
        /// `Math.round`: a half goes up, also below nought. C#'s own rounds a half to the even one.
        public static double Round(double x) => Math.Floor(x + 0.5);
    }

    /// A place or a direction. A value, not an object: a copy never follows the one it was made from.
    public struct V3
    {
        public double x, y, z;
        public V3(double x, double y, double z) { this.x = x; this.y = y; this.z = z; }
        public static V3 operator +(V3 a, V3 b) => new V3(a.x + b.x, a.y + b.y, a.z + b.z);
        public static V3 operator -(V3 a, V3 b) => new V3(a.x - b.x, a.y - b.y, a.z - b.z);
        public static V3 operator *(V3 a, double s) => new V3(a.x * s, a.y * s, a.z * s);
        public static double Dot(V3 a, V3 b) => a.x * b.x + a.y * b.y + a.z * b.z;
        public static V3 Cross(V3 a, V3 b) => new V3(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x);
        public double Length() => Math.Sqrt(x * x + y * y + z * z);
        /// A direction of length nought stays as it is, as in three.js and in math.ts.
        public V3 Unit() { var l = Length(); return l == 0 ? this : this * (1 / l); }
        public static V3 Lerp(V3 a, V3 b, double k) => new V3(Num.Lerp(a.x, b.x, k), Num.Lerp(a.y, b.y, k), Num.Lerp(a.z, b.z, k));
        public override string ToString() => $"({x}, {y}, {z})";
    }
}
