using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// The case board (ui/cases.ts): the story calls pinned on cork, with red string between them. A case is an incident as JSON, with
    /// its `case`: slot, title, blurb, teaser, rank and endings.
    public sealed class CasesUi
    {
        public sealed class Deps
        {
            public IReadOnlyList<Json> Cases;
            public Func<SaveData> Save;
            /// Starts the case as a call alone.
            public Action<string> Play;
            /// Picks the case for the co-op room and opens the co-op screen.
            public Action<string> HostCoop;
        }

        static readonly double[] Tilts = { -1.6, 1.2, -0.8, 1.7, -1.3, 0.9 };
        readonly Deps d;
        readonly El head, board, grid, back, front;

        /// Is this case (the `case` of an incident) open for this save: by rank, or because the developer opened them all?
        public static bool Open(Json c, SaveData s) => s.CasesUnlockedByDev || Rank.Index(s.Xp) >= c["rank"].Number;
        static bool Found(Json stamp, Json ending) => stamp != null && stamp["endings"].Items.Any(e => e.Text == ending["id"].Text);
        /// "2 of 4 endings found"
        public static string EndingsFound(Json endings, Json stamp) => $"{endings.Items.Count(e => Found(stamp, e))} of {endings.Items.Count} endings found";
        /// The endings as a list: those found by name, the others "???".
        internal static El Endings(string cls, string hidden, Json endings, Json stamp, bool ids)
        {
            var ul = Doc.El("ul", cls);
            foreach (var e in endings.Items)
            {
                var found = Found(stamp, e);
                var li = Doc.El("li", found ? "found" : hidden, found ? e["name"].Text : "???");
                if (ids) li.Data["ending"] = e["id"].Text;
                if (found) li.Title = e["text"].Text;
                ul.Append(li);
            }
            return ul;
        }
        /// The two buttons under a call.
        internal static El Actions(string play, Action onPlay, Action onCoop)
        {
            var row = Doc.El("div", "caseActions");
            foreach (var (cls, text, act, f) in new[] { ("btn", play, "play", onPlay), ("btn2", "Host in co-op", "coop", onCoop) })
            {
                var b = Doc.El("button", cls, text);
                b.Type = "button";
                b.Data["act"] = act;
                b.On("click", f);
                row.Append(b);
            }
            return row;
        }

        /// "3 of 6 cases open", and how many endings are found.
        public static string BoardNote(IReadOnlyList<Json> cases, SaveData s)
        {
            var open = cases.Count(c => Open(c["case"], s));
            var found = cases.Sum(c => s.CaseStamp(c["id"].Text)?["endings"].Items.Count ?? 0);
            return $"{open} of {cases.Count} cases open · {found} of {cases.Sum(c => c["case"]["endings"].Items.Count)} endings found";
        }

        El Card(Json inc, SaveData s, int i)
        {
            var (c, id) = (inc["case"], inc["id"].Text);
            var open = Open(c, s);
            var stamp = s.CaseStamp(id);
            var state = open ? "open" : "locked";
            var root = Doc.El("article", $"caseCard {state}");
            (root.Data["case"], root.Data["state"]) = (id, state);
            root.Style["--tilt"] = $"{Js.Str(Tilts[i % 6])}deg";
            root.Append(Doc.El("i", "pin"), Doc.El("div", "caseNo", $"Case file {Js.Str(c["slot"].Number).PadLeft(2, '0')}"), Doc.El("h3", "caseTitle", c["title"].Text));
            if (!open)
            {
                root.Append(Doc.El("div", "caseLock", $"LOCKED · needs rank: {Rank.All[(int)c["rank"].Number].Title}"), Doc.El("p", "caseTeaser", $"\"{c["teaser"].Text}\""));
                return root;
            }
            root.Append(Doc.El("p", "caseBlurb", c["blurb"].Text), Endings("caseEnds", "hidden", c["endings"], stamp, true),
                Doc.El("div", "caseCount", EndingsFound(c["endings"], stamp)));
            if (stamp != null)
            {
                var grade = stamp["grade"].Text;
                var st = Doc.El("div", "caseStamp", grade);
                st.Title = $"Best {grade}, {Js.Str(stamp["score"].Number)} / 100 · played {Js.Str(stamp["plays"].Number)}x";
                st.Data["grade"] = grade;
                root.Append(st);
            }
            root.Append(Actions(stamp != null ? "Reopen the case" : "Take the case", () => d.Play(id), () => d.HostCoop(id)));
            return root;
        }

        public static CasesUi Bind(El root, Deps d) => new CasesUi(root, d);
        CasesUi(El root, Deps d)
        {
            this.d = d;
            board = Doc.El("div", "corkboard");
            El Svg(string cls)
            {
                var svg = Doc.El("svg", cls);
                svg.SetAttribute("aria-hidden", "true");
                return svg;
            }
            // String between pins on one row lies across the cards' top edge; the long pieces behind the cards.
            (back, front) = (Svg("string"), Svg("string front"));
            grid = Doc.El("div", "caseGrid");
            board.Append(back, grid, front);
            head = Doc.El("p", "note");
            head.Id = "boardNote";
            root.ReplaceChildren(head, board);
            Watch.Size(board, String);
        }

        /// Red string from pin to pin, sagging a little.
        void String()
        {
            var b = board.GetBoundingClientRect();
            var box = $"0 0 {Js.Str(Math.Max(1, b.Width))} {Js.Str(Math.Max(1, b.Height))}";
            foreach (var svg in new[] { back, front })
            {
                svg.SetAttribute("viewBox", box);
                svg.ReplaceChildren();
            }
            var pins = grid.QuerySelectorAll(".pin").Select(p =>
            {
                var r = p.GetBoundingClientRect();
                return (x: r.Left + r.Width / 2 - b.Left, y: r.Top + r.Height / 2 - b.Top);
            }).ToList();
            for (var i = 1; i < pins.Count; i++)
            {
                var (a, z) = (pins[i - 1], pins[i]);
                var level = Math.Abs(a.y - z.y) < 20;
                var path = Doc.El("path");
                path.SetAttribute("d", $"M{Js.Str(a.x)},{Js.Str(a.y)} Q{Js.Str((a.x + z.x) / 2)},{Js.Str(Math.Max(a.y, z.y) + (level ? 6 : 26))} {Js.Str(z.x)},{Js.Str(z.y)}");
                (level ? front : back).Append(path);
            }
        }

        public void Refresh()
        {
            var s = d.Save();
            head.TextContent = BoardNote(d.Cases, s);
            grid.ReplaceChildren(d.Cases.Select((c, i) => (Node)Card(c, s, i)).ToArray());
            String();
        }
    }
}
