using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// The player's progress (packages/client/src/saves.ts). It is kept as the JSON it is on the disk and never changed: whoever adds
    /// something gets a new one. So a field that some other build wrote into a record goes back to the disk as it was.
    public sealed class SaveData
    {
        public const int History = 20, DailyKept = 90, PersonnelLog = 30;
        public readonly Json Raw;
        SaveData(Json raw) => Raw = raw;

        // ---- What is in it ----
        public Json Profile => Raw["profile"];
        public Json Career => Raw["career"];
        /// Finished calls, newest first: incidentId, score, grade, outcome, at.
        public IReadOnlyList<Json> Runs => Raw["history"].Items;
        /// Finished shifts, newest first: at, duration, calls, grades, score; rookie and roam when they are there.
        public IReadOnlyList<Json> Shifts => Raw["shifts"].Items;
        /// Daily Shifts, newest first: date, mods, score, grades, calls, done, at, practice, practiceBest.
        public IReadOnlyList<Json> Daily => Raw["daily"].Items;
        public Json Campaign => Raw["campaign"];
        public Json Personnel => Raw["personnel"];
        public Json Tutorials => Raw["tutorials"];
        public string Name => Profile["name"].Text;
        public double Created => Profile["created"].Number;
        public double PlayTime => Profile["playTime"].Number;
        /// One of the career's numbers: calls, shifts, arrests, shotsFired, hits, unjustifiedShots, suspectsKilled, officersDown, xp, days.
        public double Count(string name) => Career[name].Number;
        public double Xp => Count("xp");
        public Json Best(string incident) => Career["best"][incident];
        public (string uniform, string livery) Cosmetics => (Raw["cosmetics"]["uniform"].Text, Raw["cosmetics"]["livery"].Text);

        /// `{ ...o, name: value, ... }`
        static Json With(Json o, params (string name, Json value)[] more)
        {
            var j = o.Copy();
            foreach (var (n, v) in more) j[n] = v;
            return j;
        }
        SaveData With(params (string, Json)[] more) => new SaveData(With(Raw, more));
        public SaveData WithCosmetics(string uniform, string livery) => With(("cosmetics", Json.Object(("uniform", uniform), ("livery", livery))));
        /// The developer menu's XP.
        public SaveData WithXp(double xp) => With(("career", With(Career, ("xp", xp))));
        public SaveData WithName(string name) => With(("profile", With(Profile, ("name", name))));

        public static SaveData Empty() => new SaveData(Json.Object(
            ("version", 3),
            ("profile", Json.Object(("name", ""), ("created", 0), ("playTime", 0))),
            ("career", Json.Object(("calls", 0), ("shifts", 0), ("arrests", 0), ("shotsFired", 0), ("hits", 0), ("unjustifiedShots", 0), ("suspectsKilled", 0),
                ("officersDown", 0), ("xp", 0), ("best", Json.Object()), ("days", 0), ("lastDay", ""))),
            ("history", Json.List()), ("shifts", Json.List()), ("daily", Json.List()),
            ("campaign", Json.Object(("progress", Json.Object()), ("unlocked", Json.List()), ("flags", Json.Object()))),
            ("personnel", Json.Object(("commendations", 0), ("complaints", 0), ("log", Json.List()))),
            ("cosmetics", Json.Object(("uniform", "navy"), ("livery", "classic"))),
            ("tutorials", Json.Object())));

        // ---- Reading one, of any known version ----
        static bool Text(Json o, params string[] names) => names.All(n => o[n] is { IsText: true });
        static bool Number(Json o, params string[] names) => names.All(n => o[n] is { IsNumber: true });
        static bool Grade(Json g) => g?.Text is { } s && (s == "S" || s == "A" || s == "B" || s == "C" || s == "D" || s == "F");
        static bool Grades(Json l) => l is { IsList: true } && l.Items.All(Grade);
        static double Amount(Json n) => n is { IsNumber: true } && !double.IsInfinity(n.Number) && n.Number >= 0 ? n.Number : 0;
        /// A count: whole and not negative, else 0.
        static double Whole(Json n) => Math.Floor(Amount(n));
        static bool IsRun(Json o) => Text(o, "incidentId", "outcome") && Number(o, "score", "at") && Grade(o["grade"]);
        static bool IsRecord(Json o) => (o["kind"]?.Text == "commendation" || o["kind"]?.Text == "complaint") && Text(o, "text", "incidentId") && Number(o, "at");
        static bool IsShift(Json o) => Number(o, "at", "duration", "calls", "score") && Grades(o["grades"]);
        static readonly Regex Date = new Regex(@"^[0-9]{4}-[0-9]{2}-[0-9]{2}\z");
        static bool IsDaily(Json o) => Text(o, "date") && Date.IsMatch(o["date"].Text) && Number(o, "score", "calls", "at", "practice", "practiceBest")
            && o["done"] is { } done && (done.IsTrue || done.IsFalse) && o["mods"] is { IsList: true } && Grades(o["grades"]);
        static Json Object(Json o) => o is { IsObject: true } ? o : Json.Object();
        static IEnumerable<Json> List(Json l) => l is { IsList: true } ? l.Items : (IEnumerable<Json>)Array.Empty<Json>();
        static Json Newest(IEnumerable<Json> days) => Json.List(days.OrderByDescending(d => d["date"].Text, StringComparer.Ordinal).Take(DailyKept));
        static Json DailyOf(Json d)
        {
            var seen = new HashSet<string>();
            return Newest(List(d).Where(r => IsDaily(r) && seen.Add(r["date"].Text)).Select(r => With(r,
                ("mods", Json.List(Mod.Clean(r["mods"]).Select(m => (Json)m))), ("score", Amount(r["score"])), ("calls", Whole(r["calls"])),
                ("practice", Whole(r["practice"])), ("practiceBest", Amount(r["practiceBest"])))).ToList());
        }
        static Json Only(Json o, Func<Json, bool> good) => Json.Object(Object(o).Names.Where(n => good(o[n])).Select(n => (n, o[n])).ToArray());
        static Json RunsOf(Json h) => Json.List(List(h).Where(IsRun).Take(History));

        /// Starting XP for a save from before ranks: what its recent runs would have earned, and the older calls at their average.
        double StartingXp()
        {
            var sum = Runs.Sum(r => Rank.BaseXp(r["score"].Number, r["grade"].Text));
            var older = Math.Max(0, Count("calls") - Runs.Count);
            return sum + (Runs.Count > 0 ? Js.Round(sum / Runs.Count * older) : 0);
        }
        SaveData Career_(params (string, Json)[] more) => With(("career", With(Career, more)));

        /// Anything unreadable starts fresh rather than stopping the game. `Load` puts such a thing aside first.
        public static SaveData Parse(Json raw)
        {
            if (!(raw is { IsObject: true })) return Empty();
            var version = raw["version"] is { IsNumber: true } v ? v.Number : 0;
            if (version == 1)
            {
                // It kept only how many runs, the best of each call and the last few.
                var s = Empty().Career_(("calls", Whole(raw["runs"])), ("best", Only(raw["best"], IsRun))).With(("history", RunsOf(raw["history"])));
                var times = s.Runs.Concat(s.Career["best"].Names.Select(s.Best)).Select(r => r["at"].Number).Where(t => t > 0).ToList();
                return s.With(("profile", With(s.Profile, ("created", times.Count > 0 ? times.Min() : 0)))).Career_(("xp", s.StartingXp()));
            }
            if (version != 2 && version != 3) return Empty();
            var (p, c, camp, per, cos) = (Object(raw["profile"]), Object(raw["career"]), Object(raw["campaign"]), Object(raw["personnel"]), Object(raw["cosmetics"]));
            bool Finite(Json x) => x.IsNumber && !double.IsInfinity(x.Number);
            var career = Json.Object();
            foreach (var n in new[] { "calls", "shifts", "arrests", "shotsFired", "hits", "unjustifiedShots", "suspectsKilled", "officersDown", "xp" }) career[n] = Whole(c[n]);
            (career["best"], career["days"], career["lastDay"]) = (Only(c["best"], IsRun), Whole(c["days"]), Js.Head(c["lastDay"]?.Text ?? "", 10));
            var save = new SaveData(Json.Object(
                ("version", 3),
                ("profile", Json.Object(("name", Js.Head(p["name"]?.Text ?? "", 40)), ("created", Amount(p["created"])), ("playTime", Amount(p["playTime"])))),
                ("career", career),
                ("history", RunsOf(raw["history"])),
                ("shifts", Json.List(List(raw["shifts"]).Where(IsShift).Take(History))),
                ("daily", DailyOf(raw["daily"])),
                ("campaign", Json.Object(("progress", Object(camp["progress"])), ("unlocked", Json.List(List(camp["unlocked"]).Where(u => u.IsText))),
                    ("flags", Only(camp["flags"], x => x.IsTrue || x.IsFalse || x.IsText || Finite(x))))),
                ("personnel", Json.Object(("commendations", Whole(per["commendations"])), ("complaints", Whole(per["complaints"])),
                    ("log", Json.List(List(per["log"]).Where(IsRecord).Take(PersonnelLog))))),
                ("cosmetics", Json.Object(("uniform", Js.Head(cos["uniform"]?.Text ?? "navy", 24)), ("livery", Js.Head(cos["livery"]?.Text ?? "classic", 24)))),
                ("tutorials", Only(raw["tutorials"], x => x.IsTrue || x.IsFalse || Finite(x) && x.Number >= 0))));
            // A v2 save has no XP yet: start from the history it has.
            return version == 2 ? save.Career_(("xp", save.StartingXp())) : save;
        }

        // ---- Playing ----
        /// What a call earned: its XP, the lines it came from, and the rank before and after.
        public sealed class Gain
        {
            public double Xp, Total;
            public List<(string label, double xp)> Parts;
            public int From, To;
        }
        public static Gain XpGain(double before, Json review)
        {
            var parts = Rank.ReviewXp(review);
            var xp = parts.Sum(p => p.xp);
            return new Gain { Xp = xp, Parts = parts, From = Rank.Index(before), To = Rank.Index(before + xp), Total = before + xp };
        }

        /// The local date of a moment, YYYY-MM-DD. A check puts its own time zone here.
        public static TimeZoneInfo Zone = TimeZoneInfo.Local;
        public static string LocalDay(double at) =>
            TimeZoneInfo.ConvertTimeFromUtc(new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc).AddMilliseconds(at), Zone).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);
        static (string, Json)[] DayOf(Json career, double at)
        {
            var day = LocalDay(at);
            return new (string, Json)[] { ("days", career["days"].Number + (day == career["lastDay"].Text ? 0 : 1)), ("lastDay", day) };
        }

        /// Adds a finished call. `review` is what `computeReview` gives, as JSON, or null: then only the call itself counts.
        public (SaveData save, bool newBest, Gain gain) RecordRun(Json run, Json review = null, bool countTime = true)
        {
            var id = run["incidentId"].Text;
            var newBest = !(Best(id) is { } prev) || run["score"].Number > prev["score"].Number;
            var (c, r, at) = (Career, review ?? Json.Object(), run["at"].Number);
            var gain = review != null ? XpGain(Xp, review) : null;
            var entries = review != null ? Rank.Personnel(review) : new List<(bool good, string text)>();
            double Extras(string o) => List(r["extras"]).Count(x => x["outcome"]?.Text == o);
            double N(string n) => r[n] is { IsNumber: true } v ? v.Number : 0;
            double If(string n) => r[n] is { } v && v.IsTrue ? 1 : 0;
            var career = With(c, new (string, Json)[]
            {
                ("calls", Count("calls") + 1),
                ("arrests", Count("arrests") + If("cuffed") + Extras("custody")),
                ("shotsFired", Count("shotsFired") + N("shots")),
                ("hits", Count("hits") + N("hits")),
                ("unjustifiedShots", Count("unjustifiedShots") + N("unjustified")),
                ("suspectsKilled", Count("suspectsKilled") + If("dead") + Extras("dead")),
                ("officersDown", Count("officersDown") + If("officerDown")),
                ("xp", Xp + (gain?.Xp ?? 0)),
                ("best", newBest ? With(c["best"], (id, run)) : c["best"]),
            }.Concat(DayOf(c, at)).ToArray());
            var log = entries.Select(e => Json.Object(("kind", e.good ? "commendation" : "complaint"), ("text", e.text), ("at", at), ("incidentId", id))).Reverse();
            return (With(
                ("profile", With(Profile, ("created", Created != 0 ? Created : at), ("playTime", PlayTime + (countTime ? N("duration") : 0)))),
                ("career", career),
                ("history", Json.List(new[] { run }.Concat(Runs).Take(History))),
                ("personnel", Json.Object(
                    ("commendations", Personnel["commendations"].Number + entries.Count(e => e.good)),
                    ("complaints", Personnel["complaints"].Number + entries.Count(e => !e.good)),
                    ("log", Json.List(log.Concat(Personnel["log"].Items).Take(PersonnelLog)))))), newBest, gain);
        }

        /// A shift is JSON too: t, opts (mods, freeRoam), and calls with incidentId, offeredAt, acceptedAt, endedAt, result
        /// (score, grade, outcome) and, when its footage is kept, `review`.
        static bool Ran(Json call) => call["result"] is { IsObject: true };
        static List<string> ModsOf(Json shift) => List(shift["opts"]?["mods"]).Select(m => m.Text).ToList();
        /// The Daily Shift being played: its date, and whether this try is the day's official one.
        public sealed class DailyRun { public string Date; public bool Official; }

        /// The XP lines a finished shift pays beyond its calls' own.
        public static List<(string label, double xp)> ShiftBonuses(Json shift, DailyRun daily = null)
        {
            var sums = new List<(string label, double xp)>();
            var ran = shift["calls"].Items.Where(Ran).ToList();
            foreach (var c in ran)
            {
                var worth = c["review"] is { IsObject: true } r ? Rank.ReviewXp(r).Sum(p => p.xp) : Rank.BaseXp(c["result"]["score"].Number, c["result"]["grade"].Text);
                var took = c["endedAt"] is { IsNumber: true } end ? end.Number - (c["acceptedAt"] is { IsNumber: true } a ? a : c["offeredAt"]).Number : (double?)null;
                foreach (var (label, xp) in Mod.CallXp(ModsOf(shift), worth, took, c["result"]["grade"].Text))
                {
                    var i = sums.FindIndex(s => s.label == label);
                    if (i < 0) sums.Add((label, xp));
                    else sums[i] = (label, sums[i].xp + xp);
                }
            }
            if (daily != null && daily.Official && ran.Count > 0) sums.Add(("Daily Shift filed", Mod.DailyBonusXp));
            return sums;
        }

        /// Today's Daily Shift marked as started: the first start of a date is the official one.
        public (SaveData save, bool official) BeginDaily(string date, IEnumerable<string> mods, double at)
        {
            if (Daily.Any(d => d["date"].Text == date)) return (this, false);
            var rec = Json.Object(("date", date), ("mods", Json.List(mods.Select(m => (Json)m))), ("score", 0), ("grades", Json.List()), ("calls", 0), ("done", false),
                ("at", at), ("practice", 0), ("practiceBest", 0));
            return (With(("daily", Newest(new[] { rec }.Concat(Daily)))), true);
        }

        /// Each of a new player's first three shifts ends on a new rank, however badly it went: the XP still missing for it.
        public static double RookieBonus(double shiftsBefore, double xpNow, bool daily) =>
            daily || shiftsBefore >= 3 ? 0 : Math.Max(0, (shiftsBefore + 1 < Rank.All.Length ? Rank.All[(int)shiftsBefore + 1].Xp : 0) - xpNow);

        /// Adds a finished shift: each call it ran, the shift itself, and its length.
        public SaveData RecordShift(Json shift, double at, DailyRun daily = null)
        {
            var bonus = ShiftBonuses(shift, daily).Sum(b => b.xp);
            var done = shift["calls"].Items.Where(Ran).ToList();
            var save = this;
            // The shift's own length covers the time on its calls.
            foreach (var c in done)
                save = save.RecordRun(With(With(Json.Object(("incidentId", c["incidentId"])), c["result"].Names.Select(n => (n, c["result"][n])).ToArray()), ("at", at)),
                    c["review"] is { IsObject: true } r ? r : null, false).save;
            var roam = shift["opts"]?["freeRoam"] is { IsTrue: true };
            var rookie = roam ? 0 : RookieBonus(Count("shifts"), save.Xp + bonus, daily != null);
            var t = shift["t"].Number;
            var rec = Json.Object(("at", at), ("duration", t), ("calls", done.Count), ("grades", Json.List(done.Select(c => c["result"]["grade"]))),
                ("score", done.Count > 0 ? Js.Round(done.Sum(c => c["result"]["score"].Number) / done.Count) : 0));
            if (rookie != 0) rec["rookie"] = rookie;
            if (roam) rec["roam"] = true;
            return save.With(
                ("profile", With(save.Profile, ("created", save.Created != 0 ? save.Created : at), ("playTime", save.PlayTime + t))),
                ("career", With(save.Career, new (string, Json)[] { ("shifts", save.Count("shifts") + (roam ? 0 : 1)), ("xp", save.Xp + bonus + rookie) }.Concat(DayOf(save.Career, at)).ToArray())),
                ("shifts", Json.List(new[] { rec }.Concat(save.Shifts).Take(History))),
                ("daily", daily != null ? save.WithDaily(daily, rec, ModsOf(shift)) : save.Raw["daily"]));
        }
        /// The official try sets the day's result; any other counts as practice.
        Json WithDaily(DailyRun run, Json rec, List<string> mods)
        {
            var cur = Daily.FirstOrDefault(d => d["date"].Text == run.Date);
            var next = run.Official || cur == null
                ? Json.Object(("date", run.Date), ("mods", cur?["mods"] ?? Json.List(mods.Select(m => (Json)m))), ("score", rec["score"]), ("grades", rec["grades"]),
                    ("calls", rec["calls"]), ("done", true), ("at", rec["at"]), ("practice", cur?["practice"] ?? 0), ("practiceBest", cur?["practiceBest"] ?? 0))
                : With(cur, ("practice", cur["practice"].Number + 1), ("practiceBest", Math.Max(cur["practiceBest"].Number, rec["score"].Number)));
            return Newest(new[] { next }.Concat(Daily.Where(d => d["date"].Text != run.Date)));
        }

        // ---- Asking it ----
        /// Never finished a shift: the next one is their first.
        public bool IsFirstShift => Count("shifts") == 0 && Shifts.All(x => x["roam"] is { } r && r.IsTrue);
        /// The ride-along was played or skipped.
        public bool RideAlongDone => Tutorials["rideAlong"] is { IsTrue: true };
        /// How often the player did what this key hint is about.
        public double HintUses(string id) => Tutorials["hint." + id] is { IsNumber: true } n ? n.Number : 0;
        public SaveData WithTutorial(string id, Json v) => With(("tutorials", With(Tutorials, (id, v))));
        /// The menu's career line.
        public string CareerText(string incident)
        {
            var parts = new List<string> { "Calls run: " + Js.Str(Count("calls")) };
            if (Count("shifts") != 0) parts.Add("Shifts: " + Js.Str(Count("shifts")));
            if (Count("arrests") != 0) parts.Add("Arrests: " + Js.Str(Count("arrests")));
            if (Best(incident) is { } b) parts.Add($"Best on this call: {b["grade"].Text} ({Js.Str(b["score"].Number)})");
            return string.Join(" · ", parts);
        }

        SaveData WithProgress(string id, Json v) => With(("campaign", With(Campaign, ("progress", With(Campaign["progress"], (id, v))))));
        /// What the case board knows of a case: grade, score, endings, plays; null when nothing.
        public Json CaseStamp(string id) => Campaign["progress"][id] is { IsObject: true } o && Grade(o["grade"])
            ? Json.Object(("grade", o["grade"]), ("score", Amount(o["score"])), ("endings", Json.List(List(o["endings"]).Where(e => e.IsText))), ("plays", Whole(o["plays"])))
            : null;
        public SaveData WithCaseStamp(string id, Json stamp) => WithProgress(id, stamp);
        /// Developer switch: every case open whatever the rank.
        public const string DevCasesFlag = "devAllCases";
        public bool CasesUnlockedByDev => Campaign["flags"][DevCasesFlag] is { IsTrue: true };
        public SaveData WithDevCases(bool on) => With(("campaign", With(Campaign, ("flags", With(Campaign["flags"], (DevCasesFlag, on))))));

        /// The best official Daily Shift there is, leaving out one date if given.
        public Json DailyBest(string except = null)
        {
            Json best = null;
            foreach (var d in Daily) if (d["done"].IsTrue && d["date"].Text != except && (best == null || d["score"].Number > best["score"].Number)) best = d;
            return best;
        }
        /// The old best to beat, and whether this date's result beat it.
        public (Json prev, bool newBest) DailyVsBest(string date)
        {
            var rec = Daily.FirstOrDefault(d => d["date"].Text == date);
            var prev = DailyBest(date);
            return (prev, rec != null && rec["done"].IsTrue && rec["score"].Number > 0 && (prev == null || rec["score"].Number > prev["score"].Number));
        }
        const string SecretsKey = "townSecrets";
        /// The town secrets this player found.
        public List<string> FoundSecrets => List(Campaign["progress"][SecretsKey]).Where(e => e.IsText).Select(e => e.Text).ToList();
        public SaveData WithSecret(string id)
        {
            var have = FoundSecrets;
            return have.Contains(id) ? this : WithProgress(SecretsKey, Json.List(have.Append(id).Select(s => (Json)s)));
        }

        // ---- The disk ----
        public const string Key = "ci-save-v3", V2Key = "ci-save-v2", V1Key = "ci-save-v1";
        /// Beyond the old game: what could not be read, and what an import or a reset replaced, stays under these names.
        public const string UnreadableKey = "ci-save-unreadable", BeforeKey = "ci-save-before";
        /// The save as a file's text, and back; null when that is no save, so that an import never wipes progress.
        public string Export() => Raw.Write(2);
        public static SaveData Import(string text)
        {
            var raw = Json.Parse(text);
            return raw is { IsObject: true } && raw["version"] is { IsNumber: true } v && (v.Number == 1 || v.Number == 2 || v.Number == 3) ? Parse(raw) : null;
        }
        public static SaveData Load()
        {
            var text = Kept.Get(Key) ?? Kept.Get(V2Key) ?? Kept.Get(V1Key);
            if (text == null) return Empty();
            if (Import(text) is { } s) return s;
            // The old game starts afresh here, and its next write goes over whatever this was. It can still be looked at now.
            if (text != "null") Kept.Set(UnreadableKey, text);
            return Empty();
        }
        public void Write() => Kept.Set(Key, Raw.ToString());
        /// Instead of the one there is, which stays under `BeforeKey`.
        public void Replace()
        {
            if ((Kept.Get(Key) ?? Kept.Get(V2Key) ?? Kept.Get(V1Key)) is { } old) Kept.Set(BeforeKey, old);
            Write();
        }
        /// Wipes all progress, saves in the old forms included.
        public static SaveData Reset()
        {
            var s = Empty();
            s.Replace();
            Kept.Remove(V1Key);
            Kept.Remove(V2Key);
            return s;
        }
    }
}
