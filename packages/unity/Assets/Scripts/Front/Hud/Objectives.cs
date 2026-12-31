using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// What there is to do on a call (bridge/front/objectives.ts).
    public sealed class ObjectivesFacts
    {
        /// `State`: active, done or failed. `Now`: it has a moment of its own; `Due`: that moment is here.
        public sealed class Objective { public string Text, State; public bool Optional, Now, Due; }
        /// The same for as long as it is the same world.
        public double World, T, Nudge;
        /// More than one officer on the call.
        public bool Crew;
        public List<Objective> List;

        public static ObjectivesFacts Read(Json j) => !HudRead.Has(j) ? null : new ObjectivesFacts
        {
            World = j.Num("world"), T = j.Num("t"), Nudge = j.Num("nudge"), Crew = j.Flag("crew"),
            List = j["list"].Items.Select(o => new Objective { Text = o.Str("text"), State = o.Str("state"), Optional = o.Flag("optional"), Now = o.Flag("now"), Due = o.Flag("due") }).ToList(),
        };
    }

    /// The call's objectives, top right under the camera's stamp (packages/client/src/hud/objectives.ts). The one to do now is marked
    /// and bright, and is the only line shown while the list is away; done ones tick off with a pop and a short toast; failed ones
    /// turn red. The whole list shows with the controls, and for a few seconds when one changes.
    public static class Objectives
    {
        /// Seconds the whole list stays up after one is done or failed.
        public const double ObjectiveFlashS = 4;
        /// Seconds the tick pops, and the toast stays up.
        public const double TickS = 0.9, ToastS = 3.5;

        public sealed class ObjectiveWatch
        {
            public IReadOnlyList<string> Seen;
            /// The full list stays up until this world time.
            public double Until;
            /// World time each turned done or failed (-1 while active).
            public readonly List<double> ChangedAt = new List<double>();
            /// What the toast says, whether it is a good one, and since when. Null: none yet.
            public string Toast;
            public bool Good;
            public double ToastAt;
        }

        /// Notes which changed since the last look: keeps the list up for a few seconds and raises a toast for the newest change.
        public static void TrackObjectives(ObjectiveWatch watch, IReadOnlyList<string> states, IReadOnlyList<string> texts, double t)
        {
            var prev = watch.Seen;
            for (var i = 0; i < states.Count; i++)
            {
                if (watch.ChangedAt.Count <= i) watch.ChangedAt.Add(-1);
                if (prev == null || states[i] == "active" || i < prev.Count && states[i] == prev[i]) continue;
                watch.ChangedAt[i] = t;
                watch.Until = t + ObjectiveFlashS;
                (watch.Toast, watch.Good, watch.ToastAt) = (i < texts.Count ? texts[i] : "", states[i] == "done", t);
            }
            watch.Seen = states;
        }

        /// The one to do now: one whose moment has come, else the first open required one, else the first open optional one; -1: none.
        public static int CurrentObjective(IReadOnlyList<ObjectivesFacts.Objective> all)
        {
            int First(Func<ObjectivesFacts.Objective, bool> f)
            {
                for (var i = 0; i < all.Count; i++) if (all[i].State == "active" && !(all[i].Now && !all[i].Due) && f(all[i])) return i;
                return -1;
            }
            var due = First(o => o.Due);
            if (due >= 0) return due;
            var must = First(o => !o.Optional);
            return must >= 0 ? must : First(o => true);
        }

        static readonly Dictionary<double, ObjectiveWatch> watches = new Dictionary<double, ObjectiveWatch>();
        const double Row = 22;
        /// Clear of the last line of the camera's stamp (REC).
        const double Top = 138;
        const string Green = "127,214,154", Amber = "240,165,58", Red = "255,138,132";
        /// How much bigger the mark of a line just finished starts out.
        const double Pop = 0.3;

        public static void DrawObjectives(Pen pen, ObjectivesFacts w, bool helpUp)
        {
            var obs = w.List;
            if (obs.Count == 0) return;
            if (!watches.TryGetValue(w.World, out var watch))
            {
                // Worlds of long ago are not looked at again.
                if (watches.Count > 40) watches.Clear();
                watches[w.World] = watch = new ObjectiveWatch();
            }
            TrackObjectives(watch, obs.Select(o => o.State).ToList(), obs.Select(o => o.Text).ToList(), w.T);
            var cur = CurrentObjective(obs);
            var full = helpUp || w.T < watch.Until;
            var rows = new List<int>();
            for (var i = 0; i < obs.Count; i++)
            {
                var o = obs[i];
                // A crew splits up, so everything that can be done right now stays up, not just the first of it.
                if (full ? !(o.Now && !o.Due && o.State == "active") : i == cur || w.Crew && o.Due && o.State == "active") rows.Add(i);
            }
            const double right = Draw.W - 34;
            // Under the camera's stamp, whose last line grows with the text size; and under a long radio line that would run into the list.
            var top = Draw.StampScale() > 1 ? Js.Round(118 + 4 * Draw.StampScale()) + Scale.Fs(19) : Top;
            var radio = Draw.RadioStrip();
            if (radio != null)
            {
                pen.Font = $"700 {Js.Str(Scale.Fs(18))}px {Draw.Display}";
                double widest = 0;
                foreach (var i in rows) widest = Math.Max(widest, pen.MeasureText($"{obs[i].Text} (optional)"));
                if (radio.Right > right - widest - Scale.Fs(24) - 20) top = Math.Max(top, radio.Bottom + Scale.Fs(19) + 8);
            }
            for (var n = 0; n < rows.Count; n++)
            {
                var i = rows[n];
                var ob = obs[i];
                var (done, failed, active) = (ob.State == "done", ob.State == "failed", ob.State == "active");
                var y = top + n * Scale.Fs(Row);
                var isCur = i == cur;
                var age = active ? 99 : w.T - watch.ChangedAt[i];
                var pop = !Scale.IsMeasuring() && age >= 0 && age < TickS ? 1 - age / TickS : 0;
                var mark = done ? "✓" : failed ? "✗" : ob.Optional ? "◦" : "•";
                var ink = done ? "#7fd69a" : failed ? "#ff8a84" : "#ffffff";
                var label = ob.Text + (ob.Optional && !ob.Now && active ? " (optional)" : "");
                double size = isCur ? 18 : 16;
                pen.Save();
                pen.GlobalAlpha = active ? isCur ? 1 : 0.8 : 0.9;
                pen.Font = $"{(isCur ? "700" : "600")} {Js.Str(Scale.Fs(size))}px {Draw.Display}";
                var tw = pen.MeasureText(label) + Scale.Fs(17);
                // Every line has a dark plate: bare grey words were lost over a bright sky or a sign.
                pen.FillStyle = "rgba(0,0,0,.55)";
                pen.BeginPath();
                if (isCur) pen.RoundRect(right - tw - 14, y - Scale.Fs(19), tw + 22, Scale.Fs(27), 4);
                else pen.RoundRect(right - tw - 6, y - Scale.Fs(17), tw + 14, Scale.Fs(Row), 3);
                pen.Fill();
                if (isCur)
                {
                    // The one to do now has an amber edge.
                    pen.FillStyle = $"rgb({Amber})";
                    pen.FillRect(right - tw - 14, y - Scale.Fs(19), 3, Scale.Fs(27));
                    // Stuck on it a while: the plate pulses amber until something happens.
                    if (w.Nudge >= 2)
                    {
                        pen.StrokeStyle = $"rgba({Amber},{Js.Str(0.35 + 0.35 * Math.Sin(w.T * 5))})";
                        pen.LineWidth = 2;
                        pen.BeginPath();
                        pen.RoundRect(right - tw - 15, y - Scale.Fs(20), tw + 24, Scale.Fs(29), 5);
                        pen.Stroke();
                    }
                }
                if (pop > 0)
                {
                    pen.FillStyle = $"rgba({(done ? Green : Red)},{Js.Str(0.28 * pop)})";
                    pen.BeginPath();
                    pen.RoundRect(right - tw - 14, y - Scale.Fs(19), tw + 22, Scale.Fs(27), 4);
                    pen.Fill();
                }
                Draw.Txt(pen, label, right - Scale.Fs(24), y, size, ink, "right", Draw.Display, isCur ? "700" : "600");
                // The mark pops up bigger and settles, round its own middle: growing upwards it ran into REC. No bigger than its own gap,
                // or it covers the last letter of the line.
                var drop = Scale.Fs(size) * Pop * pop * 0.35;
                Draw.Txt(pen, mark, right, y + drop, Js.Round(size * (1 + Pop * pop)), ink, "right", Draw.Display, "700");
                pen.Restore();
            }
            var since = w.T - watch.ToastAt;
            if (watch.Toast == null || !(since < ToastS && w.T >= watch.ToastAt)) return;
            var alpha = Math.Min(1, Math.Min(since / 0.25, (ToastS - since) / 0.5));
            var text = $"{(watch.Good ? "Objective complete" : "Objective failed")}: {watch.Toast}";
            var ty = top + Math.Max(1, rows.Count) * Scale.Fs(Row) + 14;
            var col = $"rgb({(watch.Good ? Green : Red)})";
            pen.Save();
            pen.GlobalAlpha = Math.Max(0, alpha);
            pen.Font = $"700 {Js.Str(Scale.Fs(16))}px {Draw.Display}";
            var wide = pen.MeasureText(text);
            pen.FillStyle = "rgba(0,0,0,.6)";
            pen.BeginPath();
            pen.RoundRect(right - wide - 24, ty - 17, wide + 30, 26, 4);
            pen.Fill();
            pen.FillStyle = col;
            pen.FillRect(right - wide - 24, ty - 17, 3, 26);
            Draw.Txt(pen, text, right - 6, ty, 16, col, "right", Draw.Display, "700");
            pen.Restore();
        }
    }
}
