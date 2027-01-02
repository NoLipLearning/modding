using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// The window a page is in: the mouse, the keys, the list a field opens, and when to lay out and paint again. What a browser
    /// does around a page, for the elements of Dom.cs (bridge/ui/window.ts). Unity hands over what the player does.
    public static class PageWindow
    {
        // ---- The game behind the page (`hands` and `held` of bridge/web.ts). Keys reach it by themselves: `Doc.On("keydown", ...)`. ----
        /// Does the game hold the mouse? Then Unity hides it and keeps it in the window.
        public static Func<bool> Held = () => false;
        /// How far the mouse came.
        public static Action<double, double> GameMove = (dx, dy) => { };
        public static Action<int, bool> GameButton = (which, down) => { };
        public static Action<double> GameScroll = by => { };
        /// Another window came to the front: every key is let go.
        public static Action GameAway = () => { };
        /// The mouse got free without the game asking for it.
        public static Action GameLoose = () => { };

        /// Starts over with the page that is open now: call it after `Doc.Open`.
        public static void Open()
        {
            (picking, top, down, over) = (null, null, null, Doc.Body);
            (x, y, blink, time) = (0, 0, 0, 0);
            Painted = false;
            wasBelow = Array.Empty<double>();
            Doc.Lay = Lay;
            Css.Hover = e => e.Contains(over);
            Css.Ringed = e => Doc.Ring && Doc.Focus == e;
            Css.Within = e => e.Contains(Doc.Focus);
        }

        // ---- The list that a field opens ----
        static (El field, El list)? picking;
        static void Shut()
        {
            picking?.list.Remove();
            picking = null;
        }
        static El Row(El field, El o)
        {
            var r = new El("div") { ClassName = "pickRow", TextContent = o.TextContent };
            r.Data["value"] = o.Value;
            r.ToggleAttribute("data-off", o.Disabled);
            r.ToggleAttribute("data-on", o.Value == field.Value);
            r.On("click", () => { if (!o.Disabled) Take(field, o.Value); });
            return r;
        }
        static void Drop(El field)
        {
            var list = new El("div") { ClassName = "pickList" };
            foreach (var c in field.Children)
            {
                if (c.Tag != "optgroup")
                {
                    list.Append(Row(field, c));
                    continue;
                }
                list.Append(new El("div") { ClassName = "pickHead", TextContent = c.Label });
                foreach (var o in c.Children) list.Append(Row(field, o));
            }
            var at = field.Box;
            // Below it, or above it if there is more room.
            var high = Css.View.H / zoom;
            var under = Css.View.H / zoom - at.Y - at.H - 8;
            var up = under < 260 && at.Y > under;
            list.Style["left"] = Js.Str(at.X) + "px";
            list.Style["width"] = Js.Str(at.W) + "px";
            if (up) list.Style["bottom"] = Js.Str(high - at.Y + 2) + "px";
            else list.Style["top"] = Js.Str(at.Y + at.H + 2) + "px";
            list.Style["max-height"] = Js.Str(Math.Min(420, up ? at.Y - 8 : under)) + "px";
            Doc.Body.Append(list);
            picking = (field, list);
            Lay();
            Show(list.QuerySelector("[data-on]"));
        }
        static void Take(El field, string value)
        {
            Shut();
            if (field.Value == value) return;
            field.Value = value;
            field.Tell("input");
            field.Tell("change");
        }
        /// Another choice, `by` further on.
        static void Step(El field, int by)
        {
            var all = field.Options.Where(o => !o.Disabled).ToList();
            El To(string value) => all.Count == 0 ? null : all[Math.Max(0, Math.Min(all.Count - 1, all.FindIndex(o => o.Value == value) + by))];
            var to = To(field.Value);
            if (to == null) return;
            if (picking == null)
            {
                Take(field, to.Value);
                return;
            }
            var list = picking.Value.list;
            var next = To(list.QuerySelector("[data-on]")?.Data["value"]).Value;
            foreach (var r in list.QuerySelectorAll(".pickRow")) r.ToggleAttribute("data-on", r.Data["value"] == next);
            Lay();
            Show(list.QuerySelector("[data-on]"));
        }

        // ---- Laying out and painting ----
        static double zoom = 1;
        /// Dots of the screen for each unit of the window (`devicePixelRatio`).
        public static double Sharp { get; private set; } = 1;
        static PageBox top;
        /// The page as it was laid out last. Its boxes are used again by the next layout.
        public static PageBox Top => top;
        static void Lay()
        {
            // The game itself says how big its menus are (ui/uiScale.ts), when the window changes or the player picks.
            zoom = Js.Num(Doc.Root.Style["--ui"]);
            if (zoom == 0 || double.IsNaN(zoom)) zoom = 1;
            Layout.Dots = zoom * Sharp;
            top = Layout.Arrange(Doc.Root, Css.View.W / zoom, Css.View.H / zoom);
        }
        static El found;
        /// The box you see at this spot: the last one painted there.
        static El Under(double x, double y)
        {
            found = Doc.Body;
            if (top != null) Look(top, x, y);
            return found;
        }
        static void Look(PageBox b, double x, double y)
        {
            if (b.Text != null || b.S[Its.Visibility] == "hidden") return;
            if (Layout.Turned(b) is { } m)
            {
                // Something hangs askew: where on it would this spot be, if it hung straight?
                var (p, q, n) = (x - m.E, y - m.F, m.A * m.D - m.B * m.C);
                if (n == 0 || double.IsNaN(n)) return;
                (x, y) = ((m.D * p - m.C * q) / n, (m.A * q - m.B * p) / n);
            }
            var on = b.Marks.Count == 0 && x >= b.X && x < b.X + b.W && y >= b.Y && y < b.Y + b.H;
            foreach (var a in b.Marks) on |= x >= a.X && x < a.X + a.W && y >= a.Y && y < a.Y + a.H;
            if (on && b.El != null && b.S[Its.Pointer] != "none") found = b.El;
            if (b.S.Cuts && !on) return;
            foreach (var k in b.Kids) if (!k.S.Lifted) Look(k, x, y);
            if (Painting.Lifted(b) is { } lifted) foreach (var k in lifted) Look(k, x, y);
        }
        /// Scrolls until it can be seen.
        static void Show(El e)
        {
            for (var up = e?.Parent; up != null; up = up.Parent)
            {
                var b = Find(up);
                if (b == null || !b.S.Scrolls) continue;
                var (from, to) = (b.Y + b.B[0] + 6, b.Y + b.H - b.B[2] - 6);
                if (e.Box.Y < from) up.ScrollTop -= from - e.Box.Y;
                else if (e.Box.Y + e.Box.H > to) up.ScrollTop += Math.Min(e.Box.Y + e.Box.H - to, e.Box.Y - from);
                Doc.Changed = true;
                Lay();
            }
        }
        static PageBox Find(El e) => top == null ? null : e.Laid;

        // ---- The mouse and the keys ----
        static double x, y;
        static El over = Doc.Body, down;
        static El Typing() => Doc.Focus != null && Doc.Focus.Types ? Doc.Focus : null;
        static El Slider(El e) => e != null && e.Tag == "input" && e.Type == "range" && !e.Disabled ? e : null;
        static void Slide(El e, double to)
        {
            var (min, max, by) = (Painting.Or(e.Min, 0), Painting.Or(e.Max, 100), Painting.Or(e.Step, 1));
            var v = Js.Str(Math.Max(min, Math.Min(max, min + Js.Round((to - min) / by) * by)));
            if (e.Value == v) return;
            e.Value = v;
            e.Tell("input");
        }
        static void Drag()
        {
            var e = Slider(down);
            if (e == null) return;
            var part = (x - e.Box.X - Painting.Thumb / 2) / (e.Box.W - Painting.Thumb);
            var (min, max) = (Painting.Or(e.Min, 0), Painting.Or(e.Max, 100));
            Slide(e, min + part * (max - min));
        }
        /// Which letter the mouse is nearest to.
        static int LetterAt(El e, double x)
        {
            var b = Find(e);
            var value = e.Value;
            if (b == null) return value.Length;
            double Word(int n) => Layout.Wide(Layout.Spoken(Js.Head(value, n), b.S), b.S);
            var room = b.W - b.B[1] - b.B[3] - b.P[1] - b.P[3];
            var left = b.X + b.B[3] + b.P[3] + (b.S[Its.TextAlign] == "center" ? Math.Max(0, (room - Word(value.Length)) / 2) : 0);
            var (best, least) = (0, double.PositiveInfinity);
            for (var i = 0; i <= value.Length; i++)
            {
                var far = Math.Abs(left + Word(i) - x);
                if (far < least) (best, least) = (i, far);
            }
            return best;
        }
        static void Edit(El e, string text, int back = 0)
        {
            var most = e.GetAttribute("maxlength") is { } says ? Js.Num(says) : double.PositiveInfinity;
            var (a, b) = (Js.Head(e.Value, Math.Max(0, Painting.Caret.At - back)), Painting.From(e.Value, Painting.Caret.At));
            var put = string.Concat(text.Where(c => c >= ' ' && c != '\u007f'));
            put = Js.Head(put, (int)Math.Max(0, Math.Min(put.Length, most - a.Length - b.Length)));
            if (put == "" && back == 0) return;
            e.Value = a + put + b;
            Painting.Caret.At = a.Length + put.Length;
            Wake();
            e.Tell("input");
        }
        /// The line you type at blinks, starting with there.
        static double blink, time;
        static void Wake()
        {
            blink = time;
            Doc.Changed = true;
        }
        static void Focus(El e, bool ring)
        {
            if (Doc.Focus != e)
            {
                Doc.Focus?.Blur();
                e.Focus();
                Painting.Caret.At = e.Value.Length;
            }
            Doc.Ring = ring || Typing() != null;
            Wake();
        }
        static void Next(int by)
        {
            var all = Doc.Body.All().Where(e => e.CanFocus && Find(e) != null).ToList();
            if (all.Count == 0) return;
            var i = Doc.Focus != null ? all.IndexOf(Doc.Focus) : by > 0 ? -1 : 0;
            var to = all[(i + by + all.Count) % all.Count];
            Focus(to, true);
            Show(to);
        }
        static void Hover()
        {
            var now = Under(x, y);
            if (now == over) return;
            now.Tell("mouseover", new Happening { RelatedTarget = over });
            over = now;
            Doc.Changed = true;
            var row = now.Closest(".pickRow");
            if (row != null && !row.Disabled && picking != null) foreach (var r in picking.Value.list.QuerySelectorAll(".pickRow")) r.ToggleAttribute("data-on", r == row);
        }

        /// The name of a key's sign, as a browser gives it, from the name of the key.
        static string Sign(string code, bool shift)
        {
            foreach (var before in new[] { "Key", "Digit", "Numpad" })
                if (code.Length == before.Length + 1 && code.StartsWith(before, StringComparison.Ordinal) && code[before.Length] is var c && (c >= 'A' && c <= 'Z' || c >= '0' && c <= '9'))
                    return (shift ? c : char.ToLowerInvariant(c)).ToString();
            return code switch
            {
                "Space" => " ", "NumpadEnter" => "Enter", "Backquote" => "`", "ShiftLeft" => "Shift", "ShiftRight" => "Shift", "ControlLeft" => "Control", "ControlRight" => "Control",
                _ => code,
            };
        }
        /// Where a browser would say the mouse is: on something of the page, or on the picture behind it.
        static bool OnPage => over != Doc.Body && over != Doc.Root;

        /// What the page itself hears of the mouse, for those who draw with it (the level editor). False: somebody said not to go on.
        static bool Mouse(string type, int button = 0, double by = 0) => over.Tell(type, new Happening { Button = button, DeltaY = by, ClientX = x, ClientY = y });

        /// The least room a menu is laid out for (`ROOM` in uiScale.ts).
        const double RoomW = 1060, RoomH = 660;
        /// How many dots of the screen go into one step of the page, as a browser has it. On a Mac that is two on every sharp screen, whatever its
        /// dots per inch (Eric, Jan 2: counted from the inch it was 2.75, so his menus were over a third too large and did not fit). Never so many
        /// that a menu has less room than it needs.
        public static double Dots(double w, double h, double dpi, bool mac)
        {
            if (!(dpi > 150)) return 1;
            var dots = mac ? 2 : Math.Round(dpi / 96 * 4) / 4;
            return Math.Max(1, Math.Min(dots, Math.Min(w / RoomW, h / RoomH)));
        }
        /// How big the window is, in the units a browser counts in; `dots`: dots of the screen for each of them.
        public static void Size(double w, double h, double dots = 1)
        {
            if (Css.View.W == w && Css.View.H == h && Sharp == dots) return;
            (Css.View.W, Css.View.H, Sharp) = (w, h, dots);
            Css.Fresh();
            Doc.Send("resize");
            Doc.Changed = true;
            Clock.Settle();
        }
        /// How far the mouse came, in the units a browser tells it in, from what Unity says. That has nothing to do with how sharp the screen is or
        /// how large the window. On a Mac Unity gives a quarter of it, by design (its issue UUM-148888).
        public static (double dx, double dy) Came(double x, double y, bool mac) => mac ? (x * 4, -y * 4) : (x, -y);
        /// The mouse is there now, and came this far. While the game holds the mouse (`Held`), only the way counts.
        public static void Move(double toX, double toY, double dx = 0, double dy = 0)
        {
            if (Held()) GameMove(dx, dy);
            else
            {
                (x, y) = (toX / zoom, toY / zoom);
                if (down != null) Drag();
                Hover();
                Mouse("mousemove");
                if (dx != 0 || dy != 0) GameMove(dx, dy);
            }
            Clock.Settle();
        }
        /// A button: 0 left, 1 middle, 2 right.
        public static void Button(int which, bool pressed)
        {
            Push(which, pressed);
            Clock.Settle();
        }
        static void Push(int which, bool pressed)
        {
            if (pressed) Doc.Send("pointerdown", new Happening { Button = which });
            if (!Held())
            {
                Mouse(pressed ? "mousedown" : "mouseup", which);
                if (pressed && which == 2) Mouse("contextmenu", which);
            }
            if (Held() || down == null && !OnPage)
            {
                if (pressed)
                {
                    Shut();
                    Doc.Focus?.Blur();
                }
                GameButton(which, pressed);
                return;
            }
            if (which != 0) return;
            if (pressed)
            {
                var on = over;
                if (picking is { } p && !p.list.Contains(on))
                {
                    Shut();
                    if (p.field == on) return;
                }
                down = on;
                var f = on;
                while (f != null && !f.CanFocus) f = f.Parent;
                if (f != null) Focus(f, false);
                else Doc.Focus?.Blur();
                if (Typing() is { } t) Painting.Caret.At = LetterAt(t, x);
                else if (on.Tag == "select" && !on.Disabled) Drop(on);
                Drag();
                return;
            }
            var e = down;
            down = null;
            if (e == null || !e.IsConnected || !(e.Contains(over) || over.Contains(e))) return;
            if (Slider(e) != null) e.Tell("change");
            else e.Press();
        }
        /// The wheel; down is more than 0.
        public static void Wheel(double by)
        {
            if (Held() || Mouse("wheel", 0, by) && !Scroll(by)) GameScroll(by);
            Clock.Settle();
        }
        static bool Scroll(double by)
        {
            for (var e = over; e != null; e = e.Parent)
            {
                var b = Find(e);
                if (b == null || !b.S.Scrolls) continue;
                var was = e.ScrollTop;
                e.ScrollTop += by / zoom;
                Lay();
                if (e.ScrollTop == was) continue;
                Doc.Changed = true;
                Hover();
                return true;
            }
            return false;
        }
        /// A key by the name a browser gives it: `KeyW`, `Enter`, `Tab`. What is typed also comes through `Type`.
        public static void Key(string code, bool pressed, bool shift = false, bool ctrl = false, bool repeat = false)
        {
            Strike(code, pressed, shift, ctrl, repeat);
            Clock.Settle();
        }
        static void Strike(string code, bool pressed, bool shift, bool ctrl, bool repeat)
        {
            var key = Sign(code, shift);
            var by = key == "ArrowLeft" || key == "ArrowUp" ? -1 : key == "ArrowDown" || key == "ArrowRight" ? 1 : 0;
            if (pressed && picking is { } p)
            {
                if (key == "Escape" || key == "Tab") Shut();
                else if (key == "ArrowDown" || key == "ArrowUp") Step(p.field, by);
                else if ((key == "Enter" || key == " ") && p.list.QuerySelector("[data-on]") is { } on) Take(p.field, on.Data["value"]);
                return;
            }
            var e = Doc.Focus;
            var says = new Happening { Key = key, Code = code, Repeat = repeat, ShiftKey = shift, CtrlKey = ctrl };
            if (!(e ?? Doc.Body).Tell(pressed ? "keydown" : "keyup", says) || !pressed || Held()) return;
            // From here on: what a browser does by itself.
            if (key == "Tab")
            {
                Next(shift ? -1 : 1);
                return;
            }
            if (Typing() is { } t)
            {
                var at = Painting.Caret.At;
                if (key == "Backspace" && at != 0) Edit(t, "", 1);
                else if (key == "Delete" && at < t.Value.Length)
                {
                    Painting.Caret.At++;
                    Edit(t, "", 1);
                }
                else if (key == "ArrowLeft") Painting.Caret.At = Math.Max(0, at - 1);
                else if (key == "ArrowRight") Painting.Caret.At = Math.Min(t.Value.Length, at + 1);
                else if (key == "Home") Painting.Caret.At = 0;
                else if (key == "End") Painting.Caret.At = t.Value.Length;
                else if ((key == "v" || key == "V") && ctrl) Edit(t, Doc.Host?.Paste() ?? "");
                Wake();
                return;
            }
            if (by != 0 && e?.Tag == "select")
            {
                Step(e, by);
                return;
            }
            if (by != 0 && Slider(e) is { } s)
            {
                Slide(s, Js.Num(s.Value) + (key == "ArrowUp" ? 1 : key == "ArrowDown" ? -1 : by) * Painting.Or(s.Step, 1));
                return;
            }
            if (key != "Enter" && key != " ") return;
            if (e?.Tag == "select") Drop(e);
            else e?.Click();
        }
        /// What was typed, as text.
        public static void Type(string text)
        {
            if (Typing() is { } t && !Held()) Edit(t, text);
            Clock.Settle();
        }
        /// Another window came to the front.
        public static void Away()
        {
            GameAway();
            Clock.Settle();
        }
        /// The mouse got free without the game asking for it.
        public static void Loose()
        {
            GameLoose();
            Clock.Settle();
        }
        /// Which arrow the mouse should be: `pointer` over something to press, `text` over a field.
        public static string Cursor => over.Types ? "text" : over.Closest("button, a, summary, select, label, .pickRow") != null ? "pointer" : "default";
        /// Something of the page is on the screen, over the game's own picture.
        public static bool Painted { get; private set; }
        /// For the check: what the style sheet asked for that nobody here can do.
        public static string Missing()
        {
            Json All(IEnumerable<string> of) => Json.List(of.Select(s => (Json)s));
            return Json.Object(("layout", All(Layout.Unknown)), ("paint", All(Painting.Unpainted)), ("rules", All(Css.Skipped))).ToString();
        }
        /// For the check: where something is, in the units of the window; '' when there is none.
        public static string Where(string sel) =>
            Doc.Root.QuerySelector(sel)?.Box is { } b ? Json.List(new Json[] { b.X * zoom, b.Y * zoom, b.W * zoom, b.H * zoom }).ToString() : "";

        static double[] wasBelow = Array.Empty<double>();
        /// Once a picture, after the game had its turn; `now` in seconds. It gives nothing new to paint when nothing changed. `below` is
        /// the on-screen display: while something of the page is on the screen, both are painted on the one sheet.
        public static void Paint(double now, Sheet below)
        {
            time = now;
            var on = (now - blink) % 1.06 < 0.53;
            if (Typing() != null && on != Painting.Caret.Shown) Doc.Changed = true;
            Painting.Caret.Shown = on;
            var changed = Doc.Changed;
            if (changed)
            {
                Doc.Changed = false;
                Lay();
                Watch.LaidOut();
                Hover();
                if (Doc.Changed) Lay();
                Doc.Changed = false;
                Painted = Seen();
            }
            if (changed || !(Painted ? Painting.Same(below.Orders, wasBelow) : wasBelow.Length == 0))
            {
                wasBelow = Painted ? below.Orders.ToArray() : Array.Empty<double>();
                Painting.Draw(top, Css.View.W, Css.View.H, zoom, Sharp, Painted ? below : null);
            }
            Clock.Settle();
        }
        static bool Seen()
        {
            if (top != null) foreach (var b in top.Kids) foreach (var k in b.Kids) if (k.El != null && k.W > 0 && k.H > 0) return true;
            return false;
        }
    }
}
