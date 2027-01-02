using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    /// The few sums of the rules and of the director that the video needs. They belong to jobs B1, B9 and B10; when those
    /// are in C#, this file goes and the video asks them.
    public static partial class FromRules
    {
        /// How far a full lean moves the officer sideways, in metres (sim/src/player.ts).
        public const double LeanOffset = 0.38;
        /// Numbers per drone in a swarm's list (sim/src/swarm.ts).
        public const int SwarmStride = 10;

        // ---- sim/src/gait.ts ----

        /// Adds (or, `sign` -1, takes out) a stride's swing: 16 pose angles.
        public static void Swing(double[] o, Stride s, int sign = 1)
        {
            var sn = Math.Sin(s.phase) * s.amt * sign;
            var c = Math.Cos(s.phase) * s.amt * sign;
            string limp = s.OtherText("limp") ?? "", held = s.OtherText("held") ?? "";
            var left = limp.Contains("L") ? 0.4 : 1;
            var right = limp.Contains("R") ? 0.4 : 1;
            o[12] += sn * 0.9 * left;
            o[14] -= sn * 0.9 * right;
            // The knee folds while its leg comes forward.
            double Fold(double k) => k * sign > 0 ? k * 1.3 : 0;
            o[13] += Fold(-c) * left;
            o[15] += Fold(c) * right;
            if (!held.Contains("L")) o[6] -= sn * 0.8;
            if (!held.Contains("R")) o[9] += sn * 0.8;
        }

        // ---- sim/src/fpv.ts and swarm.ts ----

        static JObject With(JObject a, params (string name, JToken v)[] change)
        {
            var o = new JObject();
            foreach (var p in a) o[p.Key] = p.Value;
            foreach (var (name, v) in change) o[name] = v;
            return o;
        }
        static double N(JToken o, string name) => (double)o[name];
        static JToken Mid(JToken a, JToken b, string name, double k) => Num.Lerp(N(a, name), N(b, name), k);
        static JObject MidPlace(JToken a, JToken b, double k) => new JObject { ["x"] = Mid(a, b, "x", k), ["y"] = Mid(a, b, "y", k), ["z"] = Mid(a, b, "z", k) };

        static JObject FlightBetween(JObject a, JObject b, double k)
        {
            // A spare going up is a cut, not a flight across the lot.
            if (!JToken.DeepEquals(a["dead"], b["dead"])) return a;
            return With(a, ("pos", MidPlace(a["pos"], b["pos"], k)), ("yaw", N(a, "yaw") + Num.Wrap(N(b, "yaw") - N(a, "yaw")) * k),
                ("pitch", Mid(a, b, "pitch", k)), ("roll", Mid(a, b, "roll", k)),
                ("tilt", new JArray(Num.Lerp((double)a["tilt"][0], (double)b["tilt"][0], k), Num.Lerp((double)a["tilt"][1], (double)b["tilt"][1], k))),
                ("throttle", Mid(a, b, "throttle", k)), ("snow", Mid(a, b, "snow", k)), ("speed", Mid(a, b, "speed", k)));
        }

        /// The chase with the drone between two moments.
        public static JToken FpvBetween(JToken a0, JToken b0, double k)
        {
            if (!(b0 is JObject b)) return a0;
            var a = (JObject)a0;
            string from = (string)a["phase"], to = (string)b["phase"];
            if ((from == "open") != (to == "open")) return a;
            var o = FlightBetween(a, b, k);
            // The others' drones are put in their places the moment the first flight ends.
            if (a["wing"] is JArray wing && b["wing"] is JArray wing2 && !(from == "tour" && to != "tour"))
                o = With(o, ("wing", new JArray(wing.Select((x, i) => i < wing2.Count ? FlightBetween((JObject)x, (JObject)wing2[i], k) : x))));
            if (a["nets"] is JArray nets && b["nets"] is JArray nets2 && nets.Count == nets2.Count)
                o = With(o, ("nets", new JArray(nets.Select((n, i) => With((JObject)n, ("pos", MidPlace(n["pos"], nets2[i]["pos"], k)), ("open", Mid(n, nets2[i], "open", k)))))));
            return o;
        }

        public static JToken SwarmBetween(JToken a, JToken b, double u)
        {
            var was = (JArray)a["list"];
            if (b == null || u <= 0 || was.Count == 0) return a;
            var from = was.Select(x => (double)x).ToArray();
            var to = b["list"].Select(x => (double)x).ToArray();
            var list = (double[])from.Clone();
            for (int i = 0, j = 0; i < list.Length; i += SwarmStride)
            {
                while (j < to.Length && to[j] < list[i]) j += SwarmStride;
                if (j >= to.Length || to[j] != list[i]) continue;
                for (var q = 2; q < 8; q++) list[i + q] += (to[j + q] - from[i + q]) * u;
            }
            return With((JObject)a, ("list", new JArray(list.Cast<object>().ToArray())));
        }

        // ---- shared/src/clock.ts and director/src/narration.ts ----

        static readonly Regex Clock = new Regex(@"^([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))?$");
        /// Seconds since midnight. Without a time on the call it is 02:14:07.
        public static double ClockBase(string clock)
        {
            var m = Clock.Match(clock ?? "");
            return m.Success ? int.Parse(m.Groups[1].Value) * 3600 + int.Parse(m.Groups[2].Value) * 60 + (m.Groups[3].Success ? int.Parse(m.Groups[3].Value) : 0) : 2 * 3600 + 14 * 60 + 7;
        }
        static string Two(double n) => ((long)n).ToString("00");
        public static string CallClock(IEnumerable<Plan.Jump> jumps, double t, string clock)
        {
            Plan.Jump last = null;
            foreach (var j in jumps) if (j.t <= t) last = j;
            if (last == null) return clock;
            var s = (ClockBase(last.clock) - Num.Round(last.t) + 86400) % 86400;
            return $"{Two(Math.Floor(s / 3600))}:{Two(Math.Floor(s / 60 % 60))}:{Two(Math.Floor(s % 60))}";
        }
        public static string ClockStr(double t, bool full = false, string clock = null)
        {
            var s = Math.Floor(ClockBase(clock) + t);
            double hh = Math.Floor(s / 3600) % 24, mm = Math.Floor(s / 60) % 60, ss = s % 60;
            return full ? $"{PaidLeave.Front.CamDay.On(s)} T{Two(hh)}:{Two(mm)}:{Two(ss)}Z" : $"{(long)hh}:{Two(mm)}:{Two(ss)}";
        }
        public static double Feet(double m) => Num.Round(m * 3.281);
        static int WordsIn(string text) => Regex.Split(text.Trim(), @"\s+").Count(w => w.Length > 0);
        public static double SpeechSeconds(string text) => Math.Max(2, Math.Min(16, WordsIn(text) / 2.3 + 0.8));

        // ---- director: plan.ts, partnerCams.ts, best.ts ----

        public const double SlowMo = 0.35, ReelCardS = 1.2, ReelAwardsS = 4, FallSpeed = 0.3;
        static bool In(double[] w, double t) => t >= w[0] && t < w[1];
        static bool Upto(double[] w, double t) => t >= w[0] && t <= w[1];
        /// Whose bodycam the plan wants at `t`; `own` when it has no wish.
        public static int CamAt(List<List<Plan.CamCut>> cuts, double t, int own) =>
            (cuts != null && own >= 0 && own < cuts.Count ? cuts[own].Find(c => t >= c.from && t < c.to) : null)?.cam ?? own;
        public static double[] SkipAt(Plan p, double t) => p.skips.Find(w => In(w, t));
        /// Seconds added by slow motion.
        public static double SlowExtra(Plan p) => p.slow.Aggregate(0.0, (s, w) => s + (w[1] - w[0]) * (1 / SlowMo - 1));
        public static double SpeedAt(Plan p, double t)
        {
            if (SkipAt(p, t) != null) return 4;
            if (p.slow.Exists(w => In(w, t))) return SlowMo;
            var run = p.pursuit?.Find(w => In(w, t));
            if (run != null) return t < run[0] + 3 || t >= run[1] - 3 || p.windows.Exists(w => Upto(w, t)) ? 1 : 1.5;
            return p.windows.Exists(w => Upto(w, t)) ? 1 : 4;
        }
        public static double BestSpeed(double[] slow, double t) => slow != null && In(slow, t) ? FallSpeed : 1;
        public static double BestSeconds(double start, double end, double[] slow) => end - start + (slow != null ? (slow[1] - slow[0]) * (1 / FallSpeed - 1) : 0);
    }
}
