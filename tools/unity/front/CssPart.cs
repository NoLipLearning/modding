using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using PaidLeave.Front;

/// The style engine over the whole page (parts/css.mjs).
static class CssPart
{
    public static string Run(string text)
    {
        var all = Json.Parse(text);
        Doc.Open(all["page"]);
        var page = Doc.Body.All().ToList();
        foreach (var h in all["hand"].Items) page[(int)h.Items[0].Number].SetAttribute(h.Items[1].Text, h.Items[2].Text);
        var looks = new List<Json>();
        void Down(El e, Look up)
        {
            var s = Css.Of(e, up);
            looks.Add(Told(s));
            foreach (var part in new[] { "before", "after", "marker", "placeholder" }) looks.Add(Told(Css.Of(e, s, part)));
            foreach (var c in e.Children) Down(c, s);
        }
        var clock = Stopwatch.StartNew();
        foreach (var v in all["views"].Items)
        {
            (Css.View.W, Css.View.H, Css.View.Rem) = (v.Items[0].Number, v.Items[1].Number, v.Items[2].Number);
            Down(Doc.Root, null);
        }
        Console.WriteLine($"css: {looks.Count} looks in {clock.ElapsedMilliseconds} ms");
        return Json.Object(
            ("skipped", Json.List(Css.Skipped.Select(s => (Json)s))),
            ("asked", Json.List(all["asked"].Items.Select(s => Json.List(page.Select((e, i) => (e, i)).Where(p => p.e.Matches(s.Text)).Select(p => (Json)(double)p.i))))),
            ("sizes", Json.List(all["sizes"].Items.Select(s => Json.List(new[] { 0, 123.4, 1000 }.Select(x => (Json)Css.Length(s.Text, 17)(x)))))),
            ("looks", Json.List(looks))).ToString();
    }
    static Json Told(Look s)
    {
        if (s == null) return Json.Null;
        var o = Json.Object();
        foreach (var n in s.Names.OrderBy(n => n, StringComparer.Ordinal)) if (s[n] != null) o[n] = s[n];
        return o;
    }
}
