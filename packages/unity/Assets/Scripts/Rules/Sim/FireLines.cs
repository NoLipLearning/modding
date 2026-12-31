// From packages/sim/src/fireLines.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// A line of fire: it runs along the ground, bit by bit, to the next thing that is going to burn, like a lit
    /// fuse. Water on the front of it stops it dead; water anywhere else only puts out what is behind.
    /// </summary>
    public sealed partial class FireLine
    {
        public double id;
        /// <summary>The first fire of the family it belongs to.</summary>
        public double root;
        /// <summary>The way it runs, a bit every `BIT` metres: x, z, x, z.</summary>
        public List<double> way;
        /// <summary>When each bit it has reached caught, or -1 once that is drowned.</summary>
        public List<double> lit;
        public double next;
        /// <summary>Water the front of it can still take.</summary>
        public double tough;
        public object to;
        /// <summary>No water stops this one.</summary>
        public bool? sure;
        /// <summary>It got there, or it was cut off.</summary>
        public string end;
    }

    public static class FireLines
    {
        public const double BIT = 0.45;

        /// <summary>How fast it runs (m/s), and how long each bit burns behind it (s).</summary>
        internal const double LINE_SPEED = 0.85;

        internal const double ENGINE_SPEED = 1.15;

        internal const double BURN_S = 10;

        /// <summary>Water this near the front of it lands on it, and this near the rest (metres).</summary>
        internal const double WET_R = 0.85;

        internal const double WET_TAIL = 0.4;

        /// <summary>Lays the way of a line over these corners, wandering a little like something spilled.</summary>
        public static List<double> Lay(Vec3 from, List<Vec3> corners, double seed)
        {
            var way = new List<double>();
            var a = from;
            double walked = 0;
            var next = BIT;
            foreach (var b in corners)
            {
                var d = V8.Hypot(b.x - a.x, b.z - a.z);
                if (d < 1e-3) continue;
                var ux = (b.x - a.x) / d;
                var uz = (b.z - a.z) / d;
                for (; next <= walked + d; next += BIT)
                {
                    var k = next - walked;
                    var off = 0.16 * V8.Sin(next * 1.9 + seed) * Math.Min(Math.Min(1, k), d - k);
                    way.Add(a.x + ux * k + uz * off);
                    way.Add(a.z + uz * k - ux * off);
                }
                walked += d;
                a = b;
            }
            return way;
        }

        public static double Bits(FireLine l) => (double)l.way.Count / 2;

        public static Vec3 BitAt(FireLine l, double k) =>
            new Vec3 { x = l.way[(int)(k * 2)], y = 0, z = l.way[(int)(k * 2 + 1)] };

        /// <summary>The front of it.</summary>
        public static Vec3 HeadOf(FireLine l) => BitAt(l, Math.Max(0d, l.lit.Count - 1));

        /// <summary>The line on its way to the fire engine just now.</summary>
        public static FireLine AtEngine(World world) =>
            world.fireLines?.Find(l => Js.Same(l.to, "engine") && !Js.Truthy(l.end));

        public static void DouseLines(World world, double x, double z, double much)
        {
            foreach (var l in world.fireLines ?? new List<FireLine>())
            {
                l.lit.ForAll(
                    (t, k) =>
                    {
                        var front = !Js.Truthy(l.end)
                        && k >= l.lit.Count - 2;
                        var off = V8.Hypot(l.way[(int)(k * 2)] - x, l.way[(int)(k * 2 + 1)] - z);
                        if (t < 0 || off > (front ? WET_R : WET_TAIL)) return;
                        if (!front) l.lit.Put(k, -1);
                        else if (l.sure != true && (l.tough -= much) <= 0)
                        {
                            l.lit.Put(k, -1);
                            l.end = "cut";
                        }
                    }
                );
            }
        }

        /// <summary>Runs them on. `there` is called with each one that has just arrived.</summary>
        public static void UpdateLines(World world, Action<FireLine> there)
        {
            var lines = world.fireLines;
            if (!Js.Truthy(lines?.Count)) return;
            foreach (var l in new List<FireLine>(lines))
            {
                if (!Js.Truthy(l.end) && world.t >= l.next)
                {
                    if (l.lit.Count >= Bits(l))
                    {
                        l.end = "there";
                        there(l);
                    }
                    else
                    {
                        l.lit.Add(world.t);
                        l.next = world.t + BIT / (Js.Same(l.to, "engine") ? ENGINE_SPEED : LINE_SPEED) - Types.DT / 2;
                        // Right under the bumper, and it finds nothing left to burn. They will call that a save.
                        if (Js.Same(l.to, "engine") && l.sure != true && l.lit.Count >= Bits(l) - 1) l.end = "cut";
                    }
                }
            }
            world.fireLines = lines.FindAll(
                l => !Js.Truthy(l.end)
                || l.lit.Exists(t => t >= 0 && world.t - t < BURN_S)
            );
            if (world.fireLines.Count == 0) world.fireLines = null;
        }

        /// <summary>How high each bit burns just now, for the picture: x, z, height, over and over.</summary>
        public static List<double> LineFrame(World world)
        {
            var @out = new List<double>();
            double R(double v) => Js.Round(v * 100) / 100;
            foreach (var l in world.fireLines ?? new List<FireLine>())
            {
                l.lit.ForAll(
                    (t, k) =>
                    {
                        var age = world.t - t;
                        if (t < 0 || age > BURN_S) return;
                        var front = !Js.Truthy(l.end) && k >= l.lit.Count - 3 ? 1.25 : 0.8;
                        var h = front * Math.Min(1, 0.25 + age / 0.35) * Math.Min(1, (BURN_S - age) / 2.5);
                        if (h > 0.02)
                        {
                            @out.Add(R(l.way[(int)(k * 2)]));
                            @out.Add(R(l.way[(int)(k * 2 + 1)]));
                            @out.Add(R(h));
                        }
                    }
                );
            }
            return @out;
        }
    }
}
