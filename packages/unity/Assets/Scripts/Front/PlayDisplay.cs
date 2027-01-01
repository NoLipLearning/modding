using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// The display of a call while the old rules still run: one text a picture says all there is to show (bridge/front/display.ts), and
    /// what Hud.cs puts on the sheet goes to whoever paints it. The old script finds it as `hosts.display`. No Unity types.
    public sealed class PlayDisplay
    {
        readonly Action<double[], string, bool> show;
        readonly Action<int, double[], string[], double> hang;
        readonly Book book = new Book();
        readonly Sheet sheet;
        readonly Wheel wheel = new Wheel();
        double[] orders = Array.Empty<double>();
        /// How many of the words are over already, and whether the list began anew since.
        int told;
        bool anew = true;
        /// Another number whenever the drawing is another one.
        public int Stamp { get; private set; }
        /// How long the last picture took, in thousandths of a second: reading it, and drawing it.
        public double Took { get; private set; }

        /// `show`: `HudSheet.Take`. `hang`: `MenuSheet.Below`, for while something of the page is on the screen.
        public PlayDisplay(Action<double[], string, bool> show, Action<int, double[], string[], double> hang)
        {
            (this.show, this.hang) = (show, hang);
            sheet = new Sheet(book) { Width = Front.Draw.W, Height = Front.Draw.H };
        }

        /// One picture. Gives where the radio's strip ends, or -1 without one.
        public double Draw(string picture)
        {
            var from = System.Diagnostics.Stopwatch.GetTimestamp();
            // Clocks and fading colours make new words all the time.
            var full = book.List.Count > 4000;
            if (full)
            {
                book.Empty();
                (told, anew) = (0, true);
            }
            var j = Json.Parse(picture);
            var (facts, state) = (HudFacts.Read(j["w"]), Read(j["s"]));
            Scale.SetTextScale(j["size"].Number);
            Locker.RankNow = (int)j["rank"].Number;
            sheet.Pen.ClearRect(0, 0, sheet.Width, sheet.Height);
            Hud.DrawPlayHud(sheet.Pen, facts, state);
            if (full || !Same(sheet.Orders))
            {
                orders = sheet.Orders.ToArray();
                Stamp++;
            }
            Took = (System.Diagnostics.Stopwatch.GetTimestamp() - from) * 1000.0 / System.Diagnostics.Stopwatch.Frequency;
            return Front.Draw.RadioStrip()?.Bottom ?? -1;
        }
        bool Same(List<double> now)
        {
            if (now.Count != orders.Length) return false;
            for (var i = 0; i < orders.Length; i++) if (now[i] != orders[i]) return false;
            return true;
        }
        /// The last picture onto the screen. `fresh`: somebody else painted there since, with words of their own.
        public void Show(bool fresh)
        {
            if (fresh || anew) (told, anew, fresh) = (0, false, true);
            show(orders, string.Join("\u0001", book.List.Skip(told)), fresh);
            told = book.List.Count;
        }
        /// The last picture under the page, as the picture in it with this number, painted `size` times as large.
        public void Hang(int id, double size) => hang(id, orders, book.List.ToArray(), size);

        /// Every word that is up, a line each.
        public string Reads()
        {
            var (o, all) = (orders, new List<string>());
            for (var i = 0; i < o.Length; i += 2 + (int)o[i + 1])
                if ((int)o[i] == (int)Order.fillText) all.Add(book.List[(int)o[i + 2]]);
            return string.Join("\n", all);
        }

        static int? Whole(Json j) => j is { IsNumber: true } ? (int)j.Number : (int?)null;
        /// What is up beside the world, and the parts that other files draw.
        HudState Read(Json s)
        {
            var state = HudState.Read(s);
            if (HudRead.Has(s["wheel"]))
            {
                var (w, gear, quick) = (s["wheel"], s["wheel"]["gear"], s["wheel"]["quick"]);
                (state.Wheel, state.WheelOpen, state.GearOpen) = (true, w.Flag("open"), gear.Flag("open"));
                wheel.Stand(state.WheelOpen, w.Str("page"), Whole(w["hover"]), w.Flag("touched"));
                wheel.Gear.Stand(state.GearOpen, Whole(gear["hover"]));
                var lines = QuickFacts.Read(quick["facts"]);
                wheel.Quick.Stand(lines, quick["lines"].Items.Select(l => l.Text), (int)quick.Num("sel"));
                Hud.DrawQuick = (pen, bottom, key, up, faces, left) => Quick.DrawQuick(pen, lines, wheel.Quick, bottom, key, up, faces, left);
                if (state.WheelOpen)
                {
                    var orders = WheelFacts.Read(w["facts"]);
                    Hud.DrawWheel = pen => Wheel.DrawWheel(pen, orders, wheel);
                    Hud.DrawWheelTip = (pen, key, top) => Wheel.DrawWheelTip(pen, orders, wheel, key, top);
                }
                if (state.GearOpen)
                {
                    var belt = GearFacts.Read(gear["facts"]);
                    Hud.DrawGear = (pen, key) => GearWheel.DrawGear(pen, belt, wheel.Gear, key);
                    Hud.DrawGearTip = GearWheel.DrawGearTip;
                }
            }
            if (state.Swarm)
            {
                var sky = SwarmHud.Read(s["swarm"]);
                Hud.DrawSwarmHud = pen => SwarmHud.DrawSwarmHud(pen, sky);
            }
            if (state.Hint)
            {
                var h = new Hint { Id = s["hint"].Str("id"), Key = s["hint"].Str("key"), Text = s["hint"].Str("text") };
                Hud.DrawHint = (pen, y) => Hints.DrawHint(pen, h, y);
            }
            return state;
        }
    }
}
