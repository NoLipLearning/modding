// From packages/shared/src/timeOfDay.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ShiftTimeO
    {
        public List<string> mods;
        public bool? firstShift;
    }

    public static class SharedTimeOfDay
    {
        /// <summary>
        /// The three times a patrol shift can be set at. One is fixed for a whole shift: the sun or moon
        /// never moves while you play, so shadows stay cheap and co-op has nothing to drift.
        /// </summary>
        public static readonly List<string> TIMES_OF_DAY = new List<string> { "day", "dusk", "night" };

        /// <summary>What the radio calls each shift.</summary>
        public static readonly Table<string> SHIFT_NAMES = new Table<string> {
            ["day"] = "Day shift",
            ["dusk"] = "Swing shift",
            ["night"] = "Graveyard",
        };

        /// <summary>
        /// The time a shift is set at, rolled from its seed: about half graveyard, a quarter swing, a quarter
        /// day. Night-only modifiers (Full Moon) keep it at night, and so does a new player's first shift.
        /// Both co-op players and every Daily player get the same answer from the same seed.
        /// </summary>
        public static string ShiftTime(double seed, ShiftTimeO o = null)
        {
            o ??= new ShiftTimeO();
            if (o.firstShift == true || o.mods?.Contains("fullMoon") == true) return "night";
            // A mix of its own so it never follows any other draw from the seed.
            var h = Js.Ushr(Js.Xor32(seed, 0x7f4a7c15), 0);
            h = Js.Ushr(Js.Imul(Js.Xor32(h, Js.Ushr(h, 16)), 0x45d9f3b), 0);
            h = Js.Ushr(Js.Xor32(h, Js.Ushr(h, 16)), 0);
            var r = h % 4;
            return r < 2 ? "night" : r == 2 ? "dusk" : "day";
        }

        /// <summary>Whether a piece marked `when` (a call, a walk, a route) runs at `time`; unmarked runs any time.</summary>
        public static bool RunsAt(List<string> when, string time)
        {
            return when == null || when.Contains(time);
        }

        /// <summary>Places drawn in whatever light the call happens in; the rest have a sky of their own.</summary>
        internal static readonly List<string> DRAWN_BY_CALL = new List<string> {
            "neighborhood",
            // (Its front door opens on the street: the noise complaint is at five past two.)
            "apartment",
            "church-road",
            "last-chance",
            "half-acre",
        };

        /// <summary>
        /// The light a call played on its own (not in a shift) is drawn in: a call that only happens by day
        /// or at dusk isn't played under the stars. Null keeps the level's own
        /// sky: night, or the call's own.
        /// </summary>
        public static string CallTime(CallTimeIncident incident, ISceneCastIncCivilians level)
        {
            if (OwnSky(incident.env, incident.clock) || !DRAWN_BY_CALL.Contains(level.id)) return null;
            if (incident.env != null) return incident.when?.At(0) ?? "day";
            return RunsAt(incident.when, "night") ? null : incident.when.At(0);
        }

        /// <summary>
        /// Whether the sky written in a call is the one it is played under: only for dawn, which the town has no sky for.
        /// (Calls built on another one got its dull morning along with the rest, at half past eleven.)
        /// </summary>
        public static bool OwnSky(LevelEnv env, string clock) =>
            env != null && int.TryParse((clock ?? "").Split(':')[0], out var h) && h >= 4 && h < 8;

        /// <summary>The shift card's one-liner for a day or swing shift (the graveyard needs no introduction).</summary>
        public static readonly Table<string> SHIFT_TAGLINES = new Table<string> {
            ["day"] = "Broad daylight. Everyone can see you. Everyone is filming.",
            ["dusk"] = "Swing shift. The sun is going down, and so is morale.",
            ["night"] = "Graveyard. Nothing good happens after midnight.",
        };

        /// <summary>The bodycam clock's hour for each time (the night keeps the calls' own clock).</summary>
        public static readonly Table<double?> CLOCK_HOURS = new Table<double?> {
            ["day"] = 14,
            ["dusk"] = 19,
            ["night"] = 2,
        };

        /// <summary>Sky, haze and light for the town by day (about 2 p.m.) and at dusk (about 7 p.m.).</summary>
        public static readonly Table<LevelEnv> TOWN_ENVS = new Table<LevelEnv> {
            ["day"] = new LevelEnv {
                background = "#9fc2e0",
                fog = new LevelEnvFog { color = "#b4d6f0", density = 0.004 },
                hemi = new LevelEnvHemi { sky = "#b9d4f6", ground = "#62574a", intensity = 1.65 },
                moon = new LevelEnvMoon {
                    color = "#fff0d6",
                    intensity = 3.7,
                    pos = new Vec3 { x = -40, y = 70, z = -25 },
                },
            },
            ["dusk"] = new LevelEnv {
                background = "#c27a62",
                fog = new LevelEnvFog { color = "#b0786a", density = 0.009 },
                hemi = new LevelEnvHemi { sky = "#9a94c4", ground = "#3a2e30", intensity = 1.55 },
                moon = new LevelEnvMoon {
                    color = "#ffb47e",
                    intensity = 1.6,
                    pos = new Vec3 { x = 70, y = 16, z = 30 },
                },
            },
        };

        /// <summary>The bodycam clock for a time of day, keeping the minutes and seconds of the call's own clock.</summary>
        public static string ClockAt(string time, string clock = "02:14:07")
        {
            var rest = Js.Truthy(Js.Let(clock.SplitBy(":").Slice(1).Join(":"), out var t1)) ? t1 : "14:07";
            return $"{Js.Str(CLOCK_HOURS[time]).PadLeft(2, '0')}:{rest}";
        }

        /// <summary>The line on a video's title card, with the time the bodycam showed instead of the call's own (`own`).</summary>
        public static string CaptionAt(string caption, string clock, string own) =>
            Js.Truthy(clock) && clock != own ? System.Text.RegularExpressions.Regex.Replace(caption, @"\b[0-9]{2}:[0-9]{2}\z", clock.Substring(0, 5)) : caption;
    }
}
