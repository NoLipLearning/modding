// From packages/director/src/adaptive.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class KeepPursuitsEvents
    {
        public string type;
        public double t;
    }

    public static class DirectorAdaptive
    {
        // Timings are derived only from the recorded action, never a local narrator's
        // speaking rate, language, device capability or history of recently heard lines.
        public static VideoPlan AdaptReplay(VideoPlan @base)
        {
            var freezes = new List<Freeze>();
            var slow = new List<List<double>>();
            var voiceovers = new List<VideoPlanVoiceovers>(@base.voiceovers ?? new List<VideoPlanVoiceovers>());
            var paired = @base.freezes.FindAll(f => f.orbit != null).ConvertAll(f => f.t);
            bool Reveal(Freeze f) => Js.Re(@"^(KNIFE|HANDGUN|UNKNOWN OBJECT)$", "").IsMatch(f.label);
            bool AtShot(double t) => paired.Exists(s => Math.Abs(t - s) < 0.001);
            foreach (var f in @base.freezes.Each())
            {
                if (f.orbit == null && AtShot(f.t)) continue;
                var last = freezes.FromEnd(1);
                var reach = Js.Re(@" REACHES", "").IsMatch(f.label);
                var nearReveal = reach
                && @base.freezes.Exists(g => Reveal(g) && g.t >= f.t && g.t - f.t < 2.5);
                // Keep the action and its on-screen marker, without a second narration stop.
                if (nearReveal
                    || Js.Re(@" STRUCK$", "").IsMatch(f.label)
                    && !f.label.Starts("OFFICER")
                    && paired.Exists(t => f.t >= t && f.t - t < 2))
                    continue;
                if (last != null && f.orbit == null && !Reveal(f) && f.t - last.t < 1.45)
                {
                    voiceovers.Add(new VideoPlanVoiceovers { t = f.t, text = f.text });
                    continue;
                }
                var routine = f.label == "DRIVER EXITS VEHICLE";
                if (routine)
                {
                    voiceovers.Add(new VideoPlanVoiceovers { t = f.t, text = f.text });
                    continue;
                }
                var hold = 1.95;
                var lead = 0.42;
                var text = f.text;
                if (f.orbit != null)
                {
                    var shot = @base.freezes.Find(g => g.t == f.t && g.orbit == null);
                    var warning = shot?.text.Contains("no weapon is visible");
                    text = f.orbit.shot != null
                        ? "First round fired. Here is the same moment from another angle."
                        : warning == true
                            ? "No weapon is visible at this moment."
                            : "First shot. About "
                            + Js.Str(DirectorNarration.Feet(f.orbit.dist))
                            + " feet apart.";
                    hold = 5.5;
                    lead = 0.55;
                }
                else if (Reveal(f))
                {
                    hold = f.label == "UNKNOWN OBJECT" ? 2.25 : 1.65;
                    lead = 0.67;
                    text = f.label == "UNKNOWN OBJECT"
                        ? "Later identified as a phone."
                        : f.label == "KNIFE" ? "Knife visible." : "Handgun visible.";
                }
                else if (f.label == "TASER DEPLOYED")
                {
                    text = "Taser deployed.";
                    hold = 1.8;
                    lead = 0.5;
                }
                else if (reach)
                {
                    hold = 1.4;
                    lead = 0.3;
                }
                freezes.Add(new Freeze(f) { hold = hold, text = text });
                var a = Math.Max(Math.Max(0, f.t - lead), last?.t ?? 0);
                foreach (var item in @base.skips)
                {
                    var b = item[1];
                    if (b <= f.t) a = Math.Max(a, b);
                }
                if (a < f.t) slow.Add(new List<double> { a, f.t });
            }
            // Avoid cutting away for a few frames just as the weapon comes into view.
            var dashCuts = @base.dashCuts.Map(
                (pair, i) =>
                {
                    if (i != 0) return new List<double> { pair[0], pair[1] };
                    var key = freezes.Find(f => f.t >= pair[0] && f.t <= pair[1] + 1.2);
                    return key != null
                        ? new List<double> {
                            pair[0],
                            Math.Min(Math.Min(pair[1], pair[0] + 2.4), Math.Max(pair[0], key.t - 0.85)),
                        }
                        : new List<double> { pair[0], pair[1] };
                }
            ).FindAll(pair => pair[1] - pair[0] >= 1.1);
            return new VideoPlan(@base) {
                freezes = freezes,
                slow = slow,
                dashCuts = dashCuts,
                voiceovers = voiceovers.SortJs((a, b) => a.t - b.t),
            };
        }

        public static VideoPlan BuildAdaptivePlan(
            Recording rec,
            Review review,
            string introText,
            BuildAdaptivePlanOpts opts = null
        )
        {
            opts ??= new BuildAdaptivePlanOpts();
            return KeepPursuits(
                AdaptReplay(DirectorPlan.BuildPlan(rec, review, introText, opts)),
                rec.events.ConvertAll<IKeepPursuitsEvents>(x1 => x1)
            );
        }

        // The quiet-time filter cannot tell a foot pursuit from an empty road.
        // Reclaim skipped stretches, accelerating only the uneventful middle.
        public static VideoPlan KeepPursuits(VideoPlan @base, List<IKeepPursuitsEvents> events)
        {
            double? start = null;
            var skips = @base.skips;
            var pursuit = new List<List<double>>();
            void Close(double end)
            {
                if (start == null) return;
                var from = start;
                start = null;
                skips = skips.FlatMap(
                    pair =>
                    {
                        if (pair[0] >= end || pair[1] <= from.Value)
                            return new List<List<double>> { new List<double> { pair[0], pair[1] } };
                        var rest = new List<List<double>>();
                        if (pair[0] < from.Value) rest.Add(new List<double> { pair[0], from.Value });
                        if (pair[1] > end) rest.Add(new List<double> { end, pair[1] });
                        return rest;
                    }
                );
                pursuit.Add(new List<double> { from.Value, end });
            }
            foreach (var e in events.Each())
            {
                if (e.type == "flee") start ??= e.t;
                if (new List<string> {
                        "escaped",
                        "caught",
                        "cuffed",
                        "down",
                        "tased",
                        "takedown",
                        "kneel",
                        "hide",
                    }.Contains(e.type))
                    Close(e.t);
            }
            Close(@base.duration);
            return new VideoPlan(@base) { skips = skips, pursuit = pursuit };
        }
    }
}
