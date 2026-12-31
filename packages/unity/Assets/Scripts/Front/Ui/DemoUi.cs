using System.Linq;

namespace PaidLeave.Front
{
    /// The demo's closing card, above the shift report's buttons (packages/client/src/demo.ts).
    public static class DemoUi
    {
        /// How many calls and story cases the full game has.
        public static void ShowEnd(int calls, int cases)
        {
            var inner = Doc.Query("#review .card-inner");
            if (inner == null || inner.QuerySelector("#demoEnd") != null) return;
            var (title, lines) = Demo.EndText(calls, cases);
            var box = Doc.Create("div");
            box.Id = "demoEnd";
            box.ClassName = "demoEnd";
            box.Append(Doc.El("h3", null, title));
            foreach (var line in lines) box.Append(Doc.El("p", null, line));
            inner.InsertBefore(box, inner.Children.FirstOrDefault(e => e.Matches(".actions")));
        }
    }
}
