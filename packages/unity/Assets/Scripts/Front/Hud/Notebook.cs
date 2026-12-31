using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// What the officer wrote down (bridge/front/notebook.ts).
    public sealed class NotebookFacts
    {
        public sealed class Fact
        {
            public string Label, Claim;
            /// `Bad`: what they said and what was found do not match.
            public bool Said, Caught, Bad;
            public List<(string from, string text)> Found;
        }
        public string Seems, Vibe;
        public List<Fact> List;
        public static NotebookFacts Read(Json j) => !HudRead.Has(j) ? null : new NotebookFacts
        {
            Seems = j.Str("seems"), Vibe = j.Str("vibe"),
            List = j["list"].Items.Select(f => new Fact
            {
                Label = f.Str("label"), Claim = f.Str("claim"), Said = f.Flag("said"), Caught = f.Flag("caught"), Bad = f.Flag("bad"),
                Found = f["found"].Items.Select(e => (e.Str("from"), e.Str("text"))).ToList(),
            }).ToList(),
        };
    }

    /// The officer's notebook: what the suspect said and what the evidence says (packages/client/src/hud/notebook.ts). A mismatch is
    /// marked so it can be called out; a lie already dealt with is ticked off. Closed, it is one line that says when something doesn't add up.
    public static class Notebook
    {
        /// Wide enough for "Says: my cousin Marcus's" and a plate return on one line each.
        const double PanelW = 380, RowPx = 20, Left = 24;

        public static void DrawNotebook(Pen pen, NotebookFacts w, bool open, string key)
        {
            var seems = !string.IsNullOrEmpty(w.Seems);
            if (w.List.Count == 0 && !seems) return;
            var bad = w.List.Count(f => f.Bad);
            var y0 = Js.Round(Draw.H * 0.36);
            if (!open)
            {
                Prompt.DrawPrompt(pen, key, bad > 0 ? $"Notebook  ·  {bad} doesn't add up" : "Notebook", Left, y0, 16, "left", color: bad > 0 ? "#ffb3a6" : null);
                return;
            }
            var rows = new List<(string text, string color)>();
            void Wrapped(string text, string color)
            {
                foreach (var l in Draw.WrapLines(pen, text, Scale.Fs(PanelW) - 28, Scale.Fs(16))) rows.Add(("   " + l, color));
            }
            if (seems) rows.Add((w.Seems, "#ffd98a"));
            // What the officer jotted down about the driver once they met.
            if (!string.IsNullOrEmpty(w.Vibe)) Wrapped($"Vibe: {w.Vibe}", "#ffd98a");
            foreach (var f in w.List)
            {
                rows.Add((f.Label.ToUpperInvariant() + (f.Caught ? "  ✓ caught" : f.Bad ? "  ✗ doesn't match" : ""), f.Caught ? "#9be29b" : f.Bad ? "#ff8a7a" : "#ffffff"));
                if (f.Said) Wrapped($"Says: {Js.Head(f.Claim, 1).ToUpperInvariant()}{f.Claim.Substring(System.Math.Min(1, f.Claim.Length))}", "#e8e8e8");
                foreach (var (from, text) in f.Found) Wrapped($"{from}: {text}", "#9fd0ff");
            }
            pen.FillStyle = "rgba(10,12,16,.78)";
            pen.FillRect(Left, y0 - 22, Scale.Fs(PanelW), rows.Count * Scale.Fs(RowPx) + 40);
            Draw.Txt(pen, $"NOTEBOOK  ·  {key} close", Left + 12, y0 - 2, 14, "rgba(255,255,255,.75)", "left", Draw.Display, "700");
            for (var i = 0; i < rows.Count; i++)
                Draw.Txt(pen, rows[i].text, Left + 12, y0 + Scale.Fs(22) + i * Scale.Fs(RowPx), 16, rows[i].color, "left", Draw.Display, "600");
        }
    }
}
