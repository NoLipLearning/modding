using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// The review and the shift report (parts/review.mjs).
static class ReviewPart
{
    static void Say(string s) => PressPlay.Log.Add(s);
    static SaveData.Gain Gain(Json g) => g == null ? null : new SaveData.Gain
    {
        Xp = g["xp"].Number, Total = g["total"].Number, From = (int)g["from"].Number, To = (int)g["to"].Number,
        Parts = g["parts"]?.Items.Select(p => (p.Items[0].Text, p.Items[1].Number)).ToList(),
    };
    static Json Some(Json j) => j == null || j.Is == Json.Kind.Null ? null : j;

    static void Review(Json r, Json how)
    {
        var h = new ReviewUi.Handlers
        {
            Watch = () => Say("watch"), Again = () => Say("again"), Menu = () => Say("menu"), Share = () => Say("share"), CopyHeadline = () => Say("copyHeadline"),
        };
        if (how["same"].IsTrue) h.SameSeed = () => Say("sameSeed");
        if (how["moments"] is { } ms) h.Moments = () => ms.Items;
        if (how["clip"].IsTrue) h.ClipMoment = m => Say("clipMoment " + Js.Str(m["start"].Number));
        var (best, note) = (how["best"], how["note"]);
        ReviewUi.Show(r, h,
            best == null ? null : new ReviewUi.BestNote { PrevGrade = Some(best["prev"])?["grade"].Text, PrevScore = Some(best["prev"])?["score"].Number ?? 0, NewBest = best["newBest"].IsTrue },
            Gain(how["gain"]),
            note == null ? null : new ReviewUi.CaseNote
            {
                Title = note["title"].Text, Eyebrow = note["eyebrow"]?.Text, EndingName = note["ending"]["name"].Text, EndingText = note["ending"]["text"].Text,
                IsNew = note["isNew"].IsTrue, Found = note["found"].Text,
            });
    }
    static void Report(Json s, Json how)
    {
        var h = new ShiftReportUi.Handlers { Watch = n => Say("watch " + Js.Str(n)), Again = () => Say("again"), Menu = () => Say("menu") };
        if (how["same"].IsTrue) h.SameSeed = () => Say("sameSeed");
        if (how["reel"].IsTrue) h.Reel = () => Say("reel");
        if (how["showBest"].IsTrue) h.Best = () => Say("best");
        var d = how["daily"];
        ShiftReportUi.Show(s, h, Gain(how["gain"]),
            d == null ? null : new ShiftReportUi.DailyNote
            {
                Rec = d["rec"], Practice = d["practice"].IsTrue,
                Best = d["best"] is { } b ? (Some(b["prev"]), b["newBest"].IsTrue) : ((Json, bool)?)null,
            },
            how["tomorrow"]?.Items.Select(l => l.Text).ToList(),
            how["endings"]?.Items.ToDictionary(e => (int)e.Items[0].Number,
                e => new ShiftReportUi.EndingNote { Name = e.Items[1]["name"].Text, IsNew = e.Items[1]["isNew"].IsTrue, Found = e.Items[1]["found"].Text }));
    }
    public static string Run(string text)
    {
        (NewsUi.CardSlam, NewsUi.CardStamp) = (() => Say("slam"), () => Say("stamp"));
        return PressPlay.Run(text, _ => { }, new Dictionary<string, Action<IReadOnlyList<Json>>>
        {
            ["review"] = a => Review(a[0], a[1]),
            ["report"] = a => Report(a[0], a[1]),
            ["ask"] = a => QuestionsUi.Add(a[0].Text == "shift", a[1].Number, e => Say(e.ToString()), a[2].Text),
            ["demo"] = a => DemoUi.ShowEnd((int)a[0].Number, (int)a[1].Number),
            ["replay"] = a => { if (a[1].Text is { } l) ReviewUi.ShowAutoReplay(a[0].Text, l); else ReviewUi.ShowAutoReplay(a[0].Text); },
            ["film"] = _ => Say(Doc.Query("#autoReplay video") is Film v ? $"{Js.Str(v.Muted)} {Js.Str(v.Loop)} {Js.Str(v.PlaysInline)}" : "none"),
            ["gone"] = _ => ReviewUi.Hide(),
            ["back"] = _ => ReviewUi.Reveal(),
            ["format"] = a => ClipFormatUi.Now = a[0].Text,
            ["tomorrow"] = a => { foreach (var l in TomorrowUi.Lines(a[0].Number, a[1].Items)) Say(l); },
        });
    }
}
