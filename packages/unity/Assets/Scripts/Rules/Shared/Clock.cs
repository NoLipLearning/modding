// From packages/shared/src/clock.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class SharedClock
    {
        internal static readonly double BASE_CLOCK = 2 * 3600 + 14 * 60 + 7;

        internal static string Pad(double n) => Js.Str(n).PadLeft(2, '0');

        /// <summary>Seconds after midnight for a call's "HH:MM:SS" start time (the default when missing or malformed).</summary>
        public static double ClockBase(string clock = null)
        {
            var m = Js.Exec(Js.Re(@"^(\d{1,2}):(\d{2})(?::(\d{2}))?$", ""), clock ?? "");
            return m != null
                ? Js.Num(m.At(1)) * 3600 + Js.Num(m.At(2)) * 60 + Js.Num((object)m.At(3) ?? 0d)
                : BASE_CLOCK;
        }

        /// <summary>
        /// The start time a call's clock counts from at `t`: its own, or, once a scene has moved everyone to later
        /// in the day (`place` with a `clock`), the one that makes the clock right from there on.
        /// </summary>
        public static string CallClock(List<VideoPlanClockJumps> jumps, double t, string clock = null)
        {
            VideoPlanClockJumps last = null;
            foreach (var j in jumps) if (j.t <= t) last = j;
            if (last == null) return clock;
            var s = (ClockBase(last.clock) - Js.Round(last.t) + 86400) % 86400;
            return new List<double> { s / 3600, s / 60 % 60, s % 60 }.ConvertAll(n => Pad(Math.Floor(n))).Join(":");
        }

        /// <summary>The moments a scene set the clock.</summary>
        public static List<VideoPlanClockJumps> ClockJumps(List<SimEvent> events) =>
            events.FlatMap(
                e => e.type == "scene"
                && Js.Truthy(e.clock)
                    ? new List<VideoPlanClockJumps> { new VideoPlanClockJumps { t = e.t, clock = e.clock } }
                    : new List<VideoPlanClockJumps>()
            );
    }
}
