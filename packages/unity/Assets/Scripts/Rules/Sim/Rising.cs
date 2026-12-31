// From packages/sim/src/rising.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Rising
    {
        /// <summary>Seconds from hands and knees to standing.</summary>
        public double secs;
        /// <summary>Shares of that: they stay down on all fours, and by when they are up on one knee.</summary>
        public double crawl;
        public double knee;
    }

    public sealed partial class RisingRulesRising
    {
        public double at;
        public double x;
        public double z;
        public double yaw;
    }

    public sealed partial class Somebody
    {
        public XZ pos;
        public double yaw;
    }

    public sealed partial class StepRisingFindResult
    {
        public IStepRisingFindResultWho who;
        public bool down;
    }

    public static class RisingRules
    {
        /// <summary>
        /// Getting up off the ground, for everyone who isn't a suspect or a firefighter (they have their own way up):
        /// hands and knees, one foot planted, a push off the knee, and only then on with whatever they were about to do.
        /// They used to be on their feet, hands in the air and facing the other way, within half a second.
        /// </summary>
        public static readonly Rising RISING = new Rising { secs = 1.35, crawl = 0.18, knee = 0.55 };

        /// <summary>Lower than this (hips) is not standing: from all fours straight to it, no need for the knee.</summary>
        internal const double LOW = 0.75;

        public static void StartRising(World world, string id, ISomebody who)
        {
            (world.rising ??= new Table<RisingRulesRising>())[id] = new RisingRulesRising {
                at = world.t,
                x = who.pos.x,
                z = who.pos.z,
                yaw = who.yaw,
            };
        }

        internal static double Ease(double v)
        {
            var k = Math.Min(1, Math.Max(0, v));
            return k * k * (3 - 2 * k);
        }

        internal static List<double> Mix(List<double> a, List<double> b, double k) =>
            a.Map((v, i) => v + ((b.At(i) ?? 0) - v) * k);

        /// <summary>How far up they are `u` (0 to 1) of the way through, when they are on their way to `want`.</summary>
        public static List<double> RisingPose(List<double> want, double u)
        {
            var crawl = RISING.crawl;
            var knee = RISING.knee;
            if ((want.At(0) ?? 1) < LOW)
                return Mix(SkeletonRules.POSES["crawl"], want, Ease((u - crawl) / (1 - crawl)));
            return u < knee
                ? Mix(SkeletonRules.POSES["crawl"], SkeletonRules.POSES["getUp"], Ease((u - crawl) / (knee - crawl)))
                : Mix(SkeletonRules.POSES["getUp"], want, Ease((u - knee) / (1 - knee)));
        }

        /// <summary>How far through getting up somebody is, 0 to 1, if they are.</summary>
        public static double? RisingNow(World world, string id)
        {
            var r = world.rising?[id];
            return r != null ? (world.t - r.at) / RISING.secs : (double?)null;
        }

        /// <summary>For those whose poses go by name: which one it is now.</summary>
        public static string RisingName(World world, string id)
        {
            var u = RisingNow(world, id);
            return u == null ? null : u.Value < 0.3 ? "crawl" : u.Value < 0.7 ? "getUp" : null;
        }

        /// <summary>One tick, after everybody has moved: whoever is getting up stays on that spot until they are.</summary>
        public static void StepRising(World world, Func<string, IStepRisingFindResult> find)
        {
            if (world.rising == null) return;
            foreach (var (id, r) in world.rising.Entries())
            {
                var p = find(id);
                var u = (world.t - r.at) / RISING.secs;
                if (p == null || p.down || u >= 1)
                {
                    world.rising.Remove(id);
                    continue;
                }
                // Put somewhere else altogether (the stretcher, a new call): not theirs to undo.
                if (V8.Hypot(p.who.pos.x - r.x, p.who.pos.z - r.z) > 1)
                {
                    world.rising.Remove(id);
                    continue;
                }
                p.who.pos.x = r.x;
                p.who.pos.z = r.z;
                if (u < RISING.knee) p.who.yaw = r.yaw;
                if (Js.IsList(p.who.pose)) p.who.pose = RisingPose(Js.ListOf<double>(p.who.pose), u);
            }
            if (world.rising.Keys().Count == 0) world.rising = null;
        }
    }
}
