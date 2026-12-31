// From packages/sim/src/career.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Career progression: XP from finished calls, the ranks it buys, and the personnel file (what
    /// the department writes down about you). Pure maths over a Review; nothing here touches a world.
    /// </summary>
    public sealed partial class Rank
    {
        public string title;
        public double xp;
        public string blurb;
    }

    public sealed partial class XpProgress
    {
        public double rank;
        public string title;
        /// <summary>XP earned inside this rank, and what the rank takes to climb (0 at the top).</summary>
        public double into;
        public double span;
        /// <summary>0-1 of the way to the next rank (1 at the top).</summary>
        public double frac;
        /// <summary>XP still needed for the next rank (0 at the top).</summary>
        public double toNext;
    }

    public sealed partial class ReviewXpResult
    {
        public double total;
        public List<(string, double)> parts;
    }

    public sealed partial class PersonnelEntry
    {
        public string kind;
        public string text;
    }

    public static class Career
    {
        /// <summary>The department's ladder. `xp` is what it takes to reach the rank.</summary>
        public static readonly List<Rank> RANKS = new List<Rank> {
            new Rank { title = "Probationary Liability", xp = 0, blurb = "Issued a badge, a radio and a stern look." },
            new Rank {
                title = "Junior Paperwork Associate",
                xp = 80,
                blurb = "Has located the form. Has not filled it in.",
            },
            new Rank { title = "Patrol Officer (Pending)", xp = 200, blurb = "Approved, pending approval." },
            new Rank { title = "Senior Officer of Record", xp = 380, blurb = "Appears in a lot of records." },
            new Rank {
                title = "Sergeant Major Inconvenience",
                xp = 620,
                blurb = "Can order a recruit to fetch the coffee.",
            },
            new Rank { title = "Lieutenant Colonel Coffee", xp = 950, blurb = "Runs on it. So does the precinct." },
            new Rank {
                title = "Captain Hindsight",
                xp = 1400,
                blurb = "Would have done it differently. Was not there.",
            },
            new Rank {
                title = "Deputy Chief of Optics",
                xp = 2000,
                blurb = "It is not what happened. It is how it looks.",
            },
            new Rank {
                title = "Assistant Chief of Plausible Deniability",
                xp = 2800,
                blurb = "Knew nothing. Saw nothing.",
            },
            new Rank { title = "Chief of Not My Problem", xp = 3800, blurb = "The buck stops somewhere else." },
            new Rank {
                title = "Commissioner of Press Conferences",
                xp = 5000,
                blurb = "Has a podium. Will not take questions.",
            },
            new Rank {
                title = "Paid Leave Emeritus",
                xp = 6500,
                blurb = "Retired with full pay. Still files a report out of habit.",
            },
        };

        /// <summary>Index into RANKS for a total of XP.</summary>
        public static double RankIndex(double xp)
        {
            double r = 0;
            for (int i = 0; i < RANKS.Count; i++) if (xp >= RANKS[i].xp) r = i;
            return r;
        }

        public static XpProgress XpProgress(double xp)
        {
            var rank = RankIndex(xp);
            var cur = RANKS[(int)rank];
            var next = RANKS.At(rank + 1);
            var into = Math.Max(0, Math.Floor(xp) - cur.xp);
            var span = next != null ? next.xp - cur.xp : 0;
            return new XpProgress {
                rank = rank,
                title = cur.title,
                into = into,
                span = span,
                frac = next != null ? Math.Min(1, into / span) : 1,
                toNext = next != null ? next.xp - Math.Floor(xp) : 0,
            };
        }

        internal static readonly Table<double?> GRADE_XP = new Table<double?> {
            ["S"] = 50,
            ["A"] = 30,
            ["B"] = 15,
            ["C"] = 8,
            ["D"] = 4,
            ["F"] = 0,
        };

        /// <summary>Everyone who shows up gets this, even when it goes badly.</summary>
        public const double SHOWING_UP_XP = 15;

        /// <summary>XP for a call known only by its score and grade (old saves have nothing more).</summary>
        public static double BaseXp(double score, string grade) =>
            SHOWING_UP_XP + Js.Round(Math.Max(0, Math.Min(100, score)) / 2) + GRADE_XP[grade].Value;

        /// <summary>A clean arrest: suspect cuffed, alive, nobody shot who shouldn't be.</summary>
        internal static bool CleanArrest(Review r) =>
            r.cuffed
            && !r.dead
            && !r.officerDown
            && r.unjustified == 0
            && r.civiliansHitByOfficer == 0;

        /// <summary>What a finished call is worth, line by line.</summary>
        public static ReviewXpResult ReviewXp(Review r)
        {
            var score = Js.IsFinite(r.score) ? Math.Max(0, Math.Min(100, r.score)) : 0;
            var gradeXp = GRADE_XP[r.grade] ?? 0;
            var parts = new List<(string, double)> {
                ("Showing up", SHOWING_UP_XP),
                ($"Score {Js.Str(score)}", Js.Round(score / 2)),
            };
            if (Js.Truthy(gradeXp)) parts.Add(($"Grade {r.grade}", gradeXp));
            if (CleanArrest(r)) parts.Add(("Clean arrest", 20d));
            if (r.unjustified == 0 && r.civiliansHitByOfficer == 0 && !r.officerDown)
            {
                parts.Add(("No unjustified shots", 10d));
            }
            return new ReviewXpResult { total = parts.Reduce(0d, (a, pair) => a + pair.Item2), parts = parts };
        }

        internal static bool Has(Review r, string start) =>
            (r.items ?? new List<(string, double)>()).Exists(pair => pair.Item1.Starts(start));

        /// <summary>The commendations and complaints a call earns, in the department's own voice.</summary>
        public static List<IPersonnelEntry> PersonnelEntries(Review r)
        {
            var @out = new List<IPersonnelEntry>();
            double Good(string text) => @out.Push(new PersonnelEntry { kind = "commendation", text = text });
            double Bad(string text) => @out.Push(new PersonnelEntry { kind = "complaint", text = text });
            if (r.shots == 0 && !r.officerDown) Good("Didn't shoot anyone (again)");
            if (CleanArrest(r)) Good("Made an arrest with everyone still breathing");
            if (r.sprayed > 0 && r.shots == 0 && r.unjustified == 0) Good("Picked the spicy option over the loud one");
            if ((r.civilians?.Count ?? 0) > 0
                && r.civilians.TrueForAll(c => c.outcome == "safe" || c.outcome == "left"))
                Good("Bystanders survived the experience");
            if (r.grade == "S") Good("Flawless procedure. HR is suspicious");
            if (r.unjustified > 0) Bad("Fired at a threat the footage cannot find");
            if (Has(r, "Tased a bystander")) Bad("Tased somebody holding a burrito");
            if (Has(r, "Shot a bystander")) Bad("Shot a bystander who was only \"standing nearby\"");
            if (Has(r, "Pepper-sprayed a bystander")) Bad("Seasoned a bystander without being asked");
            if (Has(r, "Over-aggressive")) Bad("Over-aggressive toward somebody already giving up");
            if (Has(r, "No verbal commands")) Bad("Communicated entirely through vibes");
            if (r.fled) Bad("Suspect left. Officer \"tried\"");
            // Friendly fire goes in the file of whoever pulled the trigger (`you`: this player's officer).
            if (Js.Truthy(r.officers?.At(r.you ?? 0)?.friendly))
                Bad("Shot a partner. The union rep is \"reviewing options\"");
            if (r.officerDown) Bad("Went down on shift and stayed down. On paid leave, naturally");
            if (r.grade == "F" && !r.officerDown) Bad("Footage selected for the training video (the \"don't\" half)");
            return @out;
        }
    }
}
