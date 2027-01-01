using System.Linq;

namespace PaidLeave.Front
{
    /// The Credits & legal screen (ui/credits.ts).
    public static class CreditsUi
    {
        public static void Fill(El root)
        {
            if (root == null) return;
            var list = Doc.El("ul", "creditList");
            foreach (var c in Credit.All)
            {
                var a = Doc.El("a", "", c.What);
                (a.Href, a.Target, a.Rel) = (c.Url, "_blank", "noopener");
                var li = Doc.El("li");
                li.Append(a, Doc.El("span", "", $" · {c.Who} · {c.Licence}"));
                list.Append(li);
            }
            root.ReplaceChildren(new Node[] { Doc.El("h3", "", "Made with"), list, Doc.El("p", "note", Credit.Ours), Doc.El("h3", "", "Legal") }
                .Concat(Credit.Legal.Select(t => Doc.El("p", "note", t))).ToArray());
        }
    }
}
