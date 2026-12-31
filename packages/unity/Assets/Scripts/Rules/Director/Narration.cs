// From packages/director/src/narration.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DirectorNarration
    {
        internal static string Pad(double n) => Js.Str(n).PadLeft(2, '0');

        /// <summary>Estimated time to read a caption: ~2.3 words per second plus 0.8 s, clamped so no freeze can stall.</summary>
        public static double SpeechSeconds(string text)
        {
            double words = text.Trim().SplitBy(Js.Re(@"\s+", "")).FindAll(x => Js.Truthy(x)).Count;
            return Math.Max(2, Math.Min(16, words / 2.3 + 0.8));
        }

        /// <summary>Un-clamped estimate, for title and summary cards.</summary>
        public static double SpeechSecondsLong(string text)
        {
            double words = text.Trim().SplitBy(Js.Re(@"\s+", "")).FindAll(x => Js.Truthy(x)).Count;
            return Math.Max(1.6, words / 2.6);
        }

        public static string ClockStr(double t, bool full = false, string clock = null)
        {
            var s = Math.Floor(SharedClock.ClockBase(clock) + t);
            var hh = Math.Floor(s / 3600) % 24;
            var mm = Math.Floor(s / 60) % 60;
            var ss = s % 60;
            return full ? $"2026-11-25 T{Pad(hh)}:{Pad(mm)}:{Pad(ss)}Z" : $"{Js.Str(hh)}:{Pad(mm)}:{Pad(ss)}";
        }

        public static string SpokenClock(double t, string clock = null)
        {
            var s = Math.Floor(SharedClock.ClockBase(clock) + t);
            return $"{Js.Str(Math.Floor(s / 3600) % 24)}:{Pad(Math.Floor(s / 60) % 60)} and {Js.Str(s % 60)} seconds";
        }

        public static double Feet(double m) => Js.Round(m * 3.281);

        /// <summary>What kind of call the narration is for, from the incident id.</summary>
        public static string SceneOf(string incidentId)
        {
            if (incidentId == "welfare-check") return "welfare";
            if (incidentId == "slumped-driver") return "slumped";
            if (incidentId == "domestic-3b") return "domestic";
            if (incidentId == "gas-station-armed") return "armed";
            return "stop";
        }

        /// <summary>A deterministic pick: the same recording always gets the same wording, other runs differ.</summary>
        public static T Pick<T>(double seed, string key, List<T> options, JsSet<T> avoid = null)
        {
            var h = Js.Ushr(Js.Imul(Js.Or32(Math.Floor(seed), 0), 2654435761d), 0);
            for (int i = 0; i < key.Length; i++) h = Js.Ushr(Js.Imul(Js.Xor32(h, key.CodeAt(i)), 16777619), 0);
            // No repeats (plan V4): from the seeded choice, the first option not said lately. All said: the seeded one.
            if (Js.Truthy(avoid?.Count))
            {
                for (int k = 0; k < options.Count; k++)
                {
                    var o = options[(int)((h + k) % options.Count)];
                    if (!avoid.Has(o)) return o;
                }
            }
            return options[(int)(h % options.Count)];
        }
    }
}
