using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// The videos each Real Call was rebuilt from (ui/realSources.ts), for the hidden developer menu only. Players must never see these on
    /// the Real Calls screen: a link says who the real people are, and the calls change that on purpose. Take this list out before the
    /// game is sold.
    public static class RealSourcesUi
    {
        public static readonly IReadOnlyDictionary<string, (string title, string url)[]> Sources = new Dictionary<string, (string, string)[]>
        {
            ["real-eighty-dollar-ticket"] = new[]
            {
                ("the whole stop, no narrator (11 min, the main source)", "https://www.youtube.com/watch?v=7CvErhrFwuo"),
                ("the first copy (12 min)", "https://www.youtube.com/watch?v=KOtlgNG2U_o"),
                ("the popular short cut (2 min)", "https://www.youtube.com/watch?v=eMaJOtOu5M8"),
                ("the extra ending", "https://www.youtube.com/watch?v=LY_UaY1QlAM"),
            },
            ["real-ten-dollars-of-regular"] = new[] { ("the whole call (4 min)", "https://www.youtube.com/watch?v=slSGkJWiEA0") },
            ["real-raccoon-flood"] = new[] { ("a hundred raccoons in a yard (13 min, with a narrator)", "https://www.youtube.com/watch?v=7Jvj9DFGjB8") },
            ["real-drone-shoplifters"] = new[] { ("a hobby pilot chasing two people past a shop", "https://www.youtube.com/watch?v=8-_dHAY3yEc") },
        };
        /// Without a video on the list on purpose.
        public static readonly string[] Unlisted = { "real-third-time-today", "real-in-use" };

        /// A line for each Real Call: its name, and the video behind it.
        public static void Show(El root, IReadOnlyList<Json> calls) => root.ReplaceChildren(calls.Select(c =>
        {
            var id = c["id"].Text;
            var row = Doc.El("p", "note", $"{c["title"].Text}: ");
            if (!Sources.TryGetValue(id, out var all))
                row.Append(c["real"]?["practice"] is { IsTrue: true } ? "made up, no video" : Array.IndexOf(Unlisted, id) >= 0 ? "left out on purpose" : "no video listed");
            else
                for (var i = 0; i < all.Length; i++)
                {
                    var a = Doc.El("a", "", all[i].title);
                    (a.Href, a.Target, a.Rel) = (all[i].url, "_blank", "noopener noreferrer");
                    if (i > 0) row.Append(", ");
                    row.Append(a);
                }
            return (Node)row;
        }).ToArray());
    }
}
