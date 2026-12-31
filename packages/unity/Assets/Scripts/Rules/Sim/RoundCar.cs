// From packages/sim/src/roundCar.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class RoundCar
    {
        /// <summary>How far from the side of a car somebody runs, so that their arms have room to swing (m).</summary>
        internal const double ROOM = 0.62;

        /// <summary>How fast they ease out to that (m/s).</summary>
        internal const double EASE = 1.6;

        internal static readonly XZ HALF = new XZ { x = 0.95, z = 2.4 };

        /// <summary>Does the straight line go through the car? Both ends in the car's own frame.</summary>
        internal static bool Through(XZ h, XZ a, XZ b)
        {
            var from = 0d;
            var to = 1d;
            foreach (var k in new List<string> { "x", "z" })
            {
                var d = b[k].Value - a[k].Value;
                if (Math.Abs(d) < 1e-6)
                {
                    if (Math.Abs(a[k].Value) >= h[k].Value) return false;
                    continue;
                }
                var p = (-h[k].Value - a[k].Value) / d;
                var q = (h[k].Value - a[k].Value) / d;
                from = Math.Max(from, Math.Min(p, q));
                to = Math.Min(to, Math.Max(p, q));
            }
            return from < to;
        }

        /// <summary>
        /// Paths know the level and not the cars. Somebody whose way goes through a parked car runs along it and round
        /// the nearer corner, instead of on the spot with their face against the paint (Eric, Dec 25: arms stay out of the
        /// fire truck), and whoever runs past one keeps an arm's length off. `was` is where they were before this step.
        /// </summary>
        public static void RoundCars(World world, Vec3 was, Vec3 p, Vec3 to, double speed)
        {
            if (to == null) return;
            foreach (var c in world.cars.Each())
            {
                var h = c.half ?? HALF;
                var a = EmsCrew.ToLocal(c, was);
                var gap = Math.Max(Math.Abs(a.x) - h.x, Math.Abs(a.z) - h.z);
                if (gap > ROOM || gap < 0) continue;
                var b = EmsCrew.ToLocal(c, to);
                // Going to the car itself, to a door or the hose: right up to it.
                if (Math.Max(Math.Abs(b.x) - h.x, Math.Abs(b.z) - h.z) < ROOM)
                {
                    if (!Through(h, a, b)) continue;
                }
                // Beside it, or at one of its ends?
                var part1 = Math.Abs(a.x) - h.x > Math.Abs(a.z) - h.z
                    ? new List<string> { "z", "x" }
                    : new List<string> { "x", "z" };
                var along = part1[0];
                var off = part1[1];
                var side = Js.Or(Js.Sign(a[off].Value), 1);
                var next = new Table<double?>(Js.ToTable<double?>(EmsCrew.ToLocal(c, p)));
                if (Through(h, a, b))
                {
                    var over = h[along].Value + ROOM;
                    double Way(double d) => Math.Abs(a[along].Value - d * over) + Math.Abs(b[along].Value - d * over);
                    next = new Table<double?>(Js.ToTable<double?>(a));
                    next[along] += (Way(1) <= Way(-1) ? 1 : -1) * speed * Types.DT;
                }
                next[off] = side * Math.Min(
                    h[off].Value + ROOM,
                    Math.Max(side * next[off].Value, side * a[off].Value + EASE * Types.DT)
                );
                var at = VehicleRules.CarPoint(c, Js.FromTable<XZ>(next));
                if (!EmsCrew.Standable(world, at)) continue;
                p.x = at.x;
                p.z = at.z;
                return;
            }
        }
    }
}
