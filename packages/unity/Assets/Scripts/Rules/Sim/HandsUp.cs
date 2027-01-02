// Written in C#, not in the old game. Goes with Scuffle.cs: off when the game is started with `--old-cuffs`.
using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    public sealed partial class World
    {
        /// <summary>When somebody was last told to show their hands, and since when they have been refusing to, by who they are.</summary>
        public Table<double?> handsTold;
        public Table<double?> handsNo;
    }

    public sealed partial class Rest2
    {
        public Table<double?> handsTold;
        public Table<double?> handsNo;
    }

    /// <summary>
    /// "Let me see your hands!" and what each person makes of it. Nobody does it quite like the next one: straight up in the air, half way,
    /// palms out in front, on the head, or one hand up and the other one nowhere to be seen. Left alone, some let them sink again. Those who
    /// won't show it: arms folded, a shrug, a dismissive wave, a finger pointed straight back.
    /// It hangs on who they are and on the call's seed, never on the dice, so that everybody in a co-op call sees the same.
    /// </summary>
    public static class HandsUp
    {
        public static bool On => Scuffle.On;

        internal static readonly List<string> WAYS = new List<string> { "handsHigh", "handsUp", "handsFront", "handsHead", "handsOne" };
        public static readonly List<string> REFUSALS = new List<string> { "noArms", "noShrug", "noWave", "noPoint" };

        /// <summary>A refusal lasts this long (s). Hands begin to sink after this long, and take this long about it.</summary>
        public const double NO_S = 2.6;
        internal const double SINKS = 7, SINKS_S = 4;

        static double Roll(World world, string id, string what) => Modifiers.HashSeed($"hands:{Js.Str(world.seed)}:{id}:{what}") % 100;

        internal static string Suspect(World world) => world.si > 0 ? $"extra{Js.Str(world.si)}" : "driver";

        internal static string IdOf(World world, Driver d)
        {
            var n = Suspects.AllSuspects(world).IndexOf(d);
            return n > 0 ? $"extra{n}" : "driver";
        }

        /// <summary>How they put their hands up. `sly`: he has something to hide, and is likelier to leave a hand down.</summary>
        internal static string WayOf(World world, string id, bool sly)
        {
            var roll = Roll(world, id, "way");
            if (roll < (sly ? 45 : 12)) return "handsOne";
            return roll < 50 ? "handsHigh" : roll < 70 ? "handsUp" : roll < 86 ? "handsFront" : "handsHead";
        }

        static bool Sinker(World world, string id, string way) => (way == "handsHigh" || way == "handsUp") && Roll(world, id, "sinks") < 50;

        /// <summary>How long they have had their hands up since they were last told. `t`: since they put them up.</summary>
        static double Since(World world, string id, double t) => world.handsTold?[id] is { } at ? Math.Min(t, world.t - at) : t;

        /// <summary>Told once more while his hands were up already: both of them, now.</summary>
        static bool Again(World world, string id, double t) => world.handsTold?[id] is { } at && world.t - at < t - 0.5;

        static string WayNow(World world, string id, bool sly, double t)
        {
            var way = WayOf(world, id, sly);
            return way == "handsOne" && Again(world, id, t) ? "handsUp" : way;
        }

        /// <summary>The pose of somebody whose hands are up, `t` seconds after they went up.</summary>
        internal static List<double> Pose(World world, string id, bool sly, double t)
        {
            if (!On) return SkeletonRules.POSES["handsUp"];
            var way = WayNow(world, id, sly, t);
            var pose = SkeletonRules.POSES[way].Slice();
            var since = Since(world, id, t);
            var k = Sinker(world, id, way) ? SharedMath.Clamp((since - SINKS) / SINKS_S, 0, 1) : 0;
            if (k > 0)
            {
                var low = SkeletonRules.POSES["handsSunk"];
                for (var i = 6; i < 12; i++) pose[i] += (low[i] - pose[i]) * k;
            }
            // Scared stiff, and it shows in the fingers.
            if (way == "handsHigh" && k < 1)
                foreach (var i in new[] { 7, 10 }) pose[i] += V8.Sin(world.t * 23 + i) * 0.14 * (1 - k);
            return pose;
        }

        static bool Sly(Driver d) => d.waistGun || d.intent == "fight";

        /// <summary>The suspect whose turn it is, with his hands up.</summary>
        internal static List<double> SuspectPose(World world) => Pose(world, Suspect(world), Sly(world.driver), world.driver.t);

        internal static List<double> CivilianPose(World world, Civilian c) => Pose(world, c.id, false, c.t);

        /// <summary>His hands are up, but not so that an officer would be happy: one is missing, or they are on their way down.</summary>
        public static bool Wanting(World world)
        {
            var d = world.driver;
            if (!On || d.state != "hands_up" || d.handsBehind || StageRules.Tied(d)) return false;
            var id = Suspect(world);
            var way = WayNow(world, id, Sly(d), d.t);
            return d.t > 0.8 && (way == "handsOne" || Sinker(world, id, way) && Since(world, id, d.t) > SINKS + 1);
        }

        /// <summary>Told to show their hands, and they did, or had them up already.</summary>
        internal static void Told(World world, string id)
        {
            if (!On) return;
            (world.handsTold ??= new Table<double?>())[id] = world.t;
            if (world.handsNo?[id] != null) world.handsNo[id] = null;
        }

        /// <summary>Told to show their hands, and they won't.</summary>
        internal static void Refuse(World world, string id)
        {
            if (!On) return;
            (world.handsNo ??= new Table<double?>())[id] = world.t;
        }

        /// <summary>Which refusal it is, and which way of showing them (`sunk`: once they have sunk, for those whose hands do).</summary>
        public static string Nay(World world, string id) => REFUSALS[(int)((Roll(world, id, "no") + Math.Floor(world.handsNo[id].Value)) % REFUSALS.Count)];
        public static string Named(World world, string id, bool sly, bool sunk)
        {
            var way = WayOf(world, id, sly);
            return sunk && Sinker(world, id, way) ? "handsSunk" : way;
        }

        /// <summary>Arms crossed: drawn with a turn of the shoulder that a pose can't hold (FoldArms.cs).</summary>
        internal static string Folded(World world, string id) => No(world, id) != null && Nay(world, id) == "noArms" ? "foldArms" : null;

        /// <summary>What somebody who refuses does with their arms and their head, or null when they are not at it.</summary>
        public static List<double> No(World world, string id)
        {
            if (!On || !(world.handsNo?[id] is { } at) || world.t - at > NO_S) return null;
            var t = world.t - at;
            // Not the same one twice running.
            var how = Nay(world, id);
            var pose = SkeletonRules.POSES[how].Slice();
            pose[5] += V8.Sin(t * 8) * 0.3;
            if (how == "noWave") pose[11] += V8.Sin(t * 10) * 0.5;
            if (how == "noPoint") pose[9] += Math.Max(0, V8.Sin(t * 9)) * 0.25;
            return pose;
        }

        /// <summary>Somebody in the street, by the key they are known by: a picture by name, since that is all a walker has.</summary>
        internal static string StreetPose(World world, string id, double t)
        {
            if (!On || world == null) return "handsUp";
            var way = WayOf(world, id, false);
            return Sinker(world, id, way) && t > SINKS + SINKS_S * 0.5 ? "handsSunk" : way;
        }

        /// <summary>Somebody in the street who was stopped and stands there: for a moment he lets it be known what he thinks of it.</summary>
        internal static string StreetNo(World world, string id, double t) =>
            !On || world == null ? null : Roll(world, id, "no") < 50 ? "noArms" : t < NO_S ? "noShrug" : null;
    }
}
