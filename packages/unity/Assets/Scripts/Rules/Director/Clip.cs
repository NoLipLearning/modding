// From packages/director/src/clip.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>A stretch of footage worth sharing: `start` to `end` seconds of call time, built around the `peak` event.</summary>
    public sealed partial class DirectorClipMoment
    {
        public double start;
        public double end;
        public double peak;
        public double score;
        public string label;
    }

    public static class DirectorClip
    {
        /// <summary>The shortest and longest clip the one-key share makes (TikTok and Shorts like 15-30 s).</summary>
        public const double CLIP_MIN_S = 10;

        public const double CLIP_MAX_S = 30;

        /// <summary>Seconds of lead-up before the peak, and of reaction after it: about 17 s around the moment.</summary>
        internal const double LEAD_S = 7;

        internal const double TAIL_S = 10;

        /// <summary>What each kind of event is worth. Action first, then the funny and the aftermath.</summary>
        public static double Weight(SimEvent e)
        {
            switch (e.type)
            {
                case "shot":
                    return Js.Truthy(e.hit) && ((Hit)e.hit).kind != "world" ? 8 : 5;
                case "officerDown":
                    return 9;
                case "officerHit":
                    // A partner shot by mistake is the clip everyone wants (plan V2).
                    return e.ff != null ? 9 : 7;
                case "civilianHit":
                    return e.dead == true ? 9 : 7;
                case "down":
                    return e.dead == true ? 9 : 7;
                case "taser":
                    return Js.Truthy(e.hit) ? 6 : 4;
                case "beanbag":
                    return e.down == true ? 7 : Js.Truthy(e.hit) ? 5 : 3;
                case "spray":
                    return Js.Truthy(e.hit) ? 5 : 3;
                case "takedown":
                    return e.ok == true ? 6 : 3;
                case "stab":
                    return Js.Truthy(e.hit) ? 7 : 3;
                case "carHit":
                    // A tyre, the roof gun, foam: funny, but there are a lot of them.
                    if (Js.Re(@"^(tyre|cannon|blast|foam|blanket)$", "").IsMatch((string)e.car)) return 3;
                    return Js.Same(e.kind, "hit") ? 9 : 5;
                case "carCrash":
                    return 6;
                case "cuffed":
                    return 5;
                case "escaped":
                    return 4;
                case "flee":
                    return 4;
                case "caught":
                    return 5;
                case "revived":
                    return 5;
                case "twist":
                    return e.id == "gag" ? 5 : 4;
                case "reveal":
                    return 4;
                case "reach":
                    return 2.5;
                case "brawlHit":
                    return 2;
                case "aggression":
                    return 2;
                case "secured":
                    return 2;
                case "aid":
                    return 2;
                case "emsBoom":
                    return 9;
                case "emsArrived":
                    return 1;
                case "tell":
                    return 1;
                default:
                    return 0;
            }
        }

        internal static bool IsTalk(SimEvent e) => e.type == "speak" && !Js.Same(e.who, "dispatch");

        /// <summary>The event the clip is named after.</summary>
        internal static string Label(SimEvent e)
        {
            switch (e.type)
            {
                case "shot":
                    return Js.Same(e.by, "officer") ? "Shots fired" : "Suspect fires";
                case "officerDown":
                    return "Officer down";
                case "officerHit":
                    return e.ff != null ? "Friendly fire" : "Officer hit";
                case "down":
                    return e.dead == true ? "Suspect down" : "Suspect down";
                case "taser":
                    return "Taser";
                case "beanbag":
                    return "Beanbag";
                case "takedown":
                    return "Takedown";
                case "cuffed":
                    return "Cuffed";
                case "escaped":
                case "flee":
                    return "Pursuit";
                case "twist":
                    return "Plot twist";
                case "caught":
                    return "Caught lying";
                case "revived":
                    return "Narcan";
                default:
                    return "Highlight";
            }
        }

        /// <summary>
        /// The single best 10-30 second moment of a call, found from the recorded events alone (so every peer
        /// and every replay picks the same one). Each weighted event is tried as the peak; a window scores
        /// what happens in it (action, a reaction line afterwards, a mix of different things) and the best
        /// window wins, the earlier one on a tie. A call with nothing in it gets the stretch around its first
        /// talk or, failing that, its middle.
        /// </summary>
        public static DirectorClipMoment PickBestMoment(IPickMomentsRec rec)
        {
            return PickMoments(rec, 1)[0];
        }

        /// <summary>A runner-up card needs at least this share of the best one's score: no forced, empty cards.</summary>
        internal const double RUNNER_UP = 0.25;

        /// <summary>Two cards' peaks at least this far apart, so they show different things.</summary>
        internal const double APART_S = 8;

        /// <summary>
        /// The best few moments for the review's "Best moments" cards (plan V2), best first, each a
        /// different stretch of the call. A quiet call gets one card, never filler.
        /// </summary>
        public static List<DirectorClipMoment> PickMoments(IPickMomentsRec rec, double max = 3)
        {
            var dur = Math.Max(0, rec.duration);
            var ev = rec.events;
            DirectorClipMoment Frame(double peak, double score, string lab)
            {
                var start = peak - LEAD_S;
                var end = peak + TAIL_S;
                if (start < 0)
                {
                    end -= start;
                    start = 0;
                }
                if (end > dur)
                {
                    start = Math.Max(0, start - (end - dur));
                    end = dur;
                }
                // Stay inside 10..30 s whenever the call is long enough.
                if (end - start < CLIP_MIN_S && dur >= CLIP_MIN_S)
                {
                    start = Math.Max(0, Math.Min(start, dur - CLIP_MIN_S));
                    end = start + CLIP_MIN_S;
                }
                if (end - start > CLIP_MAX_S) end = start + CLIP_MAX_S;
                return new DirectorClipMoment {
                    start = start,
                    end = end,
                    peak = Math.Min(Math.Max(peak, start), end),
                    score = score,
                    label = lab,
                };
            }
            var all = new List<DirectorClipMoment>();
            foreach (var e in ev.Each())
            {
                var w = Weight(e);
                if (w <= 0 || e.t > dur) continue;
                var score = w * 1.4;
                var kinds = new JsSet<string>();
                double reaction = 0;
                foreach (var o in ev.Each())
                {
                    if (o == e || o.t < e.t - LEAD_S || o.t > e.t + TAIL_S) continue;
                    var ow = Weight(o);
                    // Closer to the peak counts for more.
                    var near = 1 - Math.Min(1, Math.Abs(o.t - e.t) / (LEAD_S + TAIL_S)) * 0.5;
                    score += ow * 0.6 * near;
                    if (ow > 0) kinds.Add(o.type);
                    // Someone reacting (a line or a command) in the seconds after the action.
                    if (o.t > e.t && o.t <= e.t + 4 && (IsTalk(o) || o.type == "cmd")) reaction += 1;
                }
                score += Math.Min(reaction, 3) * 1.2 + Math.Min((double)kinds.Count, 4) * 0.8;
                all.Add(Frame(e.t, score, Label(e)));
            }
            // Best first; on a tie the earlier one (the sort is stable and events are in time order).
            all.SortJs((a, b) => b.score - a.score);
            var @out = new List<DirectorClipMoment>();
            foreach (var m in all.Each())
            {
                if (@out.Count >= max) break;
                if (@out.Count != 0 && m.score < @out[0].score * RUNNER_UP) break;
                if (@out.Exists(o => Math.Abs(o.peak - m.peak) < APART_S || Overlap(o, m) > 0.5)) continue;
                @out.Add(m);
            }
            if (@out.Count != 0) return @out;
            var talk = ev.Find(IsTalk);
            return new List<DirectorClipMoment> { Frame(talk?.t ?? dur / 2, 0, "Highlight") };
        }

        /// <summary>How much of the shorter of two moments the other covers (0..1).</summary>
        internal static double Overlap(DirectorClipMoment a, DirectorClipMoment b)
        {
            var o = Math.Min(a.end, b.end) - Math.Max(a.start, b.start);
            return o <= 0 ? 0 : o / Math.Max(1e-9, Math.Min(a.end - a.start, b.end - b.start));
        }
    }
}
