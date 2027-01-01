using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// The shift report's "Tomorrow" strip (plan W7): what the next rank opens and how far off it is, and tomorrow's Daily
    /// modifiers by name. A reason to come back, in two lines.
    public static class TomorrowUi
    {
        /// `cases`: the story calls, of each `{ case: { rank, title } }`.
        public static List<string> Lines(double xp, IReadOnlyList<Json> cases)
        {
            var all = new List<string>();
            var r = Rank.Index(xp) + 1;
            if (r < Rank.All.Length)
            {
                var opens = cases.Where(c => c["case"].Yes() && c["case"]["rank"] is { IsNumber: true } n && n.Number == r).Select(c => $"the case \"{c["case"]["title"].Text}\"")
                    .Concat(Locker.Uniforms.Where(u => u.Rank == r).Select(u => u.Name)).Concat(Locker.Liveries.Where(l => l.Rank == r).Select(l => l.Name)).Take(2).ToList();
                all.Add($"Next rank: {Rank.All[r].Title} in {Js.Str(Rank.All[r].Xp - xp)} XP{(opens.Count > 0 ? ", which opens " + string.Join(" and ", opens) : "")}.");
            }
            all.Add($"Tomorrow's Daily: {Mod.Names(Mod.Daily(Daily.DaysAgo(Daily.Today, -1)))}.");
            return all;
        }
        public static El Block(IReadOnlyList<string> lines)
        {
            var b = Doc.El("div", "tomorrow");
            b.Id = "tomorrow";
            b.Append(Doc.El("h2", "", "Tomorrow"));
            foreach (var l in lines) b.Append(Doc.El("p", "", l));
            return b;
        }
    }
}
