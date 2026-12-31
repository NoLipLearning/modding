using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// One thing the officer can say or radio, as the rules have it now.
    public sealed class WheelLine
    {
        public string Id, Label, Text;
        /// It can be said now; it was said and answered already.
        public bool On, Said;
        public static WheelLine[] Read(Json all) => all.Items.Select(l => new WheelLine
        {
            Id = l["id"].Text, Label = l["label"].Text, Text = l["text"].Text, On = l["on"].IsTrue, Said = l["said"].IsTrue,
        }).ToArray();
    }
    /// What the wheel can hold right now (packages/unity/bridge/front/wheel.ts).
    public sealed class WheelFacts
    {
        /// Between calls: the radio is the whole wheel.
        public bool Patrol;
        public WheelLine[] Orders, Story, Talk, Restrain, Radio;
        public static WheelFacts Read(Json f) => new WheelFacts
        {
            Patrol = f["patrol"].IsTrue, Orders = WheelLine.Read(f["orders"]), Story = WheelLine.Read(f["story"]), Talk = WheelLine.Read(f["talk"]),
            Restrain = WheelLine.Read(f["restrain"]), Radio = WheelLine.Read(f["radio"]),
        };
    }

    /// A piece of the wheel: a line to say, or another page of it.
    public sealed class WheelSlice
    {
        public string Label;
        public bool Enabled;
        /// The page it opens, else null.
        public string Page;
        /// The line it says, else null.
        public WheelLine Line;
    }

    /// The round menu of orders (packages/client/src/hud/wheel.ts): which page is open, the cursor, and how long it has rested on a
    /// page. Pages are `top`, `talk`, `restrain` and `radio`.
    public sealed class Wheel
    {
        public const double Radius = 210;
        const double Inner = 62, Dwell = 0.35;
        /// How long the wheel remembers its last page (ms).
        const double RememberMs = 15000;
        /// A page holds what the number keys can reach (1-9), Back included.
        const int PageSlices = 9;

        /// The pieces of one page, clockwise from the top.
        public static List<WheelSlice> Slices(WheelFacts w, string page)
        {
            WheelSlice Say(WheelLine l) => new WheelSlice { Label = l.Label, Enabled = l.On, Line = l };
            WheelSlice Turn(string to, string label) => new WheelSlice { Label = label, Enabled = true, Page = to };
            // Between calls there is nobody to order about: the whole wheel is what the radio can still get you.
            if (w.Patrol) return w.Radio.Select(Say).ToList();
            var back = Turn("top", "‹ Back");
            // The suspect's own questions first (the open ones, newest leads first), then the fixed lines.
            if (page == "talk") return w.Story.Take(Math.Max(0, PageSlices - 1 - w.Talk.Length)).Concat(w.Talk).Select(Say).Append(back).ToList();
            if (page == "restrain") return w.Restrain.Select(Say).Append(back).ToList();
            if (page == "radio") return w.Radio.Select(Say).Append(back).ToList();
            return w.Orders.Select(Say).Append(Turn("talk", "Talk ›")).Append(Turn("restrain", "Restrain ›")).Append(Turn("radio", "Radio ›")).ToList();
        }

        /// Which of `n` pieces the cursor points at; null in the middle.
        public static int? Pick(int n, double x, double y)
        {
            if (n == 0 || HudRead.Hypot(x, y) < 30) return null;
            var a = (Math.Atan2(x, -y) + Math.PI * 2) % (Math.PI * 2);
            return (int)Js.Round(a / (Math.PI * 2 / n)) % n;
        }

        double cx, cy, dwell, closedAt = double.NegativeInfinity;
        /// What a tap of the talk key says while the wheel stays shut.
        public readonly Quick Quick = new Quick();
        /// The other wheel, for what hangs on the belt.
        public readonly GearWheel Gear = new GearWheel();
        public bool Open { get; private set; }
        public string Page { get; private set; } = "top";
        public int? Hover { get; private set; }
        /// The player moved the cursor or changed page; a wheel nobody touched counts as a tap when it is let go.
        public bool Touched { get; private set; }

        void Middle()
        {
            cx = cy = dwell = 0;
            Hover = null;
        }
        /// Takes a piece: a line comes back to be said, a page turns the wheel.
        string Take(WheelFacts w, int? i)
        {
            if (i == null) return null;
            var list = Slices(w, Page);
            if (i < 0 || i >= list.Count || !list[i.Value].Enabled) return null;
            var s = list[i.Value];
            if (s.Page != null)
            {
                Touched = true;
                Page = s.Page;
                Middle();
                return null;
            }
            Open = false;
            closedAt = Clock.Now;
            return s.Line.Id;
        }
        public void Show()
        {
            Open = true;
            Touched = false;
            // It is on the page it was last on, for a little while.
            if (Clock.Now - closedAt > RememberMs) Page = "top";
            Middle();
        }
        public void Close()
        {
            if (Open) closedAt = Clock.Now;
            Open = false;
        }
        public void Move(double dx, double dy)
        {
            if (dx != 0 || dy != 0) Touched = true;
            cx += dx;
            cy += dy;
            var l = HudRead.Hypot(cx, cy);
            if (l > 120) (cx, cy) = (cx / l * 120, cy / l * 120);
        }
        /// As another wheel has it, whose keys and mouse somebody else reads (PlayDisplay.cs).
        public void Stand(bool open, string page, int? hover, bool touched) => (Open, Page, Hover, Touched) = (open, page, hover, touched);
        /// Once a picture: the lines under the crosshair, the piece pointed at, and a page that opens when the cursor rests on it.
        public void Update(WheelFacts w, QuickFacts q, double dt)
        {
            Quick.Update(q, dt);
            if (!Open) return;
            var list = Slices(w, Page);
            var h = Pick(list.Count, cx, cy);
            if (h != Hover) (Hover, dwell) = (h, 0);
            if (h == null || list[h.Value].Page == null || !list[h.Value].Enabled) return;
            dwell += dt;
            if (dwell > Dwell) Take(w, h);
        }
        /// A click or a number key: takes that piece, or the one pointed at.
        public string Select(WheelFacts w, int? i = null) => Take(w, i ?? Hover);
        /// The talk key was let go: says the line pointed at, or just closes. (As in the old one, this is no closing that the page is remembered from.)
        public string Release(WheelFacts w)
        {
            var list = Slices(w, Page);
            Open = false;
            return Hover is { } h && h < list.Count && list[h].Line is { } l && list[h].Enabled ? l.Id : null;
        }

        /// The wheel in the middle of the screen.
        public static void DrawWheel(Pen pen, WheelFacts w, Wheel wheel)
        {
            const double x = Draw.W / 2, y = Draw.H / 2;
            var list = Slices(w, wheel.Page);
            var step = Math.PI * 2 / list.Count;
            pen.Save();
            pen.FillStyle = "rgba(0,0,0,.28)";
            pen.FillRect(0, 0, Draw.W, Draw.H);
            for (var i = 0; i < list.Count; i++)
            {
                var s = list[i];
                var a0 = -Math.PI / 2 + i * step - step / 2;
                var a1 = a0 + step;
                pen.BeginPath();
                pen.Arc(x, y, Radius, a0 + 0.015, a1 - 0.015);
                pen.Arc(x, y, Inner, a1 - 0.04, a0 + 0.04, true);
                pen.ClosePath();
                pen.FillStyle = !s.Enabled ? "rgba(20,20,20,.55)" : wheel.Hover == i ? "rgba(235,238,242,.92)" : s.Page != null ? "rgba(40,58,82,.78)" : "rgba(18,22,28,.78)";
                pen.Fill();
                pen.StrokeStyle = "rgba(255,255,255,.18)";
                pen.LineWidth = 1.5;
                pen.Stroke();
            }
            // The words after all the pieces, so that a long label is never cut by the piece next to it.
            for (var i = 0; i < list.Count; i++)
            {
                var s = list[i];
                var on = wheel.Hover == i;
                var mid = -Math.PI / 2 + i * step - step / 2 + step / 2;
                var r = (Radius + Inner) / 2 + 6;
                var (tx, ty) = (x + Math.Cos(mid) * r, y + Math.Sin(mid) * r);
                pen.Font = $"700 {Js.Str(Scale.Fs(19))}px {Draw.Display}";
                pen.TextAlign = "center";
                // Greyed when it cannot be said; dimmed when it has been said and answered already.
                pen.FillStyle = !s.Enabled ? "rgba(255,255,255,.35)" : on ? "#0b0d10" : s.Line != null && s.Line.Said ? "rgba(242,242,242,.6)" : "#f2f2f2";
                pen.FillText(s.Label, tx, ty + 6);
                pen.Font = $"600 {Js.Str(Scale.Fs(14))}px \"IBM Plex Mono\",monospace";
                pen.FillStyle = on ? "rgba(0,0,0,.65)" : "rgba(255,255,255,.7)";
                pen.FillText(Js.Str(i + 1), tx, ty + 6 - Scale.Fs(20));
            }
            var title = w.Patrol ? "RADIO" : wheel.Page == "top" ? "ORDERS" : wheel.Page.ToUpperInvariant();
            Draw.Txt(pen, title, x, y + 6, 17, "#ffffff", "center", Draw.Display, "700");
            pen.Restore();
        }
        /// The line that goes with it: what the piece pointed at says, or how to use the wheel.
        public static void DrawWheelTip(Pen pen, WheelFacts w, Wheel wheel, string talkKey, double capTop)
        {
            var list = Slices(w, wheel.Page);
            var line = wheel.Hover is { } h && h < list.Count ? list[h].Line : null;
            Draw.WheelTip(pen,
                line != null ? $"\"{line.Text}\""
                : w.Patrol ? $"Radio dispatch · move to pick · 1-{Js.Str(list.Count)}"
                : $"Let go of {talkKey} to say it firmly · move to pick · 1-{Js.Str(list.Count)}", Radius, capTop);
        }
    }
}
