using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    public static partial class TimeOfDay
    {
        /// The time of day the town is drawn at, for the shift on show (null: the level's own look, which
        /// for every level today is night, or the story calls' own skies). Set before the level view is
        /// built; the builders read it once, the flicker updates every frame.
        internal static string current = null;
        /// A call played on its own already says its real time; a shift's calls all share the shift's hour.
        internal static bool callsOwnClock = false;
        public static void SetRenderTime(string t, bool ownClock = false)
        {
            current = t;
            callsOwnClock = ownClock;
        }
        public static string RenderTime()
        {
            return current;
        }
        /// How brightly lamps, signs and windows glow: off by day, coming on at dusk, full at night.
        public static double LitLevel()
        {
            return current == "day" ? 0 : current == "dusk" ? 0.6 : 1;
        }
        /// The bodycam clock for the time on show (a night shift, or a call on its own, keeps the call's clock).
        public static string ShownClock(string clock)
        {
            return Js.Truthy(current) && current != "night" && !callsOwnClock ? SharedTimeOfDay.ClockAt(current, clock ?? "02:14:07") : clock;
        }
        /// In full daylight a police car's white lamps keep this much: any brighter burns faces out to plain white.
        internal static readonly double DAY_LAMP = 0.15;
        /// The share of their strength those lamps shine with now: all of it at night.
        public static double LampLevel() => DAY_LAMP + (1 - DAY_LAMP) * LitLevel();
    }
}
