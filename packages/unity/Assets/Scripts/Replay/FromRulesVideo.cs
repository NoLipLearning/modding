using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    /// More small sums of the rules for the video player: they go when the rules are in C# (jobs B1 and B9).
    public static partial class FromRules
    {
        // ---- sim/src/scene.ts ----

        /// Whether the bodycam is off at `t`.
        public static bool DarkAt(List<Ev> events, double t)
        {
            var dark = false;
            foreach (var e in events)
            {
                if (e.t > t) break;
                if (e.type != "scene") continue;
                var cue = e.OtherText("cue");
                if (cue == "camOff") dark = true;
                else if (cue == "camOn") dark = false;
            }
            return dark;
        }
        /// Where a recording that is dark at `t` picks up again, if the dark is a jump ahead.
        public static string LaterAt(List<Ev> events, double t)
        {
            string later = null;
            foreach (var e in events)
            {
                if (e.t > t) break;
                if (e.type == "scene" && e.OtherText("cue") == "camOff") later = e.OtherText("later");
            }
            return later;
        }

        // ---- sim/src/fpv.ts ----

        /// Officer `i`'s own drone in the chase.
        public static JObject FpvOf(JToken frame, int i)
        {
            var f = frame as JObject;
            if (f == null || i <= 0 || (string)f["phase"] == "tour") return f;
            if (!(f["wing"] is JArray wing) || i > wing.Count || !(wing[i - 1] is JObject own)) return f;
            var o = new JObject();
            foreach (var p in f) if (p.Key != "dead" && p.Key != "close" && p.Key != "off") o[p.Key] = p.Value;
            foreach (var p in own) o[p.Key] = p.Value;
            return o;
        }
        public static bool FpvPilot(JToken frame, int i) => frame is JObject f && (i == 0 || f["wing"] is JArray wing && i > 0 && i <= wing.Count && wing[i - 1] is JObject);

        // ---- shared/src/scene.ts, voiceCast.ts, and the client's fireSound.ts, pellets.ts ----

        public static bool IsPhoneVoice(string who) => who != null && who.StartsWith("phone:", StringComparison.Ordinal);
        public static string SuspectSlot(string incident, int si, string personality) =>
            incident + "/" + (si != 0 ? "extra" + si : "driver") + (si == 0 && !string.IsNullOrEmpty(personality) ? "#" + personality : "");
        public static string YellerName(int man) => man == 0 ? "FIRE CAPTAIN" : "FIREFIGHTER";
        /// How long water stays on the lens.
        public const double WetS = 4.5;

        /// A shotgun's other pellets, each as a shot of its own. Empty for anything else.
        public static IEnumerable<Ev> PelletShots(Ev e)
        {
            if (e.type != "shot" || !(e.Other("pellets") is JArray pellets)) return Enumerable.Empty<Ev>();
            return pellets.Select(p =>
            {
                var hit = p["hit"];
                var si = hit is JObject h && (string)h["kind"] == "driver" ? (int?)h["si"] : null;
                return e.With(c =>
                {
                    c.si = si > 0 ? si : null;
                    c.rest = e.rest.Where(x => x.Key != "pellets" && x.Key != "dir" && x.Key != "hit").ToDictionary(x => x.Key, x => x.Value);
                    c.rest["dir"] = p["dir"];
                    c.rest["hit"] = hit;
                });
            });
        }
    }
}
