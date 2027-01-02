// From packages/director/src/best.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class BestPart
    {
        /// <summary>Which of the recordings.</summary>
        public double index;
        public double start;
        public double end;
        public string label;
        /// <summary>Shown at `FALL_SPEED`.</summary>
        public List<double> slow;
        /// <summary>Whose bodycam shows it (the fall).</summary>
        public double? cam;
    }

    public sealed partial class Fall
    {
        public double index;
        public double t;
        public double score;
        public double cam;
        public string id;
    }

    public sealed partial class All2
    {
        public double start;
        public double end;
        public double peak;
        public double score;
        public string label;
        public double index;
    }

    public sealed partial class Got
    {
        public double index;
        public double peak;
        public double score;
        public string label;
        public Fall fall;
    }

    public static class DirectorBest
    {
        /// <summary>
        /// How a shift ends (Eric, Dec 25): your three best moments, the best one last, and the best fall of the
        /// night in slow motion. Worked out from the recordings alone, so every peer finds the same three.
        /// </summary>
        public const double BEST_N = 3;

        /// <summary>Seconds of the short card before each moment, and of the awards card that ends the saved file.</summary>
        public const double REEL_CARD_S = 1.2;

        public const double REEL_AWARDS_S = 4;

        /// <summary>Seconds of footage before a moment's peak and after it.</summary>
        internal const double LEAD_S = 4;

        internal const double TAIL_S = 4;

        /// <summary>The fall's slow part: how slow, and from when to when around the moment they drop fastest.</summary>
        public const double FALL_SPEED = 0.3;

        internal const double SLOW_LEAD_S = 0.5;

        internal const double SLOW_TAIL_S = 0.9;

        /// <summary>How long after the first limp moment a fall is still going on (a tased man stands stiff first).</summary>
        internal const double FALL_S = 4;

        /// <summary>Two frames further apart than this: the recording was thinned out there, and slow motion would stutter.</summary>
        internal const double GAP_S = 0.12;

        /// <summary>A flop on the spot is worth about 1; under this nobody would call it a fall.</summary>
        internal const double WORTH = 0.7;

        /// <summary>Another moment needs this share of the best one's score, and a call already in the list counts for less.</summary>
        internal const double SHARE = 0.25;

        internal const double SAME_CALL = 0.6;

        internal const double APART_S = 8;

        internal static Vec3 At(List<double> b, double i) =>
            new Vec3 { x = b[(int)i], y = b[(int)(i + 1)], z = b[(int)(i + 2)] };

        /// <summary>The best fall that somebody's bodycam really saw: how far they flew, how high and how far down they came.</summary>
        public static Fall BestFall(List<IBestFallRecs> recs, Func<double, TypesFrame, Vec3, Vec3, bool> clear = null)
        {
            clear ??= (_1, _2, _3, _4) => true;
            Fall best = null;
            foreach (var (index, rec) in recs.Entries())
            {
                var before = new JsSet<string>();
                // Who lies where, worked out once a picture: every fall looks four seconds ahead, and a brawl has dozens.
                var limp = new JsMap<string, List<double>>[rec.frames.Count];
                JsMap<string, List<double>> Limp(int at) => limp[at] ??= new JsMap<string, List<double>>(DirectorLimpBodies.LimpBodies(rec.frames[at]));
                foreach (var (i, f0) in rec.frames.Entries())
                {
                    var now = new JsSet<string>();
                    foreach (var (id, body) in Limp((int)i))
                    {
                        now.Add(id);
                        if (before.Has(id) || i == 0 || f0.t - rec.frames[(int)(i - 1)].t > GAP_S) continue;
                        var from = At(body, DirectorLimpBodies.HIPS);
                        var neck = body[(int)(DirectorLimpBodies.NECK + 1)];
                        double far = 0;
                        double up = 0;
                        double drop = 0;
                        var last = f0;
                        var t = f0.t;
                        double fastest = 0;
                        var high = neck;
                        var end = from;
                        for (double k = i + 1; k < rec.frames.Count; k++)
                        {
                            var f = rec.frames[(int)k];
                            if (f.t > f0.t + FALL_S || f.t - last.t > GAP_S) break;
                            var b = Limp((int)k).Get(id);
                            if (b == null) break;
                            var y = b[(int)(DirectorLimpBodies.NECK + 1)];
                            var speed = (high - y) / Math.Max(1e-3, f.t - last.t);
                            if (speed > fastest) (t, fastest) = (f.t, speed);
                            high = y;
                            last = f;
                            end = At(b, DirectorLimpBodies.HIPS);
                            far = Math.Max(far, V8.Hypot(end.x - from.x, end.z - from.z));
                            up = Math.Max(up, end.y - from.y);
                            drop = Math.Max(drop, neck - y);
                        }
                        var size = drop * 0.8 + far * 0.6 + up * 1.5;
                        if (drop < 0.4 || size < WORTH || size <= (best?.score ?? 0)) continue;
                        // Somebody has to be looking: at them as they go, and still when they land.
                        double cam = -1;
                        var view = 0.25;
                        new List<OfficerFrame> {
                            f0.officer,
                            Js.Spread(f0.others ?? new List<OfficerFrame>()),
                        }.ForAll(
                            (o, oi) =>
                            {
                                if (id == $"officer:{Js.Str(oi)}") return;
                                var later = Js.Truthy(oi) ? last.others?.At(oi - 1) : last.officer;
                                if (later == null) return;
                                var v = Math.Min(
                                    DirectorPartnerCams.ViewScore(o, from),
                                    DirectorPartnerCams.ViewScore(later, end)
                                );
                                var eye = new Vec3(o.pos) { y = o.pos.y + 1.4 };
                                if (v > view
                                    && clear(index, f0, eye, At(body, DirectorLimpBodies.NECK))
                                    && !DirectorPartnerCams.AgainstSomething((a, b) => clear(index, f0, a, b), eye, o))
                                    (cam, view) = (oi, v);
                            }
                        );
                        if (cam >= 0 && size * (0.5 + view / 2) > (best?.score ?? 0))
                            best = new Fall {
                                index = index,
                                t = t,
                                score = size * (0.5 + view / 2),
                                cam = cam,
                                id = id,
                            };
                    }
                    before = now;
                }
            }
            return best;
        }

        /// <summary>The moments to show, in the order to show them: up to three, the best one last.</summary>
        public static List<BestPart> PlanBest(
            List<PlanBestRecs> recs,
            Func<double, TypesFrame, Vec3, Vec3, bool> clear = null
        )
        {
            var fall = BestFall(recs.ConvertAll<IBestFallRecs>(x1 => x1), clear);
            var all = recs.FlatMap(
                (r, index) => DirectorClip.PickMoments(r, BEST_N).ConvertAll(
                    m => Js.Make(new All2 { index = index }, o2 =>
                    {
                        o2.Assign(m);
                    })
                )
            ).FindAll(m => m.score > 0);
            var top = Js.Max(new List<double> { 0, Js.Spread(all.ConvertAll(m => m.score)) });
            var got = new List<Got>();
            if (fall != null)
            {
                // It takes the place of the moment it happened in, and is worth at least a runner-up.
                var near = all.FindAll(m => m.index == fall.index && Math.Abs(m.peak - fall.t) < APART_S);
                var score = Js.Max(new List<double> { top * SHARE, Js.Spread(near.ConvertAll(m => m.score)) });
                got.Add(new Got { index = fall.index, peak = fall.t, score = score, label = "Best fall", fall = fall });
            }
            while (got.Count < BEST_N)
            {
                All2 next = null;
                var worth = top * SHARE;
                foreach (var m in all)
                {
                    if (got.Exists(g => g.index == m.index && Math.Abs(g.peak - m.peak) < APART_S)) continue;
                    var w = m.score * (got.Exists(g => g.index == m.index) ? SAME_CALL : 1);
                    if (w > worth || w == worth && next == null) (next, worth) = (m, w);
                }
                if (next == null) break;
                got.Add(new Got { index = next.index, peak = next.peak, score = next.score, label = next.label });
            }
            got.SortJs((a, b) => a.score - b.score);
            return got.ConvertAll(
                g =>
                {
                    var dur = LitUntil(recs[(int)g.index]);
                    var len = Math.Min(dur, LEAD_S + TAIL_S);
                    var start = Math.Max(0, Math.Min(g.peak - LEAD_S, dur - len));
                    var part = new BestPart { index = g.index, start = start, end = start + len, label = g.label };
                    if (g.fall == null) return part;
                    var slow = new List<double> {
                        Math.Max(start, g.fall.t - SLOW_LEAD_S),
                        Math.Min(part.end, g.fall.t + SLOW_TAIL_S),
                    };
                    return new BestPart(part) { slow = slow, cam = g.fall.cam };
                }
            );
        }

        /// <summary>After the button is pressed the picture is still there for this long (client/src/render/camOff.ts).</summary>
        const double CAM_OFF_CUT_S = 0.12;

        /// <summary>Until when a recording has a picture: a moment late in a call ended on black once the bodycam was switched off.</summary>
        static double LitUntil(PlanBestRecs rec)
        {
            var off = rec.events.Find(e => e.type == "camOff");
            return off != null ? Math.Min(rec.duration, off.t + CAM_OFF_CUT_S) : rec.duration;
        }

        /// <summary>How fast a moment plays at footage time `t`.</summary>
        public static double BestSpeed(BestSpeedP p, double t) =>
            p.slow != null && t >= p.slow[0] && t < p.slow[1] ? FALL_SPEED : 1;

        /// <summary>How long a moment takes to watch, slow part included (s).</summary>
        public static double BestSeconds(BestSecondsP p) =>
            p.end - p.start + (p.slow != null ? (p.slow[1] - p.slow[0]) * (1 / FALL_SPEED - 1) : 0);
    }
}
