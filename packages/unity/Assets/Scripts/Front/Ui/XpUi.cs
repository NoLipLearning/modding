namespace PaidLeave.Front
{
    /// The XP strip on a review: what the call paid, the bar filling, and (on a promotion) a stamp that slams down with the new title.
    public static class XpUi
    {
        public static El Block(SaveData.Gain g)
        {
            var box = Doc.El("div", "xpBlock");
            box.Id = "xpBlock";
            var (before, after) = (Rank.Progress(g.Total - g.Xp), Rank.Progress(g.Total));
            var up = g.To > g.From;
            var head = Doc.El("div", "xp-head");
            head.Append(Doc.El("b", "xp-gain", $"+{Js.Str(g.Xp)} XP"), Doc.El("span", "", up ? "" : after.Title));
            box.Append(head);
            var bar = Doc.El("div", "xpBar");
            var fill = Doc.El("i");
            // The bar starts where it was and fills to where it is (a promotion fills it, then restarts).
            fill.Style["width"] = Percent(up ? 0 : before.Frac);
            bar.Append(fill);
            Clock.RequestFrame(() => Clock.RequestFrame(() => fill.Style["width"] = Percent(after.Frac)));
            box.Append(bar);
            box.Append(Doc.El("div", "xp-next", after.Span != 0 ? $"{Js.Str(after.ToNext)} XP to {Rank.All[after.Rank + 1].Title}" : "Top of the ladder. Nowhere left to be responsible."));
            if (g.Parts != null && g.Parts.Count > 0)
            {
                var parts = Doc.El("ul", "xp-parts");
                foreach (var (t, p) in g.Parts)
                {
                    var li = Doc.El("li");
                    li.Append(Doc.El("span", "", t), Doc.El("span", "pos", "+" + Js.Str(p)));
                    parts.Append(li);
                }
                box.Append(parts);
            }
            if (up)
            {
                box.ClassList.Add("promoted");
                var stamp = Doc.El("div", "rankStamp");
                stamp.Id = "rankStamp";
                stamp.Append(Doc.El("small", "", "PROMOTED."), Doc.El("b", "", Rank.All[g.To].Title), Doc.El("em", "", "Nobody else applied."), Doc.El("em", "", Rank.All[g.To].Blurb));
                box.Append(stamp);
            }
            return box;
        }
        static string Percent(double frac) => Js.Str(Js.Round(frac * 100)) + "%";
    }
}
