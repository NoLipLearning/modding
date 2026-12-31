using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// The end-of-shift report in #review: each call with its grade, and its incident video. A shift is what
    /// `shiftReportFacts` (bridge/front/review.ts) gives; `endings` goes by a call's number.
    public static class ShiftReportUi
    {
        public sealed class Handlers
        {
            public Action<double> Watch = _ => { };
            /// `Again`: a new shift (R); for the Daily, a practice run.
            public Action Again = () => { }, Menu = () => { };
            /// The same shift again, same seed (Shift+R); null for the Daily (its seed is the day's) and co-op.
            public Action SameSeed;
            /// `Reel` saves the shift's best moments and the awards as one video, `Best` shows them again. Null: not offered.
            public Action Reel, Best;
        }
        /// The Daily Shift just played: a `{ date, mods, grades, score }` as saves keep it. `Best`: null for a practice run.
        public sealed class DailyNote
        {
            public Json Rec;
            public bool Practice;
            public (Json prev, bool newBest)? Best;
        }
        /// The named ending one call of the shift found.
        public sealed class EndingNote
        {
            public string Name, Found;
            public bool IsNew;
        }

        static readonly Dictionary<string, string> State = new Dictionary<string, string>
        {
            ["offered"] = "Offered", ["enRoute"] = "En route", ["onScene"] = "On scene", ["done"] = "Cleared", ["handedOff"] = "Handed off",
        };
        static El List(string cls, string id)
        {
            var ul = Doc.El("ul", cls);
            ul.Id = id;
            return ul;
        }

        public static void Show(Json shift, Handlers h, SaveData.Gain gain = null, DailyNote daily = null, IReadOnlyList<string> tomorrow = null,
            IReadOnlyDictionary<int, EndingNote> endings = null)
        {
            var root = Doc.ById("review");
            root.ReplaceChildren();
            var card = Doc.El("div", "card");
            var inner = Doc.El("div", "card-inner");
            card.Append(inner);
            var (opts, calls) = (shift["opts"], shift["calls"].Items);
            var done = calls.Where(c => c["state"].Text == "done" && c["result"].Yes()).ToList();
            var avg = done.Count > 0 ? Js.Round(done.Sum(c => c["result"]["score"].Number) / done.Count) : 0;

            var outcome = Doc.El("div", "outcome");
            var left = Doc.El("div");
            var kind = opts["daily"].Yes() ? "Daily shift " + opts["daily"].Text : opts["pursuitRun"].Yes() ? "Spike Strip" : opts["freeRoam"].Yes() ? "Free roam" : "Patrol shift";
            var why = shift["endReason"].Text;
            left.Append(Doc.El("div", "eyebrow", $"{kind} · {Doc.Mmss(shift["t"].Number)} · Paid Leave PD"),
                Doc.El("h1", "", why == "End of shift." ? "Shift over" : why.EndsWith(".", StringComparison.Ordinal) ? why.Substring(0, why.Length - 1) : why));
            var grade = Doc.El("div", "grade", done.Count > 0 ? Js.Str(avg) : "—");
            grade.Append(Doc.El("small", "", done.Count > 0 ? "average score" : "no calls run"));
            outcome.Append(left, grade);
            if (opts["mods"].Each().Count > 0)
            {
                var m = Doc.El("div", "reportMods", $"{(opts["daily"].Yes() ? "Modifiers" : "Mutators")}: {Mod.Names(opts["mods"].Items.Select(x => x.Text))}");
                m.Id = "reportMods";
                left.Append(m);
            }

            var stats = Doc.El("div", "stats");
            stats.Append(ReviewUi.Stat(Js.Str(calls.Count), "Calls offered"), ReviewUi.Stat(Js.Str(done.Count), "Calls run"),
                ReviewUi.Stat(Js.Str(calls.Count(c => c["place"].Text == "on view")), "On-view stops"),
                ReviewUi.Stat(Js.Str(calls.Count(c => c["state"].Text == "handedOff")), "Handed off"));

            var list = Doc.El("div");
            list.Append(Doc.El("h2", "", "Calls"));
            var ul = List("items shift-calls", "shiftCalls");
            if (calls.Count == 0) ul.Append(Doc.El("li", "", "No calls came in."));
            foreach (var c in calls) ul.Append(Call(c, h, endings));
            list.Append(ul);
            // The Spike Strip mission: the named ending the chase earned.
            if (shift["chaseEnding"].Yes())
            {
                var box = Doc.El("div", "chaseEnding");
                box.Id = "chaseEnding";
                box.Append(Doc.El("h2", "", "Ending: " + shift["chaseEnding"]["name"].Text), Doc.El("p", "", shift["chaseEnding"]["text"].Text),
                    Doc.El("p", "nd", $"One of {shift["chaseEndings"].Say()} ways this can end. Run it again for another."));
                list.Prepend(box);
            }
            // A crew shift ends with one silly award each (plan O9).
            if (shift["awards"].Each().Count > 0)
            {
                list.Append(Doc.El("h2", "", "Awards"));
                var al = List("items shift-awards", "shiftAwards");
                foreach (var a in shift["awards"].Items)
                {
                    var li = Doc.El("li");
                    li.Append(Doc.El("span", "", $"{a["name"].Text}: {a["award"].Text}"), Doc.El("span", "pts", a["why"].Text));
                    al.Append(li);
                }
                list.Append(al);
            }
            // What the patrol footage caught between calls (a roadblock tried, a strip left behind...).
            if (shift["notes"].Each().Count > 0)
            {
                list.Append(Doc.El("h2", "", "Also on the footage"));
                var nl = List("items", "shiftNotes");
                foreach (var n in shift["notes"].Items) nl.Append(Doc.El("li", "", n.Text));
                list.Append(nl);
            }

            var actions = Doc.El("div", "actions");
            var again = ReviewUi.Button("btn big", "againBtn", opts["daily"].Yes() ? "Practice run " : "One more shift ", "R", h.Again);
            actions.Append(again);
            if (h.SameSeed != null) actions.Append(ReviewUi.Button("btn2", "sameSeedBtn", "Retry same seed ", "Shift R", h.SameSeed));
            if (h.Reel != null && calls.Any(Footage))
                actions.Append(ReviewUi.Button("btn2", "bestBtn", "Best moments", null, h.Best, "Watch your best moments again"),
                    ReviewUi.Button("btn2", "reelBtn", "Save the clip", null, h.Reel, "Save your best moments as one video, with the awards at the end"));
            actions.Append(ReviewUi.Button("btn2", "menuBtn", "Menu", null, h.Menu));
            inner.Append(outcome, stats);
            // A promotion is the news of the shift: it comes before the list, where nobody has to scroll for it.
            if (gain != null && gain.To > gain.From) inner.Append(XpUi.Block(gain));
            inner.Append(list);
            if (daily != null) inner.Append(ShareBlock(daily));
            if (gain != null && gain.Xp > 0 && gain.To <= gain.From) inner.Append(XpUi.Block(gain));
            if (tomorrow != null && tomorrow.Count > 0) inner.Append(TomorrowUi.Block(tomorrow));
            inner.Append(actions);
            root.Append(card);
            root.Hidden = false;
            again.Focus();
        }
        static bool Footage(Json c) => c["headline"].Yes();

        static El Call(Json c, Handlers h, IReadOnlyDictionary<int, EndingNote> endings)
        {
            var li = Doc.El("li");
            var (state, n, r) = (c["state"].Text, c["n"].Number, c["result"]);
            li.Data["state"] = state;
            var right = Doc.El("span", "pts");
            if (r.Yes())
            {
                var end = r["ia"].Yes() ? r["ia"]["consequence"].Text : null;
                // No red marks for chaos. Only "Fired" (a partner, a medic, a killing without cause) is red.
                right.ClassName = "pts " + (end == "Fired" ? "neg" : "pos");
                right.TextContent = $"{r["outcome"].Text}{(end != null ? " · " + end : "")} · {r["grade"].Text} {r["score"].Say()} ";
                if (Footage(c))
                {
                    var b = Doc.El("button", "btn2 small", "Video");
                    b.Data["call"] = Js.Str(n);
                    b.On("click", () => h.Watch(n));
                    right.Append(b);
                }
            }
            else right.TextContent = State[state];
            li.Append(Doc.El("span", "", $"{Js.Str(n)}. {c["kind"].Text} · {c["place"].Text}"), right);
            if (endings != null && endings.TryGetValue((int)n, out var note))
            {
                var e = Doc.El("div", "shiftEnding" + (note.IsNew ? " pos" : ""), $"Ending: {note.Name} · {(note.IsNew ? "New! " : "")}{note.Found}");
                e.Data["call"] = Js.Str(n);
                li.Append(e);
            }
            if (Footage(c)) li.Append(NewsUi.Line(c["headline"]));
            return li;
        }

        /// The share line and Copy button (ui/daily.ts `shareBlock`).
        static El ShareBlock(DailyNote d)
        {
            var box = Doc.El("div", "shareBlock");
            box.Id = "shareBlock";
            var score = d.Rec["score"].Number;
            var line = Daily.ShareLine(d.Rec["date"].Text, d.Rec["mods"].Items.Select(m => m.Text), d.Rec["grades"].Items.Select(g => g.Text).ToList(), score, d.Practice);
            var text = Doc.El("code", "", line);
            text.Id = "shareLine";
            var copy = Doc.El("button", "btn2 small", "Copy");
            copy.Id = "shareCopyBtn";
            copy.Type = "button";
            copy.On("click", () => ClipUi.CopyText(line, ok =>
            {
                copy.TextContent = ok ? "Copied" : "Copy failed";
                Clock.SetTimeout(() => copy.TextContent = "Copy", 1800);
            }));
            box.Append(Doc.El("div", "sb-k", d.Practice ? "Practice run: not your official result" : "Share your result"), text, copy);
            if (d.Practice || !(d.Best is { } best)) return box;
            var had = best.prev.Yes();
            var note = best.newBest
                ? had ? $"New best Daily! {Js.Str(score)} pts beats your {best.prev["score"].Say()} from {best.prev["date"].Text}." : $"New best Daily! {Js.Str(score)} pts. Now beat it tomorrow."
                : had ? $"Your best Daily is still {best.prev["score"].Say()} pts ({best.prev["date"].Text}). Tomorrow, maybe." : "";
            if (note == "") return box;
            var b = Doc.El("div", "sb-best" + (best.newBest ? " pos" : ""), note);
            b.Id = "dailyBestNote";
            box.Append(b);
            return box;
        }
    }
}
