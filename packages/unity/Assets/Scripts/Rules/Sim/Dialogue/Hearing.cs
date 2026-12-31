// From packages/sim/src/dialogue/hearing.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DialogueHearing
    {
        /// <summary>
        /// "Huh?" (Eric, Dec 25): said from across the lot, or over a party's speaker, the officer's first try isn't
        /// heard. They ask what he said and the question stays open, so the player says it again (or steps closer).
        /// Once for each person in a call: funny the first time, a nuisance the second. No dice are rolled.
        /// </summary>
        /// <summary>Further off than this, ordinary talk gets lost.</summary>
        public const double FAR_M = 7;

        /// <summary>Somebody this close to a playing speaker hears the song, not the officer.</summary>
        public const double MUSIC_M = 5;

        /// <summary>What they say, by who they are. All of them have a recording.</summary>
        internal static readonly List<string> DRIVER = new List<string> { "Huh?", "Sorry. What?", "Say again?" };

        internal static readonly List<string> BYSTANDER = new List<string> { "What?" };

        /// <summary>A speaker in the call's scene that is still playing, if one stands by `at`.</summary>
        internal static bool MusicBy(World world, Vec3 at) =>
            world.site?.adds?.props?.Exists(
                p =>
                {
                    if (!Js.Same(p.@params?["model"], "speaker")) return false;
                    var set = Js.Truthy(p.id) ? world.pieces?[p.id]?.set : null;
                    return set != "off"
                    && set != "gone"
                    && SharedMath.Dist2d(p.pos, at) < MUSIC_M;
                }
            ) == true;

        /// <summary>What `who` says when the officer's words don't reach him; undefined when they do, or he has asked once already.</summary>
        public static string Huh(World world, string who, Vec3 at)
        {
            if (world.incident.real != null || DialoguePace.GENTLE.Contains(world.incident.id) || world.mission.ended)
                return null;
            // Between two waves of drones every second counts: asking again would eat the break.
            if (world.swarm != null) return null;
            var f = world.floor;
            if (f.huh?.Contains(who) == true) return null;
            if (SharedMath.Dist2d(world.officer.pos, at) <= FAR_M && !MusicBy(world, at)) return null;
            f.huh = new List<string>(f.huh ?? new List<string>()) { who };
            var lines = Js.Re(@"^(driver|extra\d)$", "").IsMatch(who) ? DRIVER : BYSTANDER;
            return lines.At(Math.Floor(DialogueBeats.Chance(world, 61) * lines.Count));
        }

        /// <summary>The whole line is somebody asking what was said.</summary>
        public static bool AskedWhat(string text) => Js.Re(@"^(what|huh|sorry\W+what|say again)\?$", "i").IsMatch(text);
    }
}
