using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// Room for big text (packages/client/src/hud/fit.ts). At 100 percent every part of the display has its own place and this does
    /// nothing. At 125 and 150 percent the parts would run into each other, so they are placed one by one, the most needed first: each
    /// takes the biggest text size (from the player's own down to 100 percent) at which it prints over nothing already placed. A part
    /// that fits at no size stays away.
    public static class Fit
    {
        public sealed class Part
        {
            public string Name;
            /// Lower goes first and keeps its size.
            public double Rank;
            /// Draws it at the present text size; the later ones are shorter ways, tried when the first has no room.
            public Action<Pen>[] Ways;
            /// Not words (a crosshair, a glow): always drawn as it is.
            public bool Art;
            /// Never left out, even with no free room (it is then drawn at 100 percent).
            public bool Must;
        }
        struct Rect { public double x0, y0, x1, y1; }
        /// `ink`: words. `plate`: the panels behind them, which must not cover someone else's words.
        sealed class Marks { public readonly List<Rect> ink = new List<Rect>(), plate = new List<Rect>(); }

        /// Steps between the player's size and 100 percent.
        const int Steps = 6;
        /// A part that had to shrink stays that size this long (s) before it grows back, so it does not flicker.
        const double SettleS = 1.5;
        /// Space kept between words of two parts (px).
        const double Air = 2;
        /// How far a panel's edge may reach into someone else's words: it is see-through there and hides nothing (px).
        const double Edge = 4;

        static bool Hit(Rect a, Rect b, double air) => a.x0 < b.x1 + air && b.x0 < a.x1 + air && a.y0 < b.y1 + air && b.y0 < a.y1 + air;
        static bool Any(List<Rect> a, List<Rect> b, double air)
        {
            foreach (var p in a) foreach (var q in b) if (Hit(p, q, air)) return true;
            return false;
        }
        static bool Clash(Marks a, Marks b) => Any(a.ink, b.ink, Air) || Any(a.plate, b.ink, -Edge) || Any(a.ink, b.plate, -Edge);
        /// Words of one part over each other: the labels of a full wheel.
        static bool Tangled(Marks m)
        {
            for (var i = 0; i < m.ink.Count; i++) for (var j = i + 1; j < m.ink.Count; j++) if (Hit(m.ink[i], m.ink[j], -3)) return true;
            return false;
        }
        /// Words that would end up outside the picture.
        static bool Outside(Marks m) => m.ink.Any(r => r.x0 < 0 || r.y0 < 0 || r.x1 > Draw.W || r.y1 > Draw.H);

        // A sheet nobody sees: a part is drawn there, and what it put down is looked over for words and panels.
        static Sheet draft;
        static Pen ruler;

        static Marks Sketch(Pen pen, Action<Pen> draw)
        {
            if (draft == null || draft.Book != pen.Sheet.Book) (draft, ruler) = (new Sheet(pen.Sheet.Book), new Sheet(new Book()).Pen);
            var to = draft.Pen;
            // It starts with the settings the real pen has now.
            (to.Font, to.TextAlign, to.TextBaseline) = (pen.Font, pen.TextAlign, pen.TextBaseline);
            draft.Orders.Clear();
            pen.Save();
            Scale.SetMeasuring(true);
            draw(to);
            Scale.SetMeasuring(false);
            var m = Read(pen, draft.Orders, draft.Book.List);
            pen.Restore();
            return m;
        }

        /// Where the words and the panels of some orders are. What only sets the pen goes over to the real one, as it always did:
        /// the painter then gets the very orders the old display gave.
        static Marks Read(Pen pen, List<double> o, List<string> words)
        {
            var m = new Marks();
            Rect? box = null;
            double k = 1, ox = 0, oy = 0;
            string font = pen.Font, align = pen.TextAlign, line = pen.TextBaseline;
            var past = new Stack<(double k, double x, double y, string font, string align, string line)>();
            Rect Put(double x0, double y0, double x1, double y1) => new Rect { x0 = ox + x0 * k, y0 = oy + y0 * k, x1 = ox + x1 * k, y1 = oy + y1 * k };
            void Plate(double x0, double y0, double x1, double y1)
            {
                var r = Put(x0, y0, x1, y1);
                // A dimmed or tinted whole screen is not a panel.
                if ((r.x1 - r.x0) * (r.y1 - r.y0) < Draw.W * Draw.H * 0.5) m.plate.Add(r);
            }
            for (var i = 0; i < o.Count;)
            {
                var (what, n, a) = ((Order)(int)o[i], (int)o[i + 1], i + 2);
                i = a + n;
                switch (what)
                {
                    case Order.save:
                        past.Push((k, ox, oy, font, align, line));
                        pen.Save();
                        break;
                    case Order.restore:
                        if (past.Count > 0) (k, ox, oy, font, align, line) = past.Pop();
                        pen.Restore();
                        break;
                    case Order.translate:
                        ox += o[a] * k;
                        oy += o[a + 1] * k;
                        break;
                    case Order.scale:
                        k *= o[a];
                        break;
                    case Order.arc:
                        // An open wheel's slices are a panel too: near enough three crossed boxes in the circle.
                        double x = o[a], y = o[a + 1], r = o[a + 2];
                        if (r >= 100) foreach (var (w, h) in Circle) Plate(x - r * w, y - r * h, x + r * w, y + r * h);
                        break;
                    case Order.beginPath:
                        box = null;
                        break;
                    case Order.roundRect:
                        box = new Rect { x0 = o[a], y0 = o[a + 1], x1 = o[a] + o[a + 2], y1 = o[a + 1] + o[a + 3] };
                        break;
                    case Order.fill:
                        if (box is { } b) Plate(b.x0, b.y0, b.x1, b.y1);
                        break;
                    case Order.fillRect:
                        Plate(o[a], o[a + 1], o[a] + o[a + 2], o[a + 1] + o[a + 3]);
                        break;
                    case Order.fillText:
                        var s = words[(int)o[a]];
                        if (s.Trim() == "") break;
                        ruler.Font = font;
                        ruler.Sheet.Orders.Clear();
                        var wide = ruler.MeasureText(s);
                        var size = Size(font);
                        var left = align == "center" ? o[a + 1] - wide / 2 : align == "right" ? o[a + 1] - wide : o[a + 1];
                        var foot = line == "middle" ? o[a + 2] + size * 0.35 : o[a + 2];
                        m.ink.Add(Put(left, foot - size * 0.76, left + wide, foot + size * 0.22));
                        break;
                    case Order.fillStyle: case Order.strokeStyle: case Order.globalAlpha: case Order.lineWidth: case Order.lineCap: case Order.lineJoin:
                    case Order.shadowColor: case Order.shadowBlur: case Order.shadowOffsetX: case Order.shadowOffsetY: case Order.globalCompositeOperation:
                    case Order.font: case Order.textAlign: case Order.textBaseline: case Order.filter: case Order.lineDashOffset: case Order.miterLimit:
                        if (what == Order.font) font = words[(int)o[a]];
                        if (what == Order.textAlign) align = words[(int)o[a]];
                        if (what == Order.textBaseline) line = words[(int)o[a]];
                        pen.Sheet.Orders.AddRange(o.GetRange(a - 2, n + 2));
                        break;
                }
            }
            return m;
        }
        static readonly (double w, double h)[] Circle = { (0.2, 0.98), (0.45, 0.89), (0.89, 0.45) };
        /// The size in a font's name. `Txt` and the plates only ask for whole ones.
        static double Size(string font)
        {
            var to = font.IndexOf("px", StringComparison.Ordinal);
            var from = to;
            while (from > 0 && (char.IsDigit(font[from - 1]) || font[from - 1] == '.')) from--;
            return to > from && from >= 0 ? Js.ParseFloat(font.Substring(from, to - from)) : 16;
        }

        sealed class Place { public int step; public double scale; public Action<Pen> draw; }
        struct Was { public int step; public double at; }
        /// Where each part stood last: how big, and when it last had to be that small.
        static Dictionary<string, Was> last = new Dictionary<string, Was>();

        /// The line that is being said, and whether it was up in the last picture too: nothing grows back in the middle of one. (The car's small screen
        /// went up and down beside it.)
        static string saying;
        static bool held;
        /// What is being said now, for a part that must keep its place meanwhile.
        public static string Saying => saying;

        /// The first step a part may try now: the one it had to shrink to a moment ago, else its biggest.
        static int StartAt(string name, double t) => last.TryGetValue(name, out var was) && t >= was.at && (held || t - was.at < SettleS) ? was.step : 0;

        /// One go at placing every part with sizes from step `cap` down. Null when something that must be there has no room: then the
        /// parts before it took too much, and all have to start smaller.
        static Dictionary<Part, Place> Plan(Pen pen, List<Part> order, double[] steps, int cap, double t)
        {
            var placed = new List<Marks>();
            var plan = new Dictionary<Part, Place>();
            foreach (var p in order)
            {
                var from = Math.Max(cap, StartAt(p.Name, t));
                Marks took = null;
                foreach (var draw in p.Ways)
                {
                    for (var step = from; step < steps.Length && took == null; step++)
                    {
                        Scale.SetTextScale(steps[step]);
                        var m = Sketch(pen, draw);
                        // One that runs into itself even at its smallest is no reason to make all the others small.
                        var knot = step < steps.Length - 1 && Tangled(m);
                        if (knot || Outside(m) || placed.Any(q => Clash(m, q))) continue;
                        took = m;
                        plan[p] = new Place { step = step, scale = steps[step], draw = draw };
                    }
                    if (took != null) break;
                }
                if (took != null) placed.Add(took);
                else if (p.Must)
                {
                    if (cap < steps.Length - 1) return null;
                    plan[p] = new Place { step = steps.Length - 1, scale = steps[steps.Length - 1], draw = p.Ways[p.Ways.Length - 1] };
                }
            }
            return plan;
        }

        /// Draws the parts, in the order given, sized so that none prints over another. `t`: the world's clock; `line`: what is being said.
        public static void LayOut(Pen pen, IReadOnlyList<Part> parts, double t, string line = null)
        {
            (held, saying) = (line != null && line == saying, line);
            var own = Scale.TextScale();
            if (own <= 1)
            {
                foreach (var p in parts) p.Ways[0](pen);
                return;
            }
            var steps = Enumerable.Range(0, Steps + 1).Select(i => own + (1 - own) * i / Steps).ToArray();
            var order = parts.Where(p => !p.Art).OrderBy(p => p.Rank).ToList();
            var cap = StartAt("", t);
            var plan = Plan(pen, order, steps, cap, t);
            while (plan == null) plan = Plan(pen, order, steps, ++cap, t);
            var now = new Dictionary<string, Was>();
            void Keep(string name, int step)
            {
                if (step > 0) now[name] = new Was { step = step, at = last.TryGetValue(name, out var was) && was.step == step && (held || t - was.at < SettleS) ? was.at : t };
            }
            Keep("", cap);
            foreach (var p in order) if (plan.TryGetValue(p, out var x)) Keep(p.Name, x.step);
            last = now;
            foreach (var p in parts)
            {
                plan.TryGetValue(p, out var x);
                if (x == null && !p.Art) continue;
                Scale.SetTextScale(x?.scale ?? own);
                (x?.draw ?? p.Ways[0])(pen);
            }
            Scale.SetTextScale(own);
        }
    }
}
