using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// What the menus and the save need of packages/sim/src/modifiers.ts and career.ts: the twists of a shift, the ranks, and
    /// what a call is worth.
    public sealed class Mod
    {
        public readonly string Id, Name, Blurb, Group, Since;
        public Mod(string id, string name, string blurb, string group, string since = null) => (Id, Name, Blurb, Group, Since) = (id, name, blurb, group, since);

        public static readonly Mod[] All =
        {
            new Mod("fullMoon", "Full Moon", "Everyone is a little weirder. Suspects run, argue and howl more often.", "weather"),
            new Mod("heatwave", "Heatwave", "Suspects tire fast and snap faster. The whole night looks like a fever dream.", "weather"),
            new Mod("rain", "Rain Night", "Wet, dark and hard to see. Nobody wants to fight in the rain. Everybody wants to run home.", "weather", "2026-12-02"),
            new Mod("rookie", "Rookie Partner", "Rides along and narrates. Has never once been helpful.", "dispatch"),
            new Mod("fog", "Fog of Paperwork", "Dispatch details are vague, outdated or flat wrong.", "dispatch"),
            new Mod("viral", "Going Viral", "Everyone is filming. Half the things people pull out are phones. Don't shoot a phone.", "dispatch", "2026-12-02"),
            new Mod("taser5", "Taser at 5%", "One shot, no spare cartridges. Do not spend it on a bystander.", "gear"),
            new Mod("budget", "Budget Cuts", "One spare magazine, and backup is a rumour. The money went to a mural.", "gear"),
            new Mod("surplus", "Taser Surplus", "Procurement ordered 400 tasers by mistake. Three spare cartridges, one spare magazine.", "gear", "2026-12-02"),
            new Mod("donut", "Donut Run", "Bonus XP for clearing calls fast. The donuts are getting cold.", "xp"),
            new Mod("manual", "Nobody Reads the Manual", "Key hints are off. +50% XP for figuring it out yourself.", "xp"),
            new Mod("audit", "Audit Week", "Internal Affairs is reading every report. S and A grades pay extra. Everything else pays in paperwork.", "xp", "2026-12-02"),
        };
        public static Mod ById(string id) => Array.Find(All, m => m.Id == id);
        /// Known, distinct ids in the catalogue's order.
        public static List<string> Clean(Json raw)
        {
            var list = raw != null && raw.IsList ? raw.Items : Array.Empty<Json>();
            return All.Select(m => m.Id).Where(id => list.Any(x => x.IsText && x.Text == id)).ToList();
        }
        /// "Full Moon + Rookie Partner".
        public static string Names(IEnumerable<string> mods) => string.Join(" + ", mods.Select(m => ById(m).Name));

        /// 32-bit FNV-1a, as a seed the rules accept.
        public static uint HashSeed(string text)
        {
            var h = 0x811c9dc5u;
            foreach (var c in text) h = unchecked((h ^ c) * 0x01000193u);
            return h & 0x7fffffff;
        }
        public static uint DailySeed(string date) => HashSeed("paid-leave-pd-daily:" + date);
        static readonly string[] Groups = { "weather", "dispatch", "gear", "xp" };
        /// Today's two: two different groups, one of each, from the date alone.
        public static List<string> Daily(string date)
        {
            var s = HashSeed("paid-leave-pd-mods:" + date);
            double Next()
            {
                unchecked
                {
                    s += 0x6d2b79f5;
                    var t = s;
                    t = (t ^ (t >> 15)) * (t | 1);
                    t ^= t + (t ^ (t >> 7)) * (t | 61);
                    return (t ^ (t >> 14)) / 4294967296.0;
                }
            }
            var first = (int)Math.Floor(Next() * Groups.Length);
            var second = (first + 1 + (int)Math.Floor(Next() * (Groups.Length - 1))) % Groups.Length;
            string Pick(string g)
            {
                var from = All.Where(m => m.Group == g && (m.Since == null || string.CompareOrdinal(m.Since, date) <= 0)).ToArray();
                return from[(int)Math.Floor(Next() * from.Length)].Id;
            }
            var chosen = new[] { Pick(Groups[first]), Pick(Groups[second]) };
            return All.Select(m => m.Id).Where(id => chosen.Contains(id)).ToList();
        }

        /// What finishing the day's official Daily Shift pays, on top of its calls.
        public const double DailyBonusXp = 25;
        /// Extra XP on a call that was worth `worth`: a line each. `seconds` from taking it to clearing it, or null.
        public static List<(string label, double xp)> CallXp(ICollection<string> mods, double worth, double? seconds, string grade)
        {
            var parts = new List<(string, double)>();
            bool Has(string id) => mods != null && mods.Contains(id);
            if (Has("donut") && seconds is { } s && s <= 300) parts.Add(("Donut Run: quick clear", s <= 180 ? 20 : 10));
            if (Has("manual") && worth > 0) parts.Add(("Never read the manual", Js.Round(worth * 0.5)));
            var audit = grade == "S" ? 0.6 : grade == "A" ? 0.3 : 0;
            if (Has("audit") && audit > 0 && worth > 0) parts.Add(("Audit Week: survived", Js.Round(worth * audit)));
            return parts;
        }
    }

    public sealed class Rank
    {
        public readonly string Title, Blurb;
        public readonly double Xp;
        public Rank(string title, double xp, string blurb) => (Title, Xp, Blurb) = (title, xp, blurb);
        public static readonly Rank[] All =
        {
            new Rank("Probationary Liability", 0, "Issued a badge, a radio and a stern look."),
            new Rank("Junior Paperwork Associate", 80, "Has located the form. Has not filled it in."),
            new Rank("Patrol Officer (Pending)", 200, "Approved, pending approval."),
            new Rank("Senior Officer of Record", 380, "Appears in a lot of records."),
            new Rank("Sergeant Major Inconvenience", 620, "Can order a recruit to fetch the coffee."),
            new Rank("Lieutenant Colonel Coffee", 950, "Runs on it. So does the precinct."),
            new Rank("Captain Hindsight", 1400, "Would have done it differently. Was not there."),
            new Rank("Deputy Chief of Optics", 2000, "It is not what happened. It is how it looks."),
            new Rank("Assistant Chief of Plausible Deniability", 2800, "Knew nothing. Saw nothing."),
            new Rank("Chief of Not My Problem", 3800, "The buck stops somewhere else."),
            new Rank("Commissioner of Press Conferences", 5000, "Has a podium. Will not take questions."),
            new Rank("Paid Leave Emeritus", 6500, "Retired with full pay. Still files a report out of habit."),
        };
        /// Which of them a total of XP buys.
        public static int Index(double xp)
        {
            var r = 0;
            for (var i = 0; i < All.Length; i++) if (xp >= All[i].Xp) r = i;
            return r;
        }
        /// How far into its rank a total of XP is.
        public static XpProgress Progress(double xp)
        {
            var i = Index(xp);
            var next = i + 1 < All.Length ? All[i + 1] : null;
            var into = Math.Max(0, Math.Floor(xp) - All[i].Xp);
            var span = next != null ? next.Xp - All[i].Xp : 0;
            return new XpProgress(i, All[i].Title, into, span, next != null ? Math.Min(1, into / span) : 1, next != null ? next.Xp - Math.Floor(xp) : 0);
        }

        const double ShowingUp = 15;
        static double OfGrade(string g) => g switch { "S" => 50, "A" => 30, "B" => 15, "C" => 8, "D" => 4, _ => 0 };
        /// XP for a call known only by its score and grade.
        public static double BaseXp(double score, string grade) => ShowingUp + Js.Round(Math.Max(0, Math.Min(100, score)) / 2) + OfGrade(grade);

        // A review here is what `computeReview` gives, as JSON.
        static double N(Json r, string name) => r[name] is { IsNumber: true } n ? n.Number : 0;
        static bool Is(Json r, string name) => r[name] is { } b && (b.IsTrue || b.IsNumber && b.Number != 0 || b.IsText && b.Text != "" || b.IsObject || b.IsList);
        static bool CleanArrest(Json r) => Is(r, "cuffed") && !Is(r, "dead") && !Is(r, "officerDown") && N(r, "unjustified") == 0 && N(r, "civiliansHitByOfficer") == 0;
        /// What a finished call is worth, line by line.
        public static List<(string label, double xp)> ReviewXp(Json r)
        {
            var score = Math.Max(0, Math.Min(100, N(r, "score")));
            var grade = r["grade"]?.Text ?? "";
            var parts = new List<(string, double)> { ("Showing up", ShowingUp), ("Score " + Js.Str(score), Js.Round(score / 2)) };
            if (OfGrade(grade) != 0) parts.Add(("Grade " + grade, OfGrade(grade)));
            if (CleanArrest(r)) parts.Add(("Clean arrest", 20));
            if (N(r, "unjustified") == 0 && N(r, "civiliansHitByOfficer") == 0 && !Is(r, "officerDown")) parts.Add(("No unjustified shots", 10));
            return parts;
        }
        /// The commendations and complaints a call earns.
        public static List<(bool good, string text)> Personnel(Json r)
        {
            var all = new List<(bool, string)>();
            void If(bool so, bool good, string text) { if (so) all.Add((good, text)); }
            bool Has(string start) => r["items"] is { } items && items.Items.Any(i => i.Items[0].Text.StartsWith(start, StringComparison.Ordinal));
            var people = r["civilians"]?.Items ?? Array.Empty<Json>();
            var down = Is(r, "officerDown");
            var you = r["you"] is { IsNumber: true } y ? (int)y.Number : 0;
            If(N(r, "shots") == 0 && !down, true, "Didn't shoot anyone (again)");
            If(CleanArrest(r), true, "Made an arrest with everyone still breathing");
            If(N(r, "sprayed") > 0 && N(r, "shots") == 0 && N(r, "unjustified") == 0, true, "Picked the spicy option over the loud one");
            If(people.Count > 0 && people.All(c => c["outcome"].Text == "safe" || c["outcome"].Text == "left"), true, "Bystanders survived the experience");
            If(r["grade"]?.Text == "S", true, "Flawless procedure. HR is suspicious");
            If(N(r, "unjustified") > 0, false, "Fired at a threat the footage cannot find");
            If(Has("Tased a bystander"), false, "Tased somebody holding a burrito");
            If(Has("Shot a bystander"), false, "Shot a bystander who was only \"standing nearby\"");
            If(Has("Pepper-sprayed a bystander"), false, "Seasoned a bystander without being asked");
            If(Has("Over-aggressive"), false, "Over-aggressive toward somebody already giving up");
            If(Has("No verbal commands"), false, "Communicated entirely through vibes");
            If(Is(r, "fled"), false, "Suspect left. Officer \"tried\"");
            // Friendly fire goes in the file of whoever pulled the trigger (`you`: this player's officer).
            If(r["officers"] is { } o && you < o.Items.Count && Is(o.Items[you], "friendly"), false, "Shot a partner. The union rep is \"reviewing options\"");
            If(down, false, "Went down on shift and stayed down. On paid leave, naturally");
            If(r["grade"]?.Text == "F" && !down, false, "Footage selected for the training video (the \"don't\" half)");
            return all;
        }
    }
    public sealed class XpProgress
    {
        public readonly int Rank;
        public readonly string Title;
        /// XP earned inside this rank, what the rank takes, 0-1 of the way, and XP still needed.
        public readonly double Into, Span, Frac, ToNext;
        public XpProgress(int rank, string title, double into, double span, double frac, double toNext) =>
            (Rank, Title, Into, Span, Frac, ToNext) = (rank, title, into, span, frac, toNext);
    }
}
