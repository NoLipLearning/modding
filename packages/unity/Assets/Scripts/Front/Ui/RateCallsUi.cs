using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// Rate the calls (Eric, Dec 24): play one call, the whole of it is filmed, then a score card comes up and Send ships the video,
    /// the score and the comment to the developers. Opened from the developer menu. What was scored is kept on this computer.
    public sealed class RateCallsUi
    {
        /// A score that is about to be sent. `Copy`: the video goes to the Downloads as well.
        public sealed class Played
        {
            public string Id, Text;
            public double Score;
            public bool Fav, Copy;
        }
        const string Key = "ci-call-scores";

        /// The scores by call: `{ n, fav, text, at, sent }`.
        public static Json LoadScores()
        {
            try
            {
                var v = Json.Parse(Kept.Get(Key) ?? "{}");
                return v.IsObject ? v : Json.Object();
            }
            catch (Exception) { return Json.Object(); }
        }
        static void SaveScores(Json s)
        {
            try { Kept.Set(Key, s.ToString()); }
            catch (Exception) { /* nowhere to keep them: the scores last until the game closes */ }
        }
        /// The next call without a score, going on from this one and round to the start (null: all are scored).
        public static string NextCall(IReadOnlyList<string> ids, Json scores, string after = null)
        {
            var from = 0;
            if (!string.IsNullOrEmpty(after)) for (var i = 0; i < ids.Count && from == 0; i++) if (ids[i] == after) from = i + 1;
            return ids.Skip(from).Concat(ids.Take(from)).FirstOrDefault(id => id != after && !scores[id].Yes());
        }

        readonly El grid, card;
        readonly IReadOnlyList<(string id, string title)> calls;
        readonly Action<string> play;
        readonly Action<Played, Action<(bool ok, string message)?>> send;
        readonly Action list;
        readonly List<string> ids;
        Json scores = LoadScores();
        string after;

        static string Short(string title) => title.Split(':')[0];
        internal static El Button(string cls, string text, Action press)
        {
            var b = Doc.El("button", cls, text);
            b.Type = "button";
            b.On("click", press);
            return b;
        }
        /// A box for a comment.
        internal static El Comment(string asks, string label)
        {
            var text = Doc.El("textarea");
            text.SetAttribute("rows", "4");
            text.SetAttribute("maxlength", "3000");
            text.Placeholder = asks;
            text.SetAttribute("aria-label", label);
            return text;
        }
        /// While `card` is up the keys belong to it alone (R would play the call again, C would make a clip), and Tab goes round in it.
        internal static void KeepKeys(El card, string stops) => Doc.On("keydown", e =>
        {
            if (card.Hidden || e.Code == "F8") return;
            if (e.Key == "Tab")
            {
                var all = card.QuerySelectorAll(stops);
                var at = all.IndexOf(Doc.ActiveElement);
                e.PreventDefault();
                if (all.Count > 0) all[(at + (e.ShiftKey ? -1 : 1) + all.Count) % all.Count].Focus();
            }
            e.StopPropagation();
        });

        /// `send` ships the score with the film of the call just played, and says how that went (null: it broke). `list`: back to the list of calls.
        public RateCallsUi(El grid, El card, IReadOnlyList<(string id, string title)> calls, Action<string> play, Action<Played, Action<(bool ok, string message)?>> send, Action list)
        {
            (this.grid, this.card, this.calls, this.play, this.send, this.list) = (grid, card, calls, play, send, list);
            ids = calls.Select(c => c.id).ToList();
            KeepKeys(card, "button:not(:disabled), textarea, input");
            Refresh();
        }
        public bool Open => !card.Hidden;

        public void Refresh()
        {
            var head = Doc.El("div", "rateHead");
            head.Append(Doc.El("p", "rateDone", $"{ids.Count(id => scores[id].Yes())} of {ids.Count} calls scored."));
            var next = NextCall(ids, scores, after);
            if (next != null) head.Append(Button("btn", "Play the next one: " + Short(calls[ids.IndexOf(next)].title), () => play(next)));
            var cards = Doc.El("div", "rateGrid");
            foreach (var (id, title) in calls)
            {
                var s = scores[id].Yes() ? scores[id] : null;
                var b = Button("rateCall", "", () => play(id));
                b.Data["rate"] = id;
                var pic = Doc.El("img");
                pic.Src = $"./menu/calls/{id}.webp";
                pic.On("error", pic.Remove);
                b.Append(pic, Doc.El("b", "", Short(title)));
                b.Append(Doc.El("span", s != null ? "has" : "",
                    s != null ? $"{(s["fav"].Yes() ? "★ " : "")}{s["n"].Say()} of 10{(s["sent"].Yes() ? "" : ", not sent")}" : "Not scored yet"));
                if (s != null && s["text"].Yes()) b.Title = s["text"].Say();
                cards.Append(b);
            }
            grid.ReplaceChildren(head, cards);
        }
        public void Hide()
        {
            card.Hidden = true;
            card.ReplaceChildren();
        }

        /// The call is over: the score card, over its review.
        public void Ask(string id)
        {
            if (!ids.Contains(id)) return;
            var title = Short(calls[ids.IndexOf(id)].title);
            after = id;
            var old = scores[id].Yes() ? scores[id] : null;
            var n = 0;
            var fav = old != null && old["fav"].Yes();
            var sent = false;
            var box = Doc.El("div", "rateCard");
            box.SetAttribute("role", "dialog");
            box.SetAttribute("aria-modal", "true");
            box.SetAttribute("aria-label", "Score " + title);
            var nums = Doc.El("div", "rateNums");
            nums.SetAttribute("role", "group");
            nums.SetAttribute("aria-label", "Score, 1 to 10");
            var status = Doc.El("p", "note", "Pick a score first.");
            status.SetAttribute("role", "status");
            var go = new List<El>();
            var pick = new List<El>();
            for (var i = 0; i < 10; i++)
            {
                var k = i;
                pick.Add(Button("rateNum", Js.Str(k + 1), () =>
                {
                    n = k + 1;
                    for (var j = 0; j < pick.Count; j++) pick[j].SetAttribute("aria-pressed", Js.Str(j == k));
                    foreach (var b in go) b.Disabled = false;
                    status.TextContent = "";
                }));
                pick[k].SetAttribute("aria-pressed", "false");
                nums.Append(pick[k]);
            }
            El star = null;
            void SetFav(bool on)
            {
                fav = on;
                star.TextContent = on ? "★ One of my ten favorites" : "☆ One of my ten favorites";
                star.SetAttribute("aria-pressed", Js.Str(on));
            }
            star = Button("btn2", "", () => SetFav(!fav));
            SetFav(fav);
            var text = Comment("What was good? What was bad? What should happen instead?", "Comment");
            var copyBox = Doc.El("input");
            copyBox.Type = "checkbox";
            var copy = Doc.El("label", "check");
            copy.Append(copyBox, " Also save the video to my Downloads");

            void Send(Action then)
            {
                if (sent)
                {
                    then();
                    return;
                }
                foreach (var b in go) b.Disabled = true;
                status.TextContent = "Sending the video, your score and your comment…";
                var words = text.Value.Trim();
                send(new Played { Id = id, Score = n, Fav = fav, Text = words, Copy = copyBox.Checked }, answer =>
                {
                    var (ok, message) = answer ?? (false, "It could not be sent. Your score is kept: try again.");
                    scores = scores.Copy();
                    // What was picked meanwhile is what is kept.
                    scores[id] = Json.Object(("n", (double)n), ("fav", fav), ("text", words), ("at", Clock.Date()), ("sent", ok));
                    SaveScores(scores);
                    Refresh();
                    if (card.Hidden || !card.Contains(box)) return;
                    foreach (var b in go) b.Disabled = false;
                    status.TextContent = message;
                    if (!ok) return;
                    sent = true;
                    then();
                });
            }
            void Leave()
            {
                Hide();
                list();
            }
            go.Add(Button("btn", "Send and play the next one", () => Send(() =>
            {
                var next = NextCall(ids, scores, id);
                Hide();
                if (next != null) play(next);
                else list();
            })));
            go.Add(Button("btn2", "Send", () => Send(Leave)));
            foreach (var b in go) b.Disabled = true;
            var row = Doc.El("div", "rateGo");
            row.Append(go[0], go[1], Button("btn2", "Skip, no score", Leave), Button("btn2", "See the review", Hide));
            box.Append(Doc.El("div", "eyebrow", old != null ? $"You gave it {old["n"].Say()} of 10 last time" : "Rate the calls"), Doc.El("h2", "screenTitle", title), nums, star, text, copy, row, status);
            card.ReplaceChildren(box);
            card.Hidden = false;
            pick[0].Focus();
        }
    }
}
