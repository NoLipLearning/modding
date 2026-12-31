using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// The review card in #review. A review is what `reviewFacts` (bridge/front/review.ts) gives.
    public static class ReviewUi
    {
        public sealed class Handlers
        {
            /// `Again`: same call, a new seed (R). `Share` renders the best moment as a clip (the C key does the same).
            public Action Watch = () => { }, Again = () => { }, Menu = () => { }, Share = () => { }, CopyHeadline = () => { };
            /// Same call, same seed (Shift+R); null where that makes no sense (co-op).
            public Action SameSeed;
            /// The call's best moments for the cards (`{ start, end, peak, score, label }`), best first; missing or empty: no cards.
            public Func<IReadOnlyList<Json>> Moments;
            /// Clips one moment card's stretch of the call.
            public Action<Json> ClipMoment;
        }
        /// How this run compares with the saved best for the call; `PrevGrade` is null when there is none.
        public sealed class BestNote
        {
            public string PrevGrade;
            public double PrevScore;
            public bool NewBest;
        }
        /// A story call from the case board: the ending this run found and how many of the case's endings are found.
        public sealed class CaseNote
        {
            /// `Eyebrow`: "Case closed" for a story call (the default), "Call closed" for an everyday one.
            public string Title, Eyebrow, EndingName, EndingText, Found;
            public bool IsNew;
        }

        /// The department's line for each grade, stamped under it.
        public static readonly IReadOnlyDictionary<string, string> GradeStamp = new Dictionary<string, string>
        {
            ["S"] = "Commendation pending. Pending forever.",
            ["A"] = "Textbook. Somebody check the textbook.",
            ["B"] = "Adequate. Framed in the break room.",
            ["C"] = "Average. The department's favorite word.",
            ["D"] = "Under review. Everything is under review.",
            ["F"] = "Placed on paid leave. Congratulations.",
        };
        static readonly Dictionary<string, string> Extra = new Dictionary<string, string>
        {
            ["custody"] = "in custody", ["fled"] = "got away", ["dead"] = "deceased", ["down"] = "down, EMS en route", ["loose"] = "released at the scene",
        };
        static readonly Dictionary<string, string> Bystander = new Dictionary<string, string>
        {
            ["safe"] = "unhurt", ["left"] = "got clear", ["hurt"] = "injured", ["killed"] = "killed",
        };

        static readonly Regex Hours = new Regex(@"^([0-9]{1,2}):([0-9]{2})(?::([0-9]{2}))?\z"), Spaces = new Regex(@"\s+");
        /// packages/director `clockStr`: the time of day `t` seconds into a call that began at `clock` ("HH:MM:SS").
        public static string ClockStr(double t, string clock)
        {
            var m = Hours.Match(clock ?? "");
            var from = m.Success ? Js.Num(m.Groups[1].Value) * 3600 + Js.Num(m.Groups[2].Value) * 60 + Js.Num(m.Groups[3].Value) : 2 * 3600 + 14 * 60 + 7;
            var s = Math.Floor(from + t);
            string Pad(double n) => Js.Str(n).PadLeft(2, '0');
            return $"{Js.Str(Math.Floor(s / 3600) % 24)}:{Pad(Math.Floor(s / 60) % 60)}:{Pad(s % 60)}";
        }
        /// "Paid leave" as the end of a class name.
        internal static string AsClass(string consequence) => Spaces.Replace(consequence.ToLowerInvariant(), "-");

        internal static El Stat(string v, string k)
        {
            var d = Doc.El("div");
            d.Append(Doc.El("b", "", v), Doc.El("span", "", k));
            return d;
        }
        static El With(string tag, string cls, string id, params Node[] all)
        {
            var e = Doc.El(tag, cls);
            if (id != null) e.Id = id;
            e.Append(all);
            return e;
        }

        public static void Show(Json r, Handlers h, BestNote best = null, SaveData.Gain gain = null, CaseNote caseNote = null)
        {
            DropReplay();
            var root = Doc.ById("review");
            root.ReplaceChildren();
            var card = Doc.El("div", "card");
            var inner = Doc.El("div", "card-inner");
            card.Append(inner);
            var g = r["grade"].Text;
            var score = r["score"].Say();

            var outcome = Doc.El("div", "outcome");
            var left = Doc.El("div");
            left.Append(Doc.El("div", "eyebrow", $"Call cleared · {ClockStr(r["duration"].Num(), r["clock"]?.Text)} · Paid Leave PD"), Doc.El("h1", "", r["outcome"].Text));
            left.Append(Doc.El("span", "verdict v-" + r["verdict"]["tone"].Text, r["verdict"]["text"].Text));
            var grade = Doc.El("div", "grade", g);
            grade.Style["color"] = g == "F" || g == "D" ? "#ff8a84" : g == "S" || g == "A" ? "#7fd69a" : "var(--fg)";
            grade.Append(Doc.El("small", "", score + " / 100"));
            // Every grade is a prize (plan W7): its own stamp and department line. F is the best one.
            var stamp = Doc.El("small", "stamp", GradeStamp.TryGetValue(g, out var line) ? line : "");
            stamp.Id = "gradeStamp";
            grade.Append(stamp);
            if (best != null && (best.PrevGrade != null || best.NewBest))
            {
                var prev = $"{best.PrevGrade} {Js.Str(best.PrevScore)}";
                var b = Doc.El("small", "best" + (best.NewBest ? " pos" : ""), !best.NewBest ? "Best " + prev : best.PrevGrade != null ? $"New best (was {prev})" : "First run saved");
                b.Id = "bestLine";
                grade.Append(b);
            }
            // The letter grade does not sit beside the headline: it is in the "By the book" details further down.
            outcome.Append(left);

            var stats = Doc.El("div", "stats");
            stats.Append(Stat(Doc.Mmss(r["duration"].Num()), "On scene"), Stat(r["cmds"].Say(), "Commands given"), Stat(r["shots"].Say(), "Rounds fired"), Stat(r["hits"].Say(), "Rounds on target"));

            var all = new List<Node> { NewsUi.Card(r["headline"]), ShareRow(h) };
            all.AddRange(MomentCards(h));
            all.Add(outcome);
            if (r["ia"].Yes()) all.Add(Affairs(r["ia"]));
            if (caseNote != null)
                all.Add(With("div", "caseClosed", "caseClosed",
                    Doc.El("div", "eyebrow", $"{caseNote.Eyebrow ?? "Case closed"} · {caseNote.Title}"),
                    Doc.El("h2", "", caseNote.EndingName),
                    Doc.El("p", "", caseNote.EndingText),
                    Doc.El("div", "caseCount" + (caseNote.IsNew ? " pos" : ""), (caseNote.IsNew ? "New ending! " : "") + caseNote.Found)));
            if (gain != null) all.Add(XpUi.Block(gain));
            all.Add(With("div", "truth", null, Doc.El("b", "", r["truth"]["label"].Text), " " + r["truth"]["text"].Text));
            all.AddRange(People(r));
            if (r["objectives"].Each().Count > 0) all.Add(Objectives(r["objectives"].Items));
            // The department's own checklist: the grade, the numbers and every finding, folded away.
            all.Add(With("details", "byBook", "byBook", Doc.El("summary", "", $"By the book: {g} · {score} / 100 (the department's checklist)"), grade, stats, Findings(r["items"].Items)));
            // Practice calls (the ride-along) pay no XP and leave nothing in the personnel file.
            if (gain != null && Rank.Personnel(r) is var entries && entries.Count > 0) all.Add(PersonnelBox(entries));
            var (actions, watch) = Actions(h);
            all.Add(actions);
            all.Add(Doc.El("p", "note", "The incident video is rebuilt from what you just did: every position, shot and command was logged."));
            inner.Append(all.ToArray());
            root.Append(card);
            root.Hidden = false;
            watch.Focus();
        }

        static El PersonnelBox(List<(bool good, string text)> entries)
        {
            var ul = Doc.El("ul", "items");
            foreach (var (good, text) in entries)
            {
                var li = Doc.El("li");
                li.Data["kind"] = good ? "commendation" : "complaint";
                li.Append(Doc.El("span", "", text), Doc.El("span", "pts " + (good ? "pos" : "neg"), good ? "Commendation" : "Complaint"));
                ul.Append(li);
            }
            return With("div", "persNew", "persNew", Doc.El("h2", "", "Added to your personnel file"), ul);
        }
        /// The Internal Affairs card: policies broken, the consequence, and every fate.
        static El Affairs(Json ia)
        {
            var what = ia["consequence"].Text;
            var box = With("div", "iaCard ia-" + AsClass(what), "iaCard", Doc.El("div", "eyebrow", "Internal Affairs · Paid Leave PD"));
            if (ia["cover"].Yes())
            {
                var cover = Doc.El("p", "cover", ia["cover"].Text);
                cover.Id = "iaCover";
                box.Append(cover);
            }
            box.Append(Doc.El("h2", "", what), Doc.El("p", "memo", ia["memo"].Text));
            var v = Doc.El("ul", "iaViolations");
            if (ia["violations"].Items.Count == 0) v.Append(Doc.El("li", "clean", "No policy violations found."));
            foreach (var x in ia["violations"].Items) v.Append(With("li", "", null, Doc.El("b", "", "Policy " + x["code"].Text), " " + x["text"].Text));
            var f = Doc.El("ul", "iaFates");
            foreach (var x in ia["fates"].Items) f.Append(With("li", "", null, Doc.El("b", "", x["who"].Text), " " + x["fate"].Text));
            box.Append(Doc.El("div", "eyebrow", "Violations"), v, Doc.El("div", "eyebrow", "What happened next"), f);
            return box;
        }
        static IEnumerable<Node> People(Json r)
        {
            string Row(Json of, string name, Dictionary<string, string> word) => " " + string.Join(" · ", of.Items.Select(x => $"{x[name].Text} {word[x["outcome"].Text]}"));
            if (r["extras"].Each().Count > 0) yield return With("div", "truth", "extraOutcomes", Doc.El("b", "", "Also on scene"), Row(r["extras"], "label", Extra));
            if (r["civilians"].Each().Count > 0) yield return With("div", "truth", "civOutcomes", Doc.El("b", "", "Bystanders"), Row(r["civilians"], "name", Bystander));
            if (!r["officers"].Yes()) yield break;
            // A co-op call: each officer's own part, so a bad shot is on the one who fired it.
            var list = Doc.El("ul", "officers");
            foreach (var o in r["officers"].Items)
            {
                var parts = new List<string> { $"{o["cmds"].Say()} {(o["cmds"].Num() == 1 ? "command" : "commands")}", $"{o["shots"].Say()} fired, {o["hits"].Say()} on target" };
                if (o["unjustified"].Yes()) parts.Add(o["unjustified"].Say() + " outside policy");
                if (o["tasers"].Yes()) parts.Add(o["tasers"].Say() + " taser");
                if (o["civilianHits"].Yes()) parts.Add($"{o["civilianHits"].Say()} bystander {(o["civilianHits"].Num() == 1 ? "hit" : "hits")}");
                if (o["down"].Yes()) parts.Add("went down");
                list.Append(With("li", o["unjustified"].Yes() || o["civilianHits"].Yes() ? "bad" : "", null, Doc.El("b", "", o["name"].Text), " " + string.Join(" · ", parts)));
            }
            yield return With("div", "truth", "officerOutcomes", Doc.El("b", "", "Officers"), list);
        }
        static El Findings(IReadOnlyList<Json> items)
        {
            var ul = Doc.El("ul", "items");
            foreach (var (t, p) in items.Count > 0 ? items.Select(i => (i.Items[0].Text, i.Items[1].Number)) : new[] { ("No findings", 0.0) })
                ul.Append(With("li", null, null, Doc.El("span", "", t), Doc.El("span", "pts " + (p > 0 ? "pos" : p < 0 ? "neg" : ""), p > 0 ? "+" + Js.Str(p) : p < 0 ? Js.Str(p) : "—")));
            return With("div", null, null, Doc.El("h2", "", "Review findings"), ul);
        }
        /// The call's own goals, not the grade: they stay in view, outside the details.
        static El Objectives(IReadOnlyList<Json> all)
        {
            var ol = Doc.El("ul", "items objectives");
            foreach (var o in all)
            {
                var s = o["status"].Text;
                var li = Doc.El("li");
                li.Data["status"] = s;
                li.Append(Doc.El("span", "", o["text"].Text),
                    Doc.El("span", "pts " + (s == "done" ? "pos" : s == "failed" ? "neg" : ""), s == "done" ? "✓ Done" : s == "failed" ? "✗ Failed" : "Not done"));
                ol.Append(li);
            }
            return With("div", null, null, Doc.El("h2", "", "Objectives"), ol);
        }
        internal static El Button(string cls, string id, string text, string key, Action press, string title = null)
        {
            var b = Doc.El("button", cls, text);
            b.Id = id;
            if (title != null) b.Title = title;
            if (key != null) b.Append(Doc.El("kbd", "", key));
            if (press != null) b.On("click", press);
            return b;
        }
        static (El actions, El watch) Actions(Handlers h)
        {
            var watch = Button("btn", "watchBtn", "Watch incident video", null, h.Watch);
            var actions = With("div", "actions", null, watch, Button("btn2", "againBtn", "Run it again ", "R", h.Again, "The same call with a new seed (R)"));
            if (h.SameSeed != null)
                actions.Append(Button("btn2", "sameSeedBtn", "Retry same seed ", "Shift R", h.SameSeed, "Replay this exact call, same seed, to beat your grade (Shift+R)"));
            actions.Append(Button("btn2", "menuBtn", "Menu", null, h.Menu));
            return (actions, watch);
        }
        /// Right under the headline it is about, where the eye lands first.
        static El ShareRow(Handlers h)
        {
            var share = Button("btn share", "shareBtn", "Share clip ", "C", h.Share, "Render the best moment of the call as a short video you can post (C)");
            var copy = Button("btn2", "copyHeadlineBtn", "Copy headline", null, null);
            copy.On("click", () =>
            {
                h.CopyHeadline();
                copy.TextContent = "Copied";
                Clock.SetTimeout(() => copy.TextContent = "Copy headline", 1600);
            });
            // The clip's shape: landscape as recorded, or vertical for TikTok, Shorts and Reels.
            var fmt = Doc.El("button", "btn2 fmt", ClipFormatUi.Label(ClipFormatUi.Now));
            fmt.Type = "button";
            fmt.Id = "clipFormatBtn";
            fmt.Title = "Switch the share clip between landscape and vertical (for TikTok, Shorts and Reels)";
            fmt.Data["format"] = ClipFormatUi.Now;
            fmt.On("click", () =>
            {
                var next = ClipFormatUi.Now == "vertical" ? "landscape" : "vertical";
                ClipFormatUi.Now = next;
                fmt.TextContent = ClipFormatUi.Label(next);
                fmt.Data["format"] = next;
            });
            return With("div", "shareRow", null, share, fmt, copy);
        }
        /// "Best moments": a card per moment with its own Clip it button (plan V2).
        static IEnumerable<Node> MomentCards(Handlers h)
        {
            var ms = h.Moments?.Invoke() ?? Array.Empty<Json>();
            if (ms.Count == 0 || h.ClipMoment == null) yield break;
            var row = Doc.El("div", "momentRow");
            for (var i = 0; i < ms.Count; i++)
            {
                var m = ms[i];
                var card = Doc.El("div", "momentCard");
                card.Data["start"] = m["start"].Say();
                card.Append(Doc.El("span", "momentLabel", m["label"].Text), Doc.El("span", "momentTime", Doc.Mmss(m["peak"].Num())));
                card.Append(Button("btn2 small", "clipMoment" + i, "Clip it", null, () => h.ClipMoment(m),
                    $"Make a short clip of this moment ({Doc.Mmss(m["start"].Num())} to {Doc.Mmss(m["end"].Num())})"));
                row.Append(card);
            }
            yield return With("div", "moments", "bestMoments", Doc.El("h2", "", ms.Count > 1 ? "Best moments" : "Best moment"), row);
        }

        static void DropReplay() => Doc.ById("autoReplay")?.Remove();
        /// The best moment's clip (rendered quietly behind the review) loops, muted, right under the news card; click it for sound.
        /// Nothing happens if the review is gone or a clip is already showing. `path`: the film's file, which stays the caller's.
        public static void ShowAutoReplay(string path, string label = "Best moment")
        {
            var news = Doc.ById("newsCard");
            if (!(Doc.ById("review") is { Hidden: false }) || news == null || Doc.ById("autoReplay") != null) return;
            var v = (Film)Doc.Create("video");
            v.Src = "blob:" + path;
            (v.Muted, v.Loop, v.PlaysInline) = (true, true, true);
            v.Title = "Click for sound";
            v.On("click", () => v.Muted = !v.Muted);
            news.After(With("div", "autoReplay", "autoReplay", Doc.El("span", "replayTag", "● REPLAY: " + label), v));
            v.Play();
        }
        public static void Hide() => Doc.ById("review").Hidden = true;
        /// Shows the review again exactly as it was (after a share clip rendered over it).
        public static void Reveal()
        {
            Doc.ById("review").Hidden = false;
            Doc.ById("watchBtn")?.Focus();
        }
    }
}
