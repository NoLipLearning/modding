using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// A line under the crosshair, as the rules have it now.
    public sealed class QuickLine
    {
        public string Id, Label;
        /// It was said already and would be said louder; the last answer just made it worth saying.
        public bool Loud, Fresh;
    }
    /// The lines under the crosshair, best first (packages/unity/bridge/front/quick.ts).
    public sealed class QuickFacts
    {
        /// `Also`: those of the picture before that are no longer offered.
        public QuickLine[] Lines, Also;
        /// A scene waits for a choice; the sky is full of drones.
        public bool Scene, Swarm;
        static QuickLine[] Read(Json all, string name) => all[name].Items.Select(l => new QuickLine { Id = l["id"].Text, Label = l["label"].Text, Loud = l["loud"].IsTrue, Fresh = l["fresh"].IsTrue }).ToArray();
        public static QuickFacts Read(Json f) => new QuickFacts { Lines = Read(f, "lines"), Also = Read(f, "also"), Scene = f["scene"].IsTrue, Swarm = f["swarm"].IsTrue };
        internal QuickLine Of(string id) => Array.Find(Lines, l => l.Id == id) ?? Array.Find(Also, l => l.Id == id);
    }

    /// "Look and speak": the short list of lines under the crosshair (packages/client/src/hud/quick.ts). A tap of the talk key says
    /// the chosen one, the mouse wheel moves the choice, and the game never waits for it.
    public sealed class Quick
    {
        /// The choice goes back to the best line after this long without scrolling.
        const double IdleS = 4;

        QuickLine[] lines = Array.Empty<QuickLine>();
        string chosen;
        double idle;
        /// Mic mode's list takes the mouse wheel while it is open: true when it did something with it.
        public Func<int, bool> OnScrollHook;
        /// Which of its places the list had last (`OffFaces.ClearSpot`).
        public int Spot;
        public IReadOnlyList<string> Lines => lines.Select(l => l.Id).ToArray();
        /// Which of `Lines` is chosen.
        public int Sel => chosen == null ? 0 : Math.Max(0, Array.FindIndex(lines, l => l.Id == chosen));
        bool Has(string id) => id != null && lines.Any(l => l.Id == id);
        void Best() => chosen = lines.FirstOrDefault()?.Id;

        /// Once a picture. A line that went away, or a pause in scrolling, brings the choice back to the best one (never in a scene).
        public void Update(QuickFacts q, double dt)
        {
            lines = q.Lines;
            // In a scene the choice is the player's to think about: it stays where they put it.
            idle = q.Scene ? 0 : idle + dt;
            if (!Has(chosen) || idle > IdleS) Best();
        }
        /// As another list has it: its lines, by id, and which one is chosen (PlayDisplay.cs).
        public void Stand(QuickFacts q, IEnumerable<string> ids, int sel)
        {
            lines = ids.Select(id => q.Lines.Concat(q.Also).First(l => l.Id == id)).ToArray();
            chosen = lines.Length > sel ? lines[sel].Id : null;
        }
        /// The mouse wheel: down (1) goes to the next line, up (-1) to the one before, round and round.
        public void Scroll(int dir)
        {
            if (OnScrollHook != null && OnScrollHook(dir)) return;
            if (lines.Length < 2 || dir == 0) return;
            chosen = lines[(Sel + (dir > 0 ? 1 : -1) + lines.Length) % lines.Length].Id;
            idle = 0;
        }
        /// What a tap of the talk key says right now, or null; the choice then goes back to the best line.
        public string Take(QuickFacts q)
        {
            lines = q.Lines;
            var id = Has(chosen) ? chosen : lines.FirstOrDefault()?.Id;
            Best();
            return id;
        }

        /// The list beside the crosshair, to its right, or wherever near there it covers nobody's face. `bottom` is where the cue line
        /// and the captions begin. `up`: something is printed below the crosshair, so the list stays above it. `leftTaken`: the
        /// controls list or the notebook has the left of the screen.
        public static void DrawQuick(Pen pen, QuickFacts w, Quick q, double bottom, string talkKey = "T", bool up = false, IReadOnlyList<Box> faces = null, bool leftTaken = false)
        {
            // Nobody is told to show their hands with a sky full of drones.
            if (q.lines.Length == 0 || w.Swarm && !w.Scene) return;
            // The list is that of a moment ago; what the lines say is of now.
            var lines = q.lines = q.lines.Select(l => w.Of(l.Id) ?? l).Where(l => !string.IsNullOrEmpty(l.Label)).ToArray();
            // Just said, and nothing to say in its place yet.
            if (lines.Length == 0) return;
            var n = lines.Length;
            var sel = q.Sel;
            var rowH = Scale.Fs(24);
            // At chest height: beside the crosshair it lay over the face of anybody a step to the right.
            // Bigger letters need that room for the prompt below.
            var low = bottom - (n + 1) * rowH;
            var y0 = Math.Min(Draw.H / 2 + (up || Scale.Fs(100) > 100 ? 6 : 76), low);
            var bold = $"700 {Js.Str(Scale.Fs(18))}px {Draw.Display}";
            // The other lines line up after the key, which can be longer than one letter.
            pen.Font = bold;
            var indent = Math.Max(28, pen.MeasureText($"{talkKey}   "));
            var widest = indent + lines.Max(l => pen.MeasureText(l.Label));
            // Clear of someone standing at talking distance, and a long line still ends on the screen.
            var right = Draw.W - widest - 40;
            // (Somebody stopped on the street is nearer, and their arms stick out.)
            var x = Math.Min(Draw.W / 2 + (lines[0].Id.StartsWith("ask:street:") ? 176 : 104), right);
            var tall = (n + 1) * rowH + Scale.Fs(14);
            if (faces != null && faces.Count > 0)
            {
                var left = Math.Max(40, Draw.W / 2 - 104 - widest);
                var xs = new List<double> { x, (x + right) / 2, right };
                if (!leftTaken) xs.AddRange(new[] { left, (left + 40) / 2, 40 });
                var ys = up ? new[] { y0 } : new[] { y0, (y0 + low) / 2, low };
                var spots = xs.SelectMany(sx => ys.Select(sy => (sx - 16, sy - Scale.Fs(26)))).ToArray();
                q.Spot = OffFaces.ClearSpot(spots, widest + 32, tall, faces, q.Spot);
                (x, y0) = (spots[q.Spot].Item1 + 16, spots[q.Spot].Item2 + Scale.Fs(26));
            }
            // A dark panel keeps the list readable over a shirt or a bright wall; darker for a choice that waits.
            if (w.Scene || n > 1)
            {
                pen.FillStyle = w.Scene ? "rgba(0,0,0,.62)" : "rgba(0,0,0,.45)";
                pen.BeginPath();
                pen.RoundRect(x - 16, y0 - Scale.Fs(26), widest + 32, tall, 8);
                pen.Fill();
            }
            for (var i = 0; i < n; i++)
            {
                var l = lines[i];
                var y = y0 + i * rowH;
                double end;
                if (i == sel)
                {
                    var text = $"{talkKey}   {l.Label}{(l.Loud ? "  (again, louder)" : "")}";
                    pen.Font = bold;
                    pen.FillStyle = "rgba(0,0,0,.45)";
                    pen.BeginPath();
                    pen.RoundRect(x - 8, y - Scale.Fs(18), pen.MeasureText(text) + 16, Scale.Fs(25), 5);
                    pen.Fill();
                    Draw.Txt(pen, text, x, y, 18, "#ffffff", "left", Draw.Display, "700");
                    end = x + pen.MeasureText($"{talkKey}   {l.Label}");
                }
                else
                {
                    Draw.Txt(pen, l.Label, x + indent, y, 16, "rgba(255,255,255,.78)", "left", Draw.Display);
                    end = x + indent + pen.MeasureText(l.Label);
                }
                if (l.Fresh) Draw.Txt(pen, "NEW", end + 8, y, 13, "#ffd34d", "left", Draw.Display, "700");
            }
            if (n > 1) Draw.Txt(pen, "Scroll to pick", x + indent, y0 + n * rowH, 16, "rgba(255,255,255,.8)", "left", Draw.Display);
        }
    }
}
