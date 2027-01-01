using System;
using System.Linq;

namespace PaidLeave.Front
{
    /// How the horde stands (packages/unity/bridge/front/hordeHud.ts).
    public sealed class HordeFacts
    {
        /// Another number for every run; what was counted before is of no use to the next.
        public int World;
        public double Wave, Downed;
        /// How often a wave came or was cleared, and the last time of it.
        public int Waves;
        public double LastWave;
        public bool LastCleared;
        public string[] Officers;
        /// Who put how many down, or null.
        public double[] DownedBy;
        public double Up, Bodies;
        /// Null: there is no horde.
        public static HordeFacts Read(Json f) => f == null || !f.IsObject ? null : new HordeFacts
        {
            World = (int)f["world"].Number, Wave = f["wave"].Number, Downed = f["downed"].Number, Waves = (int)f["waves"].Number,
            LastWave = f["last"]?["wave"].Number ?? 0, LastCleared = f["last"]?["cleared"].IsTrue ?? false,
            Officers = f["officers"].Items.Select(o => o.Text).ToArray(), DownedBy = f["downedBy"]?.Items.Select(n => n.Number).ToArray(),
            Up = f["up"].Number, Bodies = f["bodies"].Number,
        };
    }

    /// The horde's own little display, "Mandatory Overtime" (packages/client/src/hordeHud.ts): the wave, the floor count and the best run
    /// on this computer. Never touches the career.
    public sealed class HordeHud
    {
        const string BestKey = "ci.hordeBest", FoundKey = "ci.hordeFound";

        /// This computer has found the secret at least once (a host then gets the horde button in the lobby).
        public static bool HordeFound() => Kept.Get(FoundKey) == "1" || Kept.Get(BestKey) != null;
        /// The best run. What a save does not say is NaN, which nothing is better or worse than.
        public static (double wave, double downed) HordeBest()
        {
            var j = Json.Parse(Kept.Get(BestKey));
            if (j == null) return (0, 0);
            double Of(string name) => j[name] is { IsNumber: true } v ? v.Number : double.NaN;
            return (Of("wave"), Of("downed"));
        }

        readonly El el = Doc.Create("div");
        readonly Func<(double geometries, double textures)?> stats;
        readonly bool showStats;
        string banner = "", previous = "";
        double bannerUntil, bestWave;
        string place;
        int seen;
        int? last;

        /// `showStats` adds counters for whoever looks for what makes it slow: people up, bodies, and what `stats` says of the graphics memory.
        public HordeHud(Func<(double geometries, double textures)?> stats, bool showStats = false)
        {
            (this.stats, this.showStats) = (stats, showStats);
            el.Id = "hordeHud";
            el.Style.CssText = "position:fixed;top:18px;left:50%;transform:translateX(-50%);z-index:30;font:600 16px/1.3 sans-serif;" +
                "color:#ffd23f;text-shadow:0 2px 4px #000;text-align:center;pointer-events:none;display:none";
            Doc.Body.Append(el);
        }
        void Reset()
        {
            last = null;
            seen = 0;
            banner = previous = "";
            bannerUntil = 0;
            el.Style["display"] = "none";
        }
        /// `me`: this player's officer (co-op; 0 alone).
        public void Update(HordeFacts h, double now, int me = 0)
        {
            if (h == null)
            {
                if (last != null) Reset();
                return;
            }
            if (h.World != last)
            {
                Reset();
                last = h.World;
                bestWave = HordeBest().wave;
                el.Style["display"] = "block";
                Kept.Set(FoundKey, "1");
            }
            if (h.Waves > seen)
            {
                banner = h.LastCleared ? $"Wave {Js.Str(h.LastWave)} cleared. Hydrate. You are not being paid for this." : $"WAVE {Js.Str(h.LastWave)}";
                bannerUntil = now + 3;
                seen = h.Waves;
            }
            var yours = h.Officers.Length > 1 ? $" (yours {Js.Str(By(h, me))})" : "";
            var best = double.IsNaN(bestWave) ? "undefined" : Js.Str(bestWave);
            var html = $"MANDATORY OVERTIME · Wave {Js.Str(h.Wave)} · Down {Js.Str(h.Downed)}{yours} · Best: wave {best}";
            // On a dark board of its own: behind it may be the bar's pink sign.
            if (now < bannerUntil) html += $"<br><span style=\"display:block;margin-top:14px;padding:8px 22px;border-radius:6px;background:rgba(0,0,0,.72);font-size:30px\">{banner}</span>";
            if (showStats)
            {
                var m = stats();
                html += $"<br><span style=\"font:12px monospace;color:#9f9\">up {Js.Str(h.Up)} · bodies {Js.Str(h.Bodies)} · geometries {(m is { } g ? Js.Str(g.geometries) : "?")} · textures {(m is { } x ? Js.Str(x.textures) : "?")}</span>";
            }
            // Under a radio line, which has the top of the screen.
            var top = Draw.RadioStrip() is { } radio ? $"{Js.Str(Js.Round((radio.Bottom + 8) / Draw.H * PageWindow.Top.H))}px" : "18px";
            if (top != place) el.Style["top"] = place = top;
            // The note of a town secret goes under it.
            if (Doc.ById("secretToast") is { } note)
            {
                var r = el.GetBoundingClientRect();
                note.Style["top"] = $"{Js.Str(Js.Round(r.Y + r.H + 10))}px";
            }
            if (html == previous) return;
            el.InnerHTML = html;
            previous = html;
        }
        static double By(HordeFacts h, int i) => h.DownedBy != null && i >= 0 && i < h.DownedBy.Length ? h.DownedBy[i] : 0;

        /// The run is over: keeps the best one and says how it went.
        public string Finish(HordeFacts h, int me = 0)
        {
            Reset();
            var best = HordeBest();
            var better = h.Wave > best.wave || h.Wave == best.wave && h.Downed > best.downed;
            if (better) Kept.Set(BestKey, Json.Object(("wave", h.Wave), ("downed", h.Downed)).ToString());
            return $"Overtime over. Wave {Js.Str(h.Wave)}, {Js.Str(h.Downed)} on the floor.{CoopTally(h, me)}{(better ? " New personal best." : "")} HR will be in touch.";
        }
        /// Co-op: who put how many down, and who gets the plaque. Empty when alone.
        public static string CoopTally(HordeFacts h, int me)
        {
            if (h.Officers.Length < 2 || h.DownedBy == null) return "";
            var rows = h.Officers.Select((o, i) => (name: i == me ? "you" : o, n: By(h, i))).ToList();
            var top = rows.OrderByDescending(r => r.n).ToList();
            var plaque = !(top[0].n > top[1].n) ? " A tie. Internal Affairs will split the paperwork."
                : top[0].name == "you" ? " Employee of the Month: you. The plaque is a liability."
                : $" Employee of the Month: {top[0].name}. Their union rep has been notified.";
            return $" ({string.Join(", ", rows.Select(r => $"{r.name} {Js.Str(r.n)}"))}).{plaque}";
        }
    }
}
