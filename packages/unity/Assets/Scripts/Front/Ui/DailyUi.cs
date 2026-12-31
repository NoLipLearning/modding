using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

namespace PaidLeave.Front
{
    /// The Daily Shift on the page (ui/daily.ts): the panel on the Career screen, the line on the title screen, the twists of an ordinary
    /// shift, the card a shift starts with, and the line to share.
    public static class DailyUi
    {
        static readonly string[] Weekday = { "Su", "Mo", "Tu", "We", "Th", "Fr", "Sa" }, Grades = { "S", "A", "B", "C", "D", "F" };
        static List<string> Texts(Json list) => list.Items.Select(g => g.Text).ToList();
        static string Num(Json n) => Js.Str(n.Number);
        static string Tone(string g) => g == "S" || g == "A" ? "hi" : g == "B" || g == "C" ? "mid" : "lo";
        static El Button(string cls, string text, string id)
        {
            var b = Doc.El("button", cls, text);
            (b.Id, b.Type) = (id, "button");
            return b;
        }

        /// Puts a text on the clipboard and then tells whether that worked (`copyText` of daily.ts).
        public static void CopyText(string text, Action<bool> then)
        {
            var ok = true;
            try { Doc.Host.Copy(text); }
            catch (Exception)
            {
                // The old one then tries it with a field nobody sees, which does nothing outside a browser and stays in the page.
                ok = false;
                var ta = Doc.El("textarea");
                ta.Value = text;
                (ta.Style["position"], ta.Style["opacity"]) = ("fixed", "0");
                Doc.Body.Append(ta);
            }
            Clock.Soon(() => then(ok));
        }

        /// Names and blurbs of some twists as a list.
        public static El ModList(IEnumerable<string> mods, string cls = "modList")
        {
            var ul = Doc.El("ul", cls);
            foreach (var id in mods)
            {
                var m = Mod.ById(id);
                var li = Doc.El("li");
                li.Data["mod"] = id;
                li.Append(Doc.El("b", "", m.Name), Doc.El("span", "", m.Blurb));
                ul.Append(li);
            }
            return ul;
        }

