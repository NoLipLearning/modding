using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// Cards that stand over the bodycam for a few seconds and never block play.
    public static class ToastUi
    {
        /// A new one in the place of the last by this name. It fades after `outAt` and is gone at `goneAt` (thousandths of a second).
        static El Card(string id, string cls, double outAt, double goneAt, params Node[] all)
        {
            Doc.ById(id)?.Remove();
            var t = Doc.Create("div");
            t.Id = id;
            t.ClassName = cls;
            t.SetAttribute("role", "status");
            t.Append(all);
            Doc.Body.Append(t);
            Clock.SetTimeout(() => t.ClassList.Add("out"), outAt);
            Clock.SetTimeout(t.Remove, goneAt);
            return t;
        }

        /// ui/code4Toast.ts: the moment a call ends during a shift, the department covers for you on the spot. `c`: `{ outcome, consequence, memo, cover? }`.
        public static void Code4(Json c)
        {
            var what = c["consequence"].Text;
            var all = new List<Node> { Doc.El("div", "eyebrow", "Code 4 · " + c["outcome"].Text) };
            if (c["cover"].Yes()) all.Add(Doc.El("p", "cover", c["cover"].Text));
            all.Add(Doc.El("div", "stamp", what));
            all.Add(Doc.El("p", "memo", c["memo"].Text));
            Card("code4Toast", "code4Toast ia-" + ReviewUi.AsClass(what), 8200, 9000, all.ToArray());
        }
        /// The call is over and a card is coming up: its toasts must not cover the report, the menu or the next call.
        public static void ClearCall()
        {
            foreach (var id in new[] { "code4Toast", "searchToast", "secretToast" }) Doc.ById(id)?.Remove();
        }

        static string Icon(string kind) => kind switch { "gun" => "🔫", "knife" => "🔪", "drugs" => "💊", "cash" => "💵", "junk" => "🗑️", _ => "undefined" };
        /// ui/searchToast.ts: what a pat-down turned up, `{ kind, text }` each.
        public static void Search(IReadOnlyList<Json> finds)
        {
            var all = new List<Node> { Doc.El("div", "eyebrow", "Pat-down result") };
            if (finds.All(f => f["kind"].Text == "junk")) all.Add(Doc.El("b", null, "Nothing illegal"));
            if (finds.Count > 0)
            {
                var ul = Doc.Create("ul");
                foreach (var f in finds) ul.Append(Doc.El("li", f["kind"].Text, $"{Icon(f["kind"].Text)} {f["text"].Text}"));
                all.Add(ul);
            }
            Card("searchToast", "searchToast", 5200, 6000, all.ToArray());
        }
        /// Something picked up off the floor: everybody on the call sees it, and who found it (`by` null: you).
        public static void Found(string text, string by = null) =>
            Card("searchToast", "searchToast found", 5200, 6000, Doc.El("div", "eyebrow", string.IsNullOrEmpty(by) ? "You found something" : by + " found something"), Doc.El("b", null, text));

        static readonly string[] Hands = { "✊ Rock", "✋ Paper", "✌️ Scissors" };
        /// Rock, paper, scissors between the officers: what everybody held out, and who lost. `shown` goes by officer, -1 for
        /// somebody who was out of it already.
        public static void Duel(IReadOnlyList<int> shown, IReadOnlyList<int> still, int? loser, int me, IReadOnlyList<string> names)
        {
            string Who(int i) => i == me ? "You" : i < names.Count && names[i] != null ? names[i] : "Partner";
            var ul = Doc.Create("ul");
            for (var i = 0; i < shown.Count; i++) if (shown[i] >= 0) ul.Append(Doc.El("li", null, $"{Who(i)}: {Hands[shown[i]]}"));
            Card("searchToast", "searchToast found duel", 3600, 4400, Doc.El("div", "eyebrow", "Rock paper scissors"), ul,
                Doc.El("b", null, loser is { } l ? Who(l) + " lost" : still.Count < shown.Count(h => h >= 0) ? "Still in it: " + string.Join(", ", still.Select(Who)) : "Nobody wins. Again"));
        }
    }
}
