// From packages/shared/src/math.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public partial class Vec3
    {
        public double y;
    }

    public static class SharedMath
    {
        public static Vec3 Add(Vec3 a, Vec3 b) => new Vec3 { x = a.x + b.x, y = a.y + b.y, z = a.z + b.z };

        public static Vec3 Sub(Vec3 a, Vec3 b) => new Vec3 { x = a.x - b.x, y = a.y - b.y, z = a.z - b.z };

        public static Vec3 Scale(Vec3 a, double s) => new Vec3 { x = a.x * s, y = a.y * s, z = a.z * s };

        public static double Dot(Vec3 a, Vec3 b) => a.x * b.x + a.y * b.y + a.z * b.z;

        public static double Len(Vec3 a) => V8.Hypot(a.x, a.y, a.z);

        public static Vec3 Normalize(Vec3 a)
        {
            var l = Js.Or(Len(a), 1);
            return new Vec3 { x = a.x / l, y = a.y / l, z = a.z / l };
        }

        public static double Dist2d(Vec3 a, Vec3 b) => V8.Hypot(a.x - b.x, a.z - b.z);

        public static double Clamp(double x, double a, double b) => Math.Max(a, Math.Min(b, x));

        public static double Lerp(double a, double b, double t) => a + (b - a) * t;

        /// <summary>Frame-rate independent exponential approach of `a` toward `b`.</summary>
        public static double Damp(double a, double b, double lambda, double dt) => Lerp(a, b, 1 - V8.Exp(-lambda * dt));

        public static double WrapAngle(double a)
        {
            var r = a;
            while (r > Math.PI) r -= Math.PI * 2;
            while (r < -Math.PI) r += Math.PI * 2;
            return r;
        }
    }
}