        /// The panel: today's twists, how it went, the row of days and the last seven. What comes back draws it again from a save, and
        /// for the day it is by then. `start` starts today's shift.
        public static Action<SaveData> BindPanel(El root, Action start)
        {
            var copied = 0;
            return save =>
            {
                var today = Daily.Today;
                var rec = save.Daily.FirstOrDefault(d => d["date"].Text == today);
                var done = rec != null && rec["done"].IsTrue;
                var dates = save.Daily.Select(d => d["date"].Text).ToList();
                root.ReplaceChildren();
                root.Data["date"] = today;

                var head = Doc.El("div", "dp-head");
                head.Append(Doc.El("b", "", "Daily Shift"), Doc.El("span", "", today));
                root.Append(head, Doc.El("p", "dp-sub", "Everyone on shift gets today's call sheet. Two modifiers. One official run."), ModList(Mod.Daily(today)));

                var result = Doc.El("div", "dp-result");
                result.Id = "dailyResult";
                if (rec == null) result.Append(Doc.El("span", "dp-k", "Today's run"), Doc.El("b", "", "Not clocked in yet"));
                else if (!done) result.Append(Doc.El("span", "dp-k", "Today's run"), Doc.El("b", "lo", "Clocked out early: 0 pts"));
                else result.Append(Doc.El("span", "dp-k", "Best today (official)"), Doc.El("b", "ok", $"{Num(rec["score"])} pts · {Daily.GradeText(Texts(rec["grades"]))}"));
                // The number to beat: the best official Daily before today, and a stamp when today beat it.
                var (prev, newBest) = save.DailyVsBest(today);
                if (newBest) result.Append(Doc.El("span", "dp-new", "New best!"));
                root.Append(result);
                if (!done && prev != null)
                {
                    var beat = Doc.El("div", "dp-beat");
                    beat.Id = "dailyBeat";
                    beat.Append(Doc.El("span", "dp-k", "Score to beat"), Doc.El("b", "", $"{Num(prev["score"])} pts"), Doc.El("span", "dp-when", $"your best, {prev["date"].Text}"));
                    root.Append(beat);
                }
                if (rec != null && rec["practice"].Number > 0)
                    root.Append(Doc.El("div", "dp-practice", $"Practice runs today: {Num(rec["practice"])} · best {Num(rec["practiceBest"])} (they don't count)"));

                var stats = Doc.El("div", "dp-stats");
                void Stat(string v, string k)
                {
                    var d = Doc.El("div");
                    d.Append(Doc.El("b", "", v), Doc.El("span", "", k));
                    stats.Append(d);
                }
                Stat(Js.Str(Daily.CurrentStreak(dates, today)), "day streak");
                Stat(Js.Str(Daily.BestStreak(dates)), "best streak");
                Stat(Js.Str(save.DailyBest()?["score"].Number ?? 0), "best Daily");
                Stat(Js.Str(dates.Count), "days worked");
                root.Append(stats);

                var strip = Doc.El("div", "dp-week");
                strip.SetAttribute("aria-label", "Last 7 days");
                foreach (var (date, r) in Enumerable.Reverse(Daily.LastDays(save.Daily, today, 7)))
                {
                    var pip = Doc.El("div", "dp-day");
                    pip.Data["date"] = date;
                    if (date == today) pip.ClassList.Add("today");
                    var finished = r != null && r["done"].IsTrue;
                    var grades = r == null ? null : Texts(r["grades"]);
                    if (finished) pip.ClassList.Add("done", Tone(Grades.FirstOrDefault(grades.Contains)));
                    else if (r != null) pip.ClassList.Add("dnf");
                    pip.Title = r == null ? date : $"{date}: {(finished ? $"{Num(r["score"])} pts {Daily.GradeText(grades)}" : "left early")}";
                    var day = (int)DateTime.ParseExact(date, "yyyy-MM-dd", CultureInfo.InvariantCulture).DayOfWeek;
                    pip.Append(Doc.El("span", "dp-dow", Weekday[day]), Doc.El("b", "", r == null ? "·" : finished ? Num(r["score"]) : "0"));
                    strip.Append(pip);
                }
                root.Append(strip);

                var actions = Doc.El("div", "dp-actions");
                var go = Button(rec != null ? "btn2" : "btn", rec != null ? "Practice run" : "Start today's shift", "dailyStartBtn");
                go.On("click", start);
                actions.Append(go);
                if (done)
                {
                    var copy = Button("btn2", "Copy result", "dailyCopyBtn");
                    var line = Daily.ShareLine(rec["date"].Text, Texts(rec["mods"]), Texts(rec["grades"]), rec["score"].Number);
                    copy.On("click", () => CopyText(line, ok =>
                    {
                        copy.TextContent = ok ? "Copied" : "Copy failed";
                        Clock.Clear(copied);
                        copied = Clock.SetTimeout(() => copy.TextContent = "Copy result", 1800);
                    }));
                    actions.Append(copy);
                }
                root.Append(actions);
                if (rec != null) root.Append(Doc.El("p", "dp-note", "Practice runs are labelled and never replace your official result."));
            };
        }

        /// The Daily on the title screen: one line and a button.
        public static Action<SaveData> BindStrip(El root, Action start) => save =>
        {
            var today = Daily.Today;
            var rec = save.Daily.FirstOrDefault(d => d["date"].Text == today);
            var text = Doc.El("div");
            text.Append(Doc.El("b", "", "Daily Shift"), Doc.El("span", "",
                rec != null && rec["done"].IsTrue ? $"Today: {Num(rec["score"])} pts · {Daily.GradeText(Texts(rec["grades"]))}" : Mod.Names(Mod.Daily(today))));
            var go = Button("btn", rec != null ? "Practice" : "Play", "dailyStripBtn");
            go.Title = "Everyone gets today's call sheet. One official run.";
            go.On("click", start);
            root.ReplaceChildren(text, go);
        };

