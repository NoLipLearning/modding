using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// The page and what happens in it (parts/page.mjs).
static class PagePart
{
    public static string Run(string text)
    {
        var q = Json.Parse(text);
        Doc.Open(q["page"]);
        var heard = new List<string>();
        var all = Doc.Body.All().ToList();
        for (var k = 0; k < all.Count; k++)
        {
            var i = k;
            foreach (var t in new[] { "click", "input", "change", "focus", "blur" }) all[i].On(t, () => heard.Add($"{t} {i}"));
        }
        var n = 0;
        Watch.Attributes(all[5], new[] { "class" }, () => heard.Add("watch"));
        Clock.SetInterval(() => heard.Add($"every {++n}"), 300);
        Clock.SetTimeout(() => heard.Add("once"), 700);
        var seen = Json.List();
        var at = 0;
        foreach (var s in q["steps"].Items)
        {
            var (how, e, f) = (s.Items[0].Text, all[(int)s.Items[1].Number], all[(int)s.Items[2].Number]);
            if (how == "press") e.Press();
            if (how == "click") e.Click();
            if (how == "class") e.ClassList.Toggle("on");
            if (how == "class") all[5].ClassList.Toggle("x");
            if (how == "hide") e.Hidden = !e.Hidden;
            if (how == "move" && !e.Contains(f) && !(e is Art)) f.Append(e);
            if (how == "before" && !e.Contains(f) && f.Parent != null) f.Before(e);
            if (how == "clone" && e.ChildNodes.Count < 5) f.After(e.Clone(true));
            if (how == "text" && !e.Children.Any()) e.TextContent = $"text {at}";
            if (how == "value" && e.Tag == "input") e.Value = Js.Str(at);
            if (how == "html" && !e.Children.Any()) e.InnerHTML = $"a &amp; b<br><b style=\"color: red\">{at}</b> c";
            if (how == "focus") e.Focus();
            Clock.Settle();
            if (how == "ring") Clock.Ring(at * 100);
            seen.Add(string.Join(", ", heard));
            heard.Clear();
            at++;
        }
        return Json.Object(("seen", seen), ("end", Told.Page(Doc.Body))).ToString();
    }
}
