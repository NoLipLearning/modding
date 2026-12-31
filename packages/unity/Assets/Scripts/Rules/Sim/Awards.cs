// From packages/sim/src/awards.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// End-of-shift awards (plan O9): one silly award per officer on a co-op shift, picked from what
    /// each one actually did across the shift's calls. Pure, so every peer hands out the same ones.
    /// </summary>
    public sealed partial class Award
    {
        public string name;
        public string award;
        public string why;
    }

    public sealed partial class Tally
    {
        public double shots;
        public double tasers;
        public double talk;
        public double hitsTaken;
        public double searches;
        public double downFor;
        public double partners;
    }

    public sealed partial class Awards2
    {
        public string award;
        public Func<Tally, double> of;
        public Func<double, string> why;
    }

    public sealed partial class Leftover
    {
        public string award;
        public string why;
    }

    public static class Awards
    {
        /// <summary>The awards in the order they are handed out; each goes to the officer with the most of it.</summary>
        internal static readonly List<Awards2> AWARDS = new List<Awards2> {
            new Awards2 {
                award = "Friendly Fire Medal",
                of = t => t.partners,
                why = n => $"Hit a partner {Times(n)}. HR has a folder now.",
            },
            new Awards2 {
                award = "Paid Leave",
                of = t => t.downFor,
                why = n => $"Spent {Js.Str(Js.Round(n))} s on the ground, on the clock.",
            },
            new Awards2 {
                award = "Most Paperwork",
                of = t => t.shots,
                why = n => $"{Js.Str(n)} round{(n == 1 ? "" : "s")} fired. Each one is a form.",
            },
            new Awards2 {
                award = "Human Shield",
                of = t => t.hitsTaken,
                why = n => $"Took {Js.Str(n)} hit{(n == 1 ? "" : "s")} so others didn't have to.",
            },
            new Awards2 {
                award = "Tase First",
                of = t => t.tasers,
                why = n => $"Fired the taser {Times(n)}. Questions came later.",
            },
            new Awards2 {
                award = "Probable Cause",
                of = t => t.searches,
                why = n => $"Patted down {Js.Str(n)} {(n == 1 ? "person" : "people")}. Found feelings.",
            },
            new Awards2 {
                award = "Community Relations",
                of = t => t.talk,
                why = n => $"Said {Js.Str(n)} thing{(n == 1 ? "" : "s")} out loud. A department record.",
            },
        };

        /// <summary>For anyone left over: nothing stood out, which is its own kind of achievement.</summary>
        internal static readonly List<Leftover> LEFTOVER = new List<Leftover> {
            new Leftover { award = "Perfect Attendance", why = "Was there. Allegedly." },
            new Leftover { award = "Background Officer", why = "Appears in the footage. Somewhere." },
            new Leftover { award = "Moral Support", why = "Stood near the incidents with intent." },
            new Leftover { award = "Designated Driver", why = "Drove the car. That was the whole contribution." },
            new Leftover { award = "Snack Coordinator", why = "Nobody saw what they did, but the donuts were gone." },
        };

        internal static string Times(double n) => n == 1 ? "once" : n == 2 ? "twice" : $"{Js.Str(n)} times";

        internal static List<Tally> Tally(List<Recording> recs, double count)
        {
            var @out = Js.Range<Tally>(
                count,
                () => new Tally {
                    shots = 0,
                    tasers = 0,
                    talk = 0,
                    hitsTaken = 0,
                    searches = 0,
                    downFor = 0,
                    partners = 0,
                }
            );
            foreach (var rec in recs.Each())
            {
                var downAt = new JsMap<double, double?>();
                foreach (var e in rec.events.Each())
                {
                    var t = @out.At(e.oi ?? 0);
                    if (t == null) continue;
                    if (e.type == "shot" && Js.Same(e.by, "officer")) t.shots++;
                    else if (e.type == "taser" || e.type == "beanbag" && Js.Truthy(e.hit)) t.tasers++;
                    else if (e.type == "cmd" && e.group != "radio") t.talk++;
                    else if (e.type == "officerHit")
                    {
                        t.hitsTaken++;
                        if (e.ff != null && @out.At(e.ff.Value) != null) @out[(int)e.ff.Value].partners++;
                    }
                    else if (e.type == "search") t.searches++;
                    else if (e.type == "officerFell") downAt.Set(e.oi ?? 0, e.t);
                    else if (e.type == "officerUp")
                    {
                        var at = downAt.Get(e.oi ?? 0);
                        if (at != null) t.downFor += e.t - at.Value;
                        downAt.Delete(e.oi ?? 0);
                    }
                }
                foreach (var (oi, at) in downAt) @out[(int)oi].downFor += rec.duration - at.Value;
            }
            return @out;
        }

        /// <summary>One award per officer (names in officer order), all different. Empty for a solo shift.</summary>
        public static List<Award> ShiftAwards(List<Recording> recs, List<string> names)
        {
            if (names.Count < 2) return new List<Award>();
            var t = Tally(recs, names.Count);
            var given = new JsMap<double, Leftover>();
            foreach (var a in AWARDS.Each())
            {
                double best = -1;
                double most = 0;
                t.ForAll(
                    (x, i) =>
                    {
                        var v = a.of(x);
                        if (!given.Has(i) && v > most)
                        {
                            best = i;
                            most = v;
                        }
                    }
                );
                if (best >= 0) given.Set(best, new Leftover { award = a.award, why = a.why(most) });
            }
            double left = 0;
            return names.Map(
                (name, i) =>
                {
                    var g = given.Get(i) ?? LEFTOVER[(int)(left++ % LEFTOVER.Count)];
                    return new Award { name = name, award = g.award, why = g.why };
                }
            );
        }
    }
}
