// From packages/sim/src/muck.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Muck
    {
        public double wears;
        public double alone;
        public double clears;
        public double reach;
    }

    public sealed partial class MuckRulesMuck
    {
        public string what;
        public double at;
    }

    public sealed partial class LensMuck
    {
        public string what;
        public double k;
    }

    public static class MuckRules
    {
        /// <summary>
        /// Something all over an officer's bodycam (`splat` on a scene's step, docs/scenes.md): the dye pack of a bank,
        /// a cloud of powdered sugar. Whoever stood too close can hardly see. A partner wipes it off with the use key
        /// at once; alone it clears by itself, a little sooner, so nobody is ever stuck behind it.
        /// </summary>
        public static readonly Muck MUCK = new Muck { wears = 16, alone = 7, clears = 3, reach = 1.7 };

        /// <summary>How long it stays on by itself.</summary>
        internal static double Lasts(World w) => CrewRules.CrewSize(w) > 1 ? MUCK.wears : MUCK.alone;

        /// <summary>Every officer within `range` metres of it gets it on the lens.</summary>
        public static void Splat(World world, string what, Vec3 at, double range)
        {
            world.officers.ForAll(
                (o, oi) =>
                {
                    if (o.ai != null
                        || o.away == true
                        || !o.alive
                        || o.seated == true
                        || SharedMath.Dist2d(o.pos, at) > range)
                        return;
                    o.muck = new MuckRulesMuck { what = what, at = world.t };
                    world.events.Add(
                        new SimEvent {
                            t = world.t,
                            type = "splat",
                            what = what,
                            @for = Lasts(world),
                            oi = oi > 0 ? oi : (double?)null,
                        }
                    );
                }
            );
        }

        /// <summary>Clears by itself, once a tick.</summary>
        public static void UpdateMuck(World world)
        {
            foreach (var o in world.officers.Each())
                if (o.muck != null && world.t - o.muck.at >= Lasts(world)) o.muck = null;
        }

        /// <summary>The partner in front of this officer who can't see for the stuff.</summary>
        public static Officer MuckyMate(World w)
        {
            if (!w.officer.alive) return null;
            return CrewRules.OnDuty(w).Find(
                o => o != w.officer
                && o.muck != null
                && SharedMath.Dist2d(o.pos, w.officer.pos) < MUCK.reach
            );
        }

        /// <summary>The use key: a sleeve over their lens.</summary>
        public static bool WipeMate(World world)
        {
            var o = MuckyMate(world);
            if (o == null) return false;
            o.muck = null;
            double oi = world.officers.IndexOf(world.officer);
            world.events.Add(
                new SimEvent {
                    t = world.t,
                    type = "wiped",
                    who = (double)world.officers.IndexOf(o),
                    oi = oi > 0 ? oi : (double?)null,
                }
            );
            return true;
        }

        /// <summary>What is on the lens of officer `me` at `t`, 1 all over to 0 gone, read from what happened (play and video alike).</summary>
        public static LensMuck MuckAt(List<SimEvent> events, double me, double t)
        {
            for (int i = events.Count - 1; i >= 0; i--)
            {
                var e = events[i];
                if (e.t > t) continue;
                if (t - e.t > MUCK.wears) return null;
                if (e.type == "wiped" && Js.Same(e.who, me))
                {
                    // The sleeve goes over it: gone in a moment.
                    var was = MuckAt(events.Slice(0, i), me, e.t);
                    var k = 1 - (t - e.t) / 0.35;
                    return was != null && k > 0 ? new LensMuck { what = was.what, k = was.k * k } : null;
                }
                if (e.type == "splat" && (e.oi ?? 0) == me)
                {
                    var left = e.@for.Value - (t - e.t);
                    return left > 0 ? new LensMuck { what = e.what, k = Math.Min(1, left / MUCK.clears) } : null;
                }
            }
            return null;
        }
    }
}
