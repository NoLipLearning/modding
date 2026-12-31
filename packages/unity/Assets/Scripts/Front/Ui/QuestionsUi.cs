using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// The beta questions, added to the top of a review once the call or shift is over (never mid-call). Each is one tap and can be
    /// skipped by just carrying on. Answers go out with the anonymous numbers, so they only show while those are on.
    public static class QuestionsUi
    {
        const string AskedKey = "ci-beta-asked";

        /// One row: a question and its answers; a tap answers it and says thanks.
        static El Row(string question, IEnumerable<(string label, Json says)> answers, Action<Json> send, string id)
        {
            var box = Doc.El("div", "betaQ");
            box.Id = id;
            box.Append(Doc.El("span", "q", question));
            foreach (var (label, says) in answers)
            {
                var b = Doc.El("button", "btn2", label);
                b.On("click", () =>
                {
                    send(says);
                    box.ReplaceChildren(Doc.El("span", "q", "Thanks, noted."));
                });
                box.Append(b);
            }
            return box;
        }
        static Json Answer(string type, string a) => Json.Object(("type", type), ("answer", a));

        /// `shift`: a whole shift, else a single call. `shifts`: how many the player has finished (the play-again question waits for the
        /// third, and comes once a day). `send`: beta.ts `track`, with `{ type: laugh or again, answer }` or `{ type: fun, score }`.
        public static void Add(bool shift, double shifts, Action<Json> send, string today = null)
        {
            today ??= Daily.UtcDate(Clock.Date());
            var inner = Doc.Query("#review .card-inner");
            if (inner == null) return;
            var block = Doc.El("div", "betaQs");
            block.Id = "betaQs";
            block.Append(Row(shift ? "Did anything make you laugh this shift?" : "Did that call make you laugh?", new[] { ("Yes", Answer("laugh", "yes")), ("No", Answer("laugh", "no")) }, send, "laughQ"));
            if (shift && shifts >= 3 && Kept.Get(AskedKey) != today)
            {
                Kept.Set(AskedKey, today);
                block.Append(Row("Would you play again tomorrow?", new[] { ("Yes", Answer("again", "yes")), ("Maybe", Answer("again", "maybe")), ("No", Answer("again", "no")) }, send, "againQ"));
            }
            if (shift)
                block.Append(Row("How much fun was it, 1 to 10?", Enumerable.Range(1, 10).Select(i => (Js.Str(i), Json.Object(("type", "fun"), ("score", i)))), send, "funQ"));
            // At the very top, before the headline, where it can't be scrolled past.
            block.ClassList.Add("top");
            inner.Prepend(block);
        }
    }
}
