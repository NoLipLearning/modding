using System;

namespace PaidLeave.Sculpting
{
    /// Distances to simple shapes, negative inside (sdf.ts). Sums in double, as JavaScript does them, or the bodies would differ.
    public static class Sums
    {
        // Math.Max and Math.Min also look after NaN and signed zeros, which costs a call in Unity's runtime.
        public static double Max(double a, double b) => a > b ? a : b;
        public static double Min(double a, double b) => a < b ? a : b;
        public static double Max(double a, double b, double c) => Max(Max(a, b), c);
        public static double Min(double a, double b, double c) => Min(Min(a, b), c);
        public static double Max(double a, double b, double c, double d) => Max(Max(a, b), Max(c, d));
        public static double Abs(double a) => a < 0 ? -a : a;
        public static double Clamp01(double a) => a < 0 ? 0 : a > 1 ? 1 : a;
        /// `Math.hypot` to the last digit, as the browser game's engine works it out. A plain root is off in the last one now and then, and
        /// a point that lies exactly on the edge of a collar then ends up on its other side.
        public static double Hypot(double a, double b)
        {
            (a, b) = (Abs(a), Abs(b));
            double most = Max(a, b);
            if (most == 0) return 0;
            a /= most;
            b /= most;
            double first = a * a, second = b * b;
            // `first` is added to nothing, so there is nothing to make up for yet.
            return Math.Sqrt(first + second) * most;
        }
        public static double Hypot(double a, double b, double c)
        {
            (a, b, c) = (Abs(a), Abs(b), Abs(c));
            double most = Max(a, b, c);
            if (most == 0) return 0;
            a /= most;
            b /= most;
            c /= most;
            double first = a * a, second = b * b, sum = first + second, lost = sum - first - second;
            return Math.Sqrt(sum + (c * c - lost)) * most;
        }
        /// What a list of bytes in JavaScript makes of a number.
        public static byte ToByte(double a) => unchecked((byte)(int)a);
        /// `Math.round(a) | 0`.
        static int Whole(double a) => unchecked((int)(long)Math.Floor(a + 0.5));

        public static double Sph(double x, double y, double z, double cx, double cy, double cz, double r)
        {
            double dx = x - cx, dy = y - cy, dz = z - cz;
            return Math.Sqrt(dx * dx + dy * dy + dz * dz) - r;
        }

        /// Ellipsoid: an approximate distance, exact at the surface.
        public static double Ell(double x, double y, double z, double cx, double cy, double cz, double rx, double ry, double rz)
        {
            double dx = (x - cx) / rx, dy = (y - cy) / ry, dz = (z - cz) / rz;
            return (Math.Sqrt(dx * dx + dy * dy + dz * dz) - 1) * Min(rx, ry, rz);
        }

        /// Round cone: a capsule whose radius runs from `ra` at a to `rb` at b.
        public static double Cone(double px, double py, double pz, double ax, double ay, double az, double bx, double by, double bz, double ra, double rb)
        {
            double abx = bx - ax, aby = by - ay, abz = bz - az;
            double apx = px - ax, apy = py - ay, apz = pz - az;
            double t = Clamp01((apx * abx + apy * aby + apz * abz) / (abx * abx + aby * aby + abz * abz));
            double dx = apx - abx * t, dy = apy - aby * t, dz = apz - abz * t;
            return Math.Sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t);
        }

        /// Box with half sizes (hx, hy, hz) and edges rounded by `rad`.
        public static double Rbox(double px, double py, double pz, double cx, double cy, double cz, double hx, double hy, double hz, double rad)
        {
            double qx = Abs(px - cx) - hx + rad, qy = Abs(py - cy) - hy + rad, qz = Abs(pz - cz) - hz + rad;
            double ox = Max(qx, 0), oy = Max(qy, 0), oz = Max(qz, 0);
            return Math.Sqrt(ox * ox + oy * oy + oz * oz) + Min(Max(qx, Max(qy, qz)), 0) - rad;
        }

        /// The smaller of two, with a fillet of width `k` where they meet.
        public static double Smin(double a, double b, double k)
        {
            double h = Max(k - Abs(a - b), 0) / k;
            return Min(a, b) - h * h * k * 0.25;
        }

        public static uint Hash32(double a, double b)
        {
            unchecked
            {
                uint h = 2166136261;
                h = (h ^ (uint)Whole(a * 1000)) * 16777619;
                h ^= h >> 15;
                h = (h ^ (uint)Whole(b * 1000)) * 16777619;
                h ^= h >> 15;
                return h;
            }
        }

        /// The next number of the small generator (mulberry32) that stands at `a`.
        public static double Next(ref uint a)
        {
            unchecked
            {
                a += 0x6d2b79f5;
                uint t = a;
                t = (t ^ (t >> 15)) * (t | 1);
                t ^= t + (t ^ (t >> 7)) * (t | 61);
                return (t ^ (t >> 14)) / 4294967296.0;
            }
        }

        public static double Rnd(double i)
        {
            double s = Math.Sin(i * 12.9898) * 43758.5453;
            return s - Math.Floor(s);
        }

        /// Ragged noise, about -1 to 1 and mostly small.
        public static double Vnoise(double x, double y, double z) =>
            Math.Sin(x * 310 + Math.Sin(y * 270)) * Math.Sin(y * 290 + Math.Sin(z * 330)) * Math.Sin(z * 250 + x * 120);
    }
}
