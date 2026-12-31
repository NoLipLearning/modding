using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Threading;
using PaidLeave;
using PaidLeave.Front;

/// Settings, keys and saves (parts/saves.mjs).
static class SavesPart
{
    static Json L<T>(IEnumerable<T> of, Func<T, Json> f) => Json.List(of.Select(f));
    static Json T(IEnumerable<string> of) => L(of, s => s);
    static Json Pairs(IEnumerable<(string label, double xp)> of) => L(of, p => Json.List(new Json[] { p.label, p.xp }));
    static Json Map(IEnumerable<KeyValuePair<string, string>> m) => Json.Object(m.Select(p => (p.Key, (Json)p.Value)).ToArray());

    public static string Run(string text)
    {
        SaveData.Zone = TimeZoneInfo.FindSystemTimeZoneById("America/New_York");
        var q = Json.Parse(text);
        var stored = Json.Object();
        for (var v = 1; v <= 3; v++)
        {
            Kept.Set("ci-save-v" + v, q["good"].Items[v - 1].Text);
            stored["ci-save-v" + v] = SaveData.Load().Raw.ToString();
        }
        Kept.Forget();
        var own = new Dictionary<string, string>();
        var codes = q["codes"].Items.Select(c => c.Text).ToArray();
        var days = q["days"].Items.Select(x => x.Text).ToArray();
        return Json.Object(
            ("career", Json.List(Career(q["steps"].Items))),
            ("texts", L(q["texts"].Items, t => SaveData.Import(t.Text)?.Export())),
            ("stored", stored),
            ("set", L(q["set"].Items, t =>
            {
                Kept.Set(Settings.Key, t.Text);
                Settings.Load().Copy().Save();
                return Kept.Get(Settings.Key);
            })),
            ("bound", L(q["binds"].Items, b =>
            {
                var (a, c) = (b.Items[0].Text, b.Items[1].Text);
                if (b.Items[2].IsTrue) own = new Dictionary<string, string>();
                if (Keys.CanBind(a, c)) own = Keys.Rebind(own, a, c);
                var map = Keys.Resolve(own);
                return Json.List(new[] { Map(own), Map(map), L(codes, k => T(Keys.Actions.Where(x => Keys.Is(map, x.action, k)).Select(x => x.action))) });
            })),
            ("labels", T(codes.Select(Keys.Label))),
            ("actions", L(Keys.Actions, a => T(new[] { a.action, a.label, a.code }))),
            ("daily", L(days, x => Json.List(new Json[] { Mod.DailySeed(x), T(Mod.Daily(x)), Mod.Names(Mod.Daily(x)), Daily.DaysAgo(x, 1),
                Daily.ShareLine(x, Mod.Daily(x), Enumerable.Repeat("A", x[9] - '0' + 1).ToList(), 84.5, x.EndsWith("1")) }))),
            ("streaks", L(q["rows"].Items, r => Json.List(new Json[] { Daily.CurrentStreak(r.Items.Select(x => x.Text), days[39]), Daily.BestStreak(r.Items.Select(x => x.Text)),
                Daily.GradeText(r.Items.Select(_ => "B").ToList()) }))),
            ("mods", L(Mod.All, m => Json.Object(("id", m.Id), ("name", m.Name), ("blurb", m.Blurb), ("group", m.Group), ("since", m.Since == null ? null : (Json)m.Since)))),
            ("ranks", L(Rank.All, r => Json.Object(("title", r.Title), ("xp", r.Xp), ("blurb", r.Blurb)))),
            ("progress", L(new[] { 0, 79.5, 80, 1399, 6499, 6500, 1e6 }.Select(Rank.Progress), p =>
                Json.Object(("rank", p.Rank), ("title", p.Title), ("into", p.Into), ("span", p.Span), ("frac", p.Frac), ("toNext", p.ToNext)))),
            ("uniforms", L(Locker.Uniforms, u => Json.Object(("id", u.Id), ("name", u.Name), ("blurb", u.Blurb), ("rank", u.Rank), ("top", u.Top), ("bottom", u.Bottom),
                ("sleeve", u.Sleeve), ("shirt", u.Shirt), ("trim", u.Trim)))),
            ("liveries", L(Locker.Liveries, l => Json.Object(("id", l.Id), ("name", l.Name), ("blurb", l.Blurb), ("rank", l.Rank), ("paint", l.Paint), ("door", l.Door),
                ("ground", l.Ground), ("ink", l.Ink), ("accent", l.Accent), ("badge", l.Badge), ("name1", l.Name1), ("name2", l.Name2), ("tag", l.Tag),
                ("motto", T(new[] { l.Motto1, l.Motto2 })), ("footer", l.Footer)))),
            ("gear", L(Locker.Gears, g => Json.Object(("id", g.Id), ("name", g.Name), ("blurb", g.Blurb), ("rank", g.Rank), ("ready", g.Ready)))),
            ("labelled", T(new[] { 0, 3, 11, 12 }.Select(Locker.RankLabel))),
            ("wear", L(new[] { 0, 2, 9 }.Select(r => Locker.Wearable(("gold", Locker.Liveries[2].Id), r)), w => Json.Object(("uniform", w.uniform), ("livery", w.livery)))),
            ("credits", Json.List(new[] { L(Credit.All, c => Json.Object(("what", c.What), ("who", c.Who), ("licence", c.Licence), ("url", c.Url))), Credit.Ours, T(Credit.Legal) })),
            ("demo", Json.List(new[] { Json.Object(("title", Demo.EndText(61, 12).title), ("lines", T(Demo.EndText(61, 12).lines))), T(Demo.Calls), Demo.Cases, Demo.Shifts })),
            ("quality", Json.Object(QualityPreset.Names.Select(n => (n, QualityPreset.Of(n).ToJson())).ToArray())),
            ("scales", L(new[] { 0.6, 1, 1.8, 2.25 }.SelectMany(r => new[] { 1, 1.5, 2 }.Select(o => QualityPreset.DrawScales(r, o))), s => Json.Object(("post", s.post), ("scene", s.scene)))),
            ("kept", OnDisk())).ToString();
    }

