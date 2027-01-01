// From packages/sim/src/suspects.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class Suspects
    {
        /// <summary>Events that are about the suspect themself; only these get the suspect's `si` tag.</summary>
        internal static readonly JsSet<string> ABOUT_SUSPECT = new JsSet<string>(new List<string> {
            "exit",
            "shooter",
            "reach",
            "reveal",
            "beatSkipped",
            "tased",
            "getUp",
            "dropItem",
            "drop",
            "kneel",
            "fall",
            "down",
            "settled",
            "bledOut",
            "flee",
            "hide",
            "escaped",
            "takedown",
            "cuffed",
            "secured",
            "search",
            "aid",
            "stab",
        });

        internal static bool AboutSuspect(SimEvent e) =>
            ABOUT_SUSPECT.Has(e.type)
            || e.type == "speak"
            && Js.Same(e.who, "driver");

        /// <summary>
        /// Calls with more than one suspect. The suspect code (AI, orders, cuffing, shots) is written for
        /// `world.driver`; `asSuspect` runs a piece of it for an extra suspect by swapping that extra into
        /// `world.driver` for the duration, and tags the events about that suspect with their index (`si`).
        /// </summary>
        /// <summary>Every suspect on the call, main one first, even during an extra's turn.</summary>
        public static List<Driver> AllSuspects(World world)
        {
            return new List<Driver> { MainSuspect(world), Js.Spread(ExtraSuspects(world)) };
        }

        /// <summary>The call's main suspect, even during an extra's turn (when `world.driver` is that extra).</summary>
        public static Driver MainSuspect(World world)
        {
            return Js.Truthy(world.si) ? world.extras[(int)(world.si - 1)] : world.driver;
        }

        /// <summary>A shared line about the suspect whose turn it is, reworded when the call wrote her as a woman.</summary>
        public static string AboutSuspectText(World world, string text)
        {
            var driver = world.incident.roles.driver;
            var extras = world.incident.roles.extras;
            return SharedPronouns.AboutPerson(
                text,
                (Js.Truthy(world.si) ? (IShape23)extras?.At(world.si - 1) : driver)?.look?.sex
            );
        }

        /// <summary>The extra suspects in content order, even during one of their turns.</summary>
        public static List<Driver> ExtraSuspects(World world)
        {
            if (!Js.Truthy(world.si)) return world.extras;
            return world.extras.Map((x, k) => k == world.si - 1 ? world.driver : x);
        }

        /// <summary>The suspect with index `i` (0 = main, n = `extras[n - 1]`), outside any `asSuspect` turn.</summary>
        public static Driver SuspectAt(World world, double i)
        {
            return i == 0 ? world.driver : world.extras.At(i - 1);
        }

        /// <summary>Runs `fn` as suspect `i`. Index 0, or a call with no extras, just runs it.</summary>
        public static T AsSuspect<T>(World world, double i, Func<T> fn)
        {
            if (i <= 0 || world.si != 0) return fn();
            var k = i - 1;
            var main = world.driver;
            var extra = world.extras.At(k);
            if (extra == null) return fn();
            double from = world.events.Count;
            world.driver = extra;
            world.extras.Put(k, main);
            world.si = i;
            try
            {
                return fn();
            }
            finally
            {
                world.driver = main;
                world.extras.Put(k, extra);
                world.si = 0;
                for (double n = from; n < world.events.Count; n++)
                {
                    var e = world.events[(int)n];
                    // One that already names somebody (two men drawing at once) is about him.
                    if (AboutSuspect(e) && !(e.si != null && e.si != null)) e.si = i;
                }
            }
        }

        public static void AsSuspect(World world, double i, Action fn) =>
            AsSuspect(world, i, () => { fn(); return true; });

        /// <summary>
        /// Still someone to deal with: not cuffed, down, escaped, helped or dead. Dead counts whatever his pose:
        /// an untreated overdose dies sitting at the wheel, and used to hold the call (and the shift) open forever.
        /// </summary>
        public static bool Unresolved(Driver d) =>
            d.state != "cuffed"
            && d.state != "down"
            && !d.escaped
            && !d.aided
            && !d.bledOut;

        /// <summary>
        /// Which suspect an order from the current officer is for: the one most nearly in front of the
        /// officer's view, counting distance a little, among those within shouting range. Falls back to the
        /// main suspect.
        /// </summary>
        public static double TargetSuspect(World world)
        {
            if (world.extras.Count == 0) return 0;
            var o = world.officer;
            // The officer looks along -z rotated by yaw (see the player controller).
            var fx = -V8.Sin(o.yaw);
            var fz = -V8.Cos(o.yaw);
            double best = 0;
            var bestScore = double.PositiveInfinity;
            AllSuspects(world).ForAll(
                (d, i) =>
                {
                    if (d.escaped || d.hide?.phase == "down") return;
                    var dx = d.pos.x - o.pos.x;
                    var dz = d.pos.z - o.pos.z;
                    var dist = V8.Hypot(dx, dz);
                    if (dist > 25) return;
                    var cos = dist > 0.01 ? (dx * fx + dz * fz) / dist : 1;
                    var angle = V8.Acos(Math.Max(-1, Math.Min(1, cos)));
                    // Resolved suspects only get orders when they are right in front of you.
                    var score = angle + dist * 0.02 + (Unresolved(d) ? 0 : 0.6);
                    if (score < bestScore)
                    {
                        bestScore = score;
                        best = i;
                    }
                }
            );
            return best;
        }

        /// <summary>The suspect nearest the current officer (for hands-on things: cuffing, searching, first aid).</summary>
        public static double NearestSuspect(World world)
        {
            if (world.extras.Count == 0) return 0;
            var o = world.officer;
            double best = 0;
            var bestD = double.PositiveInfinity;
            AllSuspects(world).ForAll(
                (d, i) =>
                {
                    var dist = V8.Hypot(d.pos.x - o.pos.x, d.pos.z - o.pos.z);
                    if (dist < bestD)
                    {
                        bestD = dist;
                        best = i;
                    }
                }
            );
            return best;
        }
    }
}
