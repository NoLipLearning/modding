using System;
using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    /// Worn things that lie on the body (straps, a cord, a badge, headphones round a neck) are fitted to the
    /// body they are on, not made for one build: `depth` says how far any spot is outside this very body, and
    /// whatever would sink into a belly or a chest is moved out until it lies on top. Strips bend with the
    /// surface; stiff things move as one piece. New worn things should use these instead of numbers that
    /// happen to clear one person. Checked by test/hatFit.test.ts.
    public sealed class BodyFit
    {
        /// How far outside the body a spot of the joint's own space is (negative: inside).
        public Func<Vector3, double> depth;
    }

    public static partial class BodyFits
    {
        /// How high the neck is above the middle of the back (`RIG.neckY` in the rules).
        public const double NECK = 0.47;
        /// Nobody there: everything stays as it was made.
        public static readonly BodyFit NO_BODY = new BodyFit { depth = _ => 1 };
        /// The body only knows how far off a spot is when it is this near; further off is just "clear".
        internal static readonly double NEAR = 0.015;
        internal static readonly double E = 0.006;
        internal static readonly Vector3 _g = new Vector3();
        /// Moves `p` out of the body until it is `clear` of it: along `way`, or else the shortest way.
        internal static Vector3 Out(BodyFit fit, Vector3 p, double clear, Vector3 way = null)
        {
            double near = Math.Min(clear, NEAR);
            for (var n = 0; n < 48; n++)
            {
                double d = fit.depth(p);
                if (d >= near)
                    break;
                if (way != null)
                {
                    p.AddScaledVector(way, Math.Max(0.003, (near - d) * 0.8));
                    continue;
                }
                var x = p.x;
                var y = p.y;
                var z = p.z;
                _g.Set(fit.depth(new Vector3(x + E, y, z)) - fit.depth(new Vector3(x - E, y, z)),
                    fit.depth(new Vector3(x, y + E, z)) - fit.depth(new Vector3(x, y - E, z)), fit.depth(new Vector3(x, y, z + E)) - fit.depth(new Vector3(x, y, z - E)));
                if (_g.LengthSq() < 1e-9)
                    _g.Set(0, 0, Js.Or(Math.Sign(z), 1));
                p.AddScaledVector(_g.Normalize(), Math.Max(0.002, near - d));
            }
            // The rest of the way, for something thick.
            if (clear > near)
                p.AddScaledVector(way ?? _g.Set(p.x, 0, p.z).Normalize(), clear - near);
            return p;
        }
        /// Lays a shape over the body: `middle` is the line a corner belongs to, which moves and takes it along.
        public static BufferGeometry Lay(BodyFit fit, BufferGeometry geo, double clear, Func<Vector3, Vector3> middle, Vector3 way = null)
        {
            var p2 = geo.attributes["position"];
            var at = new Vector3();
            for (var i = 0; i < p2.count; i++)
            {
                at.FromBufferAttribute(p2, i);
                var from = middle(at.Clone());
                at.Add(Out(fit, from.Clone(), clear, way).Sub(from));
                p2.SetXYZ(i, at.x, at.y, at.z);
            }
            geo.ComputeVertexNormals();
            return geo;
        }
        /// A strap, cord or piece of cloth: a thin box that follows the body, its thinnest side lying on it.
        public static BufferGeometry Strap(BodyFit fit, (double, double, double) size, (double, double, double) c_, (double, double, double)? d_ = null)
        {
            var (x, y, z) = c_;
            var (rx, ry, rz) = (d_ ?? (0, 0, 0));
            double Cuts(double s) => Math.Max(1, Math.Ceiling(s / 0.03));
            var least = Js.Min(size.Item1, size.Item2, size.Item3);
            var thin = size.Item1 == least ? 0 : size.Item2 == least ? 1 : 2;
            var to = new Matrix4().MakeRotationFromEuler(new Euler(rx, ry, rz, "YXZ")).SetPosition(x, y, z);
            var back = to.Clone().Invert();
            var geo = new BoxGeometry(size.Item1, size.Item2, size.Item3, Cuts(size.Item1), Cuts(size.Item2), Cuts(size.Item3)).ApplyMatrix4(to);
            // Out the way the strip faces (away from the backbone), so its lines stay straight seen from there.
            var way = new Vector3().SetComponent(thin, 1).TransformDirection(to);
            if (way.Dot(new Vector3(x, y - 0.25, z)) < 0)
                way.Negate();
            return Lay(fit, geo, Js.Of(size, (int)thin) / 2 + 0.005, p => p.ApplyMatrix4(back).SetComponent(thin, 0).ApplyMatrix4(to), Math.Abs(way.y) < 0.5 ? way : null);
        }
        /// How far a stiff thing must move along `dir` for all of these spots to be clear of the body.
        public static double Shove(BodyFit fit, List<(double, double, double)> spots, (double, double, double) dir, double clear = 0.004)
        {
            var way = new Vector3(dir.Item1, dir.Item2, dir.Item3).Normalize();
            double near = Math.Min(clear, NEAR);
            double k = 0;
            for (var n = 0; n < 60; n++)
            {
                double worst = near;
                foreach (var s in spots)
                    worst = Math.Min(worst, fit.depth(new Vector3(s.Item1, s.Item2, s.Item3).AddScaledVector(way, k)));
                if (worst >= near)
                    break;
                k += Math.Max(0.004, near - worst);
            }
            return k + clear - near;
        }
        /// A loose thing hanging round the body (a gown): it bulges straight out wherever the body does, by `most` at the sides (past that it would stand out over the arms) and twice that in front.
        public static double SwellBy(BodyFit fit, (double, double, double) b_, double clear, double most)
        {
            var (x, y, z) = b_;
            return Math.Min(most * (1 + Math.Abs(z) / Js.Hypot(x, z)), Shove(fit, new List<(double, double, double)> { (x, y, z) }, (x, 0, z), clear));
        }
        public static BufferGeometry Swell(BodyFit fit, BufferGeometry geo, double clear, double most)
        {
            var p = geo.attributes["position"];
            for (var i = 0; i < p.count; i++)
            {
                var (x, y, z) = (p.GetX(i), p.GetY(i), p.GetZ(i));
                double r = Js.Hypot(x, z);
                if (r < 0.05)
                    continue;
                double k = 1 + SwellBy(fit, (x, y, z), clear, most) / r;
                p.SetXYZ(i, x * k, y, z * k);
            }
            geo.ComputeVertexNormals();
            return geo;
        }
        /// The corners, edges and middles of a flat patch facing z, to `shove` a stiff thing by.
        public static List<(double, double, double)> Patch(double x, double y, double z, double w, double h)
        {
            var spots = new List<(double, double, double)>();
            for (var i = 0; i <= 4; i++)
            {
                for (var j = 0; j <= 4; j++)
                    spots.Push((x + w * ((double)i / 4 - 0.5), y + h * ((double)j / 4 - 0.5), z));
            }
            return spots;
        }
    }
}