    static IEnumerable<Json> Career(IEnumerable<Json> steps)
    {
        var save = SaveData.Empty();
        foreach (var s in steps)
        {
            var at = s["at"].Number;
            var date = Daily.UtcDate(at);
            switch (s["kind"].Text)
            {
                case "run":
                    var (now, best, gain) = save.RecordRun(s["run"], s["review"], s["time"].IsTrue);
                    save = now;
                    yield return Json.List(new[] { best, gain == null ? Json.Null
                        : Json.Object(("xp", gain.Xp), ("parts", Pairs(gain.Parts)), ("from", gain.From), ("to", gain.To), ("total", gain.Total)) });
                    break;
                case "shift":
                case "daily":
                    var run = s["daily"] is { } d ? new SaveData.DailyRun { Date = d["date"].Text, Official = d["official"].IsTrue } : null;
                    yield return Pairs(SaveData.ShiftBonuses(s["shift"], run));
                    save = save.RecordShift(s["shift"], at, run);
                    break;
                case "begin":
                    bool official;
                    (save, official) = save.BeginDaily(date, Mod.Daily(date), at);
                    yield return official;
                    break;
                case "stamp": save = save.WithCaseStamp(s["id"].Text, s["stamp"]); break;
                case "secret": save = save.WithSecret(s["id"].Text); break;
                case "tutorial": save = save.WithTutorial(s["id"].Text, s["value"]); break;
                case "dev": save = save.WithDevCases(s["value"].IsTrue); break;
                case "reset": save = SaveData.Empty(); break;
            }
            yield return save.Raw.ToString();
            yield return save.CareerText("traffic-stop");
            yield return save.IsFirstShift;
            yield return save.RideAlongDone;
            yield return save.HintUses("talk");
            yield return save.CaseStamp("case-1") ?? Json.Null;
            yield return save.CasesUnlockedByDev;
            var (prev, newBest) = save.DailyVsBest(date);
            yield return Json.Object(("prev", prev ?? Json.Null), ("newBest", newBest));
            yield return T(save.FoundSecrets);
        }
    }

    /// The player's save is never lost: broken ones, an import and a reset, on a real disk, read again by another start.
    static Json OnDisk()
    {
        var folder = Path.Combine(Path.GetTempPath(), "front-saves-" + Guid.NewGuid());
        var all = new List<Json>();
        var mine = SaveData.Empty().WithName("Eric");
        void Start(Action<Store> f)
        {
            using var store = new Store(folder);
            Kept.Use(store);
            f(store);
        }
        Start(_ => mine.Write());
        Start(_ => all.Add(SaveData.Load().Name == "Eric"));
        Start(s =>
        {
            SaveData.Empty().WithName("From the browser").Replace();
            all.Add(SaveData.Load().Name == "From the browser" && SaveData.Import(s.Get(SaveData.BeforeKey)).Name == "Eric");
            s.Set(SaveData.Key, "{\"version\":3,\"prof");
        });
        Start(s => all.Add(SaveData.Load().Name == "" && s.Get(SaveData.UnreadableKey) == "{\"version\":3,\"prof"));
        Start(s =>
        {
            mine.Write();
            s.Set(SaveData.V1Key, "{\"version\":1}");
            SaveData.Reset();
            all.Add(SaveData.Load().Name == "" && s.Get(SaveData.V1Key) == null);
            all.Add(SaveData.Import(s.Get(SaveData.BeforeKey)).Name == "Eric");
        });
        Directory.Delete(folder, true);
        return Json.List(all);
    }
}