        /// A tick for each twist of an ordinary Patrol Shift, bound to a list of ids. What comes back sets the ticks to the list again.
        public static Action BindMutators(El root, Func<IEnumerable<string>> get, Action<List<string>> set, IReadOnlyList<Mod> all)
        {
            var boxes = new List<El>();
            foreach (var m in all)
            {
                var label = Doc.El("label", "mutator");
                var box = Doc.El("input");
                box.Type = "checkbox";
                box.Data["mod"] = m.Id;
                box.On("change", () =>
                {
                    var on = new HashSet<string>(get());
                    if (box.Checked) on.Add(m.Id);
                    else on.Remove(m.Id);
                    set(all.Select(x => x.Id).Where(on.Contains).ToList());
                });
                var text = Doc.El("span");
                text.Append(Doc.El("b", "", m.Name), Doc.El("em", "", m.Blurb));
                label.Append(box, text);
                root.Append(label);
                boxes.Add(box);
            }
            return () =>
            {
                var on = new HashSet<string>(get());
                foreach (var b in boxes) b.Checked = on.Contains(b.Data["mod"]);
            };
        }

        /// The card that says what a shift's twists are as it starts; it goes away by itself or with Space.
        public static void ShowShiftCard(string kind, string title, string sub, IReadOnlyCollection<string> mods, bool always = false)
        {
            HideShiftCard();
            if (mods.Count == 0 && !always) return;
            var card = Doc.El("div", "shiftCard");
            card.Id = "shiftCard";
            card.SetAttribute("role", "status");
            card.Append(Doc.El("div", "sc-kind", kind), Doc.El("div", "sc-title", title), ModList(mods, "modList sc-list"));
            if (!string.IsNullOrEmpty(sub)) card.Append(Doc.El("div", "sc-sub", sub));
            var skip = Doc.El("div", "sc-skip", " dismiss");
            skip.Prepend(Doc.El("kbd", "", "Space"));
            card.Append(skip);
            Doc.Body.Append(card);
            void Away()
            {
                Doc.Off("keydown", OnKey);
                if (!card.IsConnected) return;
                card.ClassList.Add("out");
                Clock.SetTimeout(card.Remove, 900);
            }
            void OnKey(Happening e)
            {
                if (!card.IsConnected) Doc.Off("keydown", OnKey);
                else if (e.Code == "Space" && !e.Repeat) Away();
            }
            Doc.On("keydown", OnKey);
            Clock.SetTimeout(Away, AddressUi.Test ? 300000 : 7500);
        }
        public static void HideShiftCard() => Doc.ById("shiftCard")?.Remove();

        /// The line to share and its button on the report after a shift. `rec`: date, mods, grades and score of a day. `best`: the old best
        /// (date and score, or null) and whether this one beat it.
        public static El ShareBlock(Json rec, bool practice, (Json prev, bool newBest)? best = null)
        {
            var box = Doc.El("div", "shareBlock");
            box.Id = "shareBlock";
            var line = Daily.ShareLine(rec["date"].Text, Texts(rec["mods"]), Texts(rec["grades"]), rec["score"].Number, practice);
            var text = Doc.El("code", "", line);
            text.Id = "shareLine";
            var copy = Button("btn2 small", "Copy", "shareCopyBtn");
            copy.On("click", () => CopyText(line, ok =>
            {
                copy.TextContent = ok ? "Copied" : "Copy failed";
                Clock.SetTimeout(() => copy.TextContent = "Copy", 1800);
            }));
            box.Append(Doc.El("div", "sb-k", practice ? "Practice run: not your official result" : "Share your result"), text, copy);
            if (practice || !(best is { } b) || !b.newBest && b.prev == null) return box;
            var (pts, was) = (Num(rec["score"]), b.prev == null ? "" : Num(b.prev["score"]));
            var note = Doc.El("div", $"sb-best{(b.newBest ? " pos" : "")}",
                !b.newBest ? $"Your best Daily is still {was} pts ({b.prev["date"].Text}). Tomorrow, maybe."
                : b.prev != null ? $"New best Daily! {pts} pts beats your {was} from {b.prev["date"].Text}."
                : $"New best Daily! {pts} pts. Now beat it tomorrow.");
            note.Id = "dailyBestNote";
            box.Append(note);
            return box;
        }
    }
}
