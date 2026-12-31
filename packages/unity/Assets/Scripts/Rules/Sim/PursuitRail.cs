// From packages/sim/src/pursuitRail.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class SpikePoint
    {
        public string id;
        public string name;
        public XZ at;
        public List<XZ> path;
    }

    public sealed partial class Rail
    {
        /// <summary>Points every `DS` metres along the rounded path.</summary>
        public double[] x;
        public double[] z;
        /// <summary>Speed at each point, and the time the runner reaches it.</summary>
        public double[] v;
        public double[] t;
        public double total;
        /// <summary>Distance along the path of the spike point, and when the runner gets there.</summary>
        public double sAt;
        public double tAt;
        /// <summary>Where each straight starts, with what the radio calls it.</summary>
        public List<RailLegs> legs;
    }

    public sealed partial class RailLegs
    {
        public double s;
        public string street;
        public string way;
    }

    public sealed partial class PursuitRailShape
    {
        public double x;
        public double z;
        public double yaw;
        public double v;
    }

    public static class PursuitRail
    {
        /// <summary>The runner's speed on a straight and through a corner (m/s; 22 is about 80 km/h).</summary>
        public const double RUN_SPEED = 22;

        internal const double CORNER_SPEED = 10;

        internal const double CORNER_R = 8;

        internal const double BRAKE = 9;

        internal const double ACCEL = 5;

        public const double DS = 0.5;

        internal static readonly WeakMap<object, JsMap<string, Rail>> rails = new WeakMap<object, JsMap<string, Rail>>();

        internal static string StreetAt(Level level, XZ p, bool alongX)
        {
            var best = "the road";
            double bestFit = -1;
            foreach (var s in level.surfaces ?? new List<LevelSurfaces>())
            {
                if (s.kind != "road" || !Js.Truthy(s.name)) continue;
                var a = s.area;
                if (p.x < a.minX || p.x > a.maxX || p.z < a.minZ || p.z > a.maxZ) continue;
                // Where two roads cross, it is the one that runs the way the car is going.
                double fit = a.maxX - a.minX > a.maxZ - a.minZ == alongX ? 2 : 1;
                if (fit > bestFit)
                {
                    best = s.name;
                    bestFit = fit;
                }
            }
            return best;
        }

        /// <summary>The rounded path, its speed curve and its timetable for one spike point (worked out once).</summary>
        public static Rail RailOf(Level level, SpikePoint point)
        {
            var byPoint = rails.Get(level);
            if (byPoint == null) rails.Set(level, byPoint = new JsMap<string, Rail>());
            var had = byPoint.Get(point.id);
            if (had != null) return had;
            var pts = point.path;
            // 1. Straights joined by arcs: walk the corners, cutting each one `CORNER_R` short.
            var xs = new List<double>();
            var zs = new List<double>();
            var cap = new List<double>();
            var legs = new List<RailLegs>();
            double carry = 0;
            void Lay(XZ from, XZ to, double limit)
            {
                var len = V8.Hypot(to.x - from.x, to.z - from.z);
                var d = carry;
                for (; d < len; d += DS)
                {
                    xs.Add(from.x + (to.x - from.x) * d / len);
                    zs.Add(from.z + (to.z - from.z) * d / len);
                    cap.Add(limit);
                }
                carry = d - len;
            }
            var at = pts[0];
            for (int i = 1; i < pts.Count; i++)
            {
                var b = pts[i];
                var a = pts[i - 1];
                var c = pts.At(i + 1);
                var len = V8.Hypot(b.x - a.x, b.z - a.z);
                var ux = (b.x - a.x) / len;
                var uz = (b.z - a.z) / len;
                var alongX = Math.Abs(ux) > Math.Abs(uz);
                var mid = new XZ { x = (a.x + b.x) / 2, z = (a.z + b.z) / 2 };
                legs.Add(
                    new RailLegs {
                        s = xs.Count * DS,
                        street = StreetAt(level, mid, alongX),
                        way = alongX ? (ux > 0 ? "eastbound" : "westbound") : uz > 0 ? "northbound" : "southbound",
                    }
                );
                if (c == null)
                {
                    Lay(at, b, RUN_SPEED);
                    break;
                }
                var len2 = V8.Hypot(c.x - b.x, c.z - b.z);
                var r = Math.Min(Math.Min(CORNER_R, len / 2), len2 / 2);
                var inPt = new XZ { x = b.x - ux * r, z = b.z - uz * r };
                var outPt = new XZ { x = b.x + (c.x - b.x) / len2 * r, z = b.z + (c.z - b.z) / len2 * r };
                Lay(at, inPt, RUN_SPEED);
                // The corner itself: a curve from the way in to the way out, bending at the corner point.
                var steps = Math.Max(2, Math.Ceiling(r * 1.6 / DS));
                var prev = inPt;
                for (int k = 1; k <= steps; k++)
                {
                    var u = k / steps;
                    var q = new XZ {
                        x = (1 - u) * (1 - u) * inPt.x + 2 * u * (1 - u) * b.x + u * u * outPt.x,
                        z = (1 - u) * (1 - u) * inPt.z + 2 * u * (1 - u) * b.z + u * u * outPt.z,
                    };
                    Lay(prev, q, CORNER_SPEED);
                    prev = q;
                }
                at = outPt;
            }
            double n = xs.Count;
            // 2. The speed curve: brake in time for each corner and for the end, pull away after.
            var v = Js.F64(cap);
            v[(int)(n - 1)] = 0;
            for (double i = n - 2; i >= 0; i--)
                v[(int)i] = Math.Min(v[(int)i], Math.Sqrt(V8.Pow(v[(int)(i + 1)], 2) + 2 * BRAKE * DS));
            for (int i = 1; i < n; i++) v[i] = Math.Min(v[i], Math.Sqrt(V8.Pow(v[i - 1], 2) + 2 * ACCEL * DS));
            // 3. The timetable.
            var t = new double[(int)n];
            for (int i = 1; i < n; i++) t[i] = t[i - 1] + DS / Math.Max(0.6, (v[i - 1] + v[i]) / 2);
            // 4. Where on it the spike point is.
            double iAt = 0;
            var dAt = double.PositiveInfinity;
            for (int i = 0; i < n; i++)
            {
                var d = V8.Pow(xs[i] - point.at.x, 2) + V8.Pow(zs[i] - point.at.z, 2);
                if (d < dAt)
                {
                    dAt = d;
                    iAt = i;
                }
            }
            var rail = new Rail {
                x = Js.F64(xs),
                z = Js.F64(zs),
                v = v,
                t = t,
                total = (n - 1) * DS,
                sAt = iAt * DS,
                tAt = t[(int)iAt],
                legs = legs,
            };
            byPoint.Set(point.id, rail);
            return rail;
        }

        /// <summary>Distance along the path at `tau` seconds after the runner comes onto it.</summary>
        public static double SAtTime(Rail rail, double tau)
        {
            if (tau <= 0) return 0;
            double n = rail.t.Length;
            if (tau >= rail.t[(int)(n - 1)]) return rail.total;
            double lo = 0;
            var hi = n - 1;
            while (hi - lo > 1)
            {
                var m = Js.Shr(lo + hi, 1);
                if (rail.t[(int)m] <= tau) lo = m;
                else hi = m;
            }
            var span = Js.Or(rail.t[(int)hi] - rail.t[(int)lo], 1);
            return (lo + (tau - rail.t[(int)lo]) / span) * DS;
        }

        /// <summary>Where and which way a car is at distance `s` along the path, and how fast the timetable has it going.</summary>
        public static PursuitRailShape PoseAt(Rail rail, double s)
        {
            double n = rail.x.Length;
            var f = Math.Max(0, Math.Min(n - 1.001, s / DS));
            var i = Math.Floor(f);
            var k = f - i;
            var j = Math.Min(n - 1, i + 1);
            var a = Math.Max(0, i - 1);
            var b = Math.Min(n - 1, i + 2);
            return new PursuitRailShape {
                x = rail.x[(int)i] + (rail.x[(int)j] - rail.x[(int)i]) * k,
                z = rail.z[(int)i] + (rail.z[(int)j] - rail.z[(int)i]) * k,
                yaw = V8.Atan2(rail.x[(int)b] - rail.x[(int)a], rail.z[(int)b] - rail.z[(int)a]),
                v = rail.v[(int)i] + (rail.v[(int)j] - rail.v[(int)i]) * k,
            };
        }

        /// <summary>The level's spike points (none on a level without them).</summary>
        public static List<SpikePoint> SpikePoints(Level level) => level.spikePoints ?? new List<SpikePoint>();
    }
}
