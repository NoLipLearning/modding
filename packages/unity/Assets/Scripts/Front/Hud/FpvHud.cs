using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// A drone as its pilot sees it (bridge/front/fpvHud.ts).
    public sealed class FpvFacts
    {
        public sealed class Pass { public double At, D, Items; public bool Both; }
        public sealed class Caught { public int Si; public double At; public bool Up; }

        public string Phase, Why;
        public double At, Battery, Alt, Roll, Snow, Speed, Lost, Left, Every, Full, Score, Hits, Swipes, Ammo, Combo, Best;
        public bool Dead, Apart;
        public Pass Close;
        /// The runners under a net, or null when it never happened.
        public List<Caught> Netted;

        public static FpvFacts Read(Json j)
        {
            if (!HudRead.Has(j)) return null;
            var (close, netted) = (j["close"], j["netted"]);
            return new FpvFacts
            {
                Phase = j.Str("phase"), Why = j.Str("why"), At = j.Num("at"), Battery = j.Num("battery"), Alt = j.Num("alt"), Roll = j.Num("roll"),
                Snow = j.Num("snow"), Speed = j.Num("speed"), Lost = j.Num("lost"), Left = j.Num("left"), Every = j.Num("every"), Full = j.Num("full"),
                Score = j.Num("score"), Hits = j.Num("caught"), Swipes = j.Num("swipes"), Ammo = j.Num("ammo"), Combo = j.Num("combo"), Best = j.Num("best"),
                Dead = j.Flag("dead"), Apart = j.Flag("apart"),
                Close = !HudRead.Has(close) ? null : new Pass { At = close.Num("at"), D = close.Num("d"), Items = close.Num("items"), Both = close.Flag("both") },
                Netted = !HudRead.Has(netted) ? null : netted.Items.Select(n => new Caught { Si = (int)n.Num("si"), At = n.Num("at"), Up = n.Flag("up") }).ToList(),
            };
        }
    }

    /// Somebody the drone can see: who it is and what they still carry, or an arrow when they are out of the picture.
    public sealed class FpvMark
    {
        public string Name;
        public double Bag, X, Y, Dist;
        /// Which way to turn, -1 or 1: they are not in the picture. 0: they are.
        public int Edge;
        public bool Netted;
    }
    /// Another officer's drone in the picture.
    public sealed class FpvMate { public string Name; public double X, Y; }
    /// What the help on the screen needs to know that is not in the picture itself.
    public sealed class FpvHelp
    {
        public IReadOnlyList<FpvMark> Marks = Array.Empty<FpvMark>();
        public IReadOnlyList<FpvMate> Mates = Array.Empty<FpvMate>();
        /// The two runners.
        public string One, Two;
        /// The keys: up, and forward.
        public string Up, Go;
        public string Title, Sub;
        internal string Name(int i) => i == 0 ? One : i == 1 ? Two : null;
    }

    /// What the pilot sees over the drone's picture (packages/client/src/hud/fpvHud.ts).
    public static class FpvHud
    {
        // From the rules (packages/sim/src/fpv.ts).
        const double BatteryS = 110, OpenSkip = 1.5, Price = 4200, SkipAfter = 4;
        const double W = Draw.W, H = Draw.H;
        const string Mono = "\"Share Tech Mono\",\"Consolas\",monospace";
        const string Yellow = "#ffd23f", Blue = "#8fe3ff", Green = "#9dff8a", Red = "#ff5a48", Pink = "#ff7a5c";

        /// White letters with a hard black edge, as the chip on a real one burns them into the picture.
        static void Osd(Pen pen, string text, double x, double y, double px = 24, string align = "left", string ink = "#fff")
        {
            pen.Font = $"700 {Js.Str(px)}px {Mono}";
            pen.TextAlign = align;
            pen.LineWidth = px / 5;
            pen.LineJoin = "round";
            pen.StrokeStyle = "rgba(0,0,0,.85)";
            pen.StrokeText(text, x, y);
            pen.FillStyle = ink;
            pen.FillText(text, x, y);
        }
        static double Hash(double n)
        {
            var v = Math.Sin(n * 127.1) * 43758.5453;
            return v - Math.Floor(v);
        }

        /// Analog video breaking up: bars that slide sideways and specks. `amt` 0 to 1.
        static void Snow(Pen pen, double t, double amt)
        {
            if (amt < 0.02) return;
            var seed = Math.Floor(t * 24);
            // Weak signal tears single lines; none at all is a grey storm.
            for (var i = 0; i < amt * 34; i++)
            {
                var y = Hash(seed + i * 3.1) * H;
                var h = 1 + Hash(seed + i * 5.7) * (4 + amt * 16);
                var v = Js.Str(Math.Floor(120 + Hash(seed + i) * 135));
                pen.FillStyle = $"rgba({v},{v},{v},{Js.Str(0.12 + amt * 0.4 * Hash(i + seed * 2))})";
                pen.FillRect(0, y, pen.Sheet.Width, h);
            }
            for (var i = 0; i < amt * 700; i++)
            {
                var v = Hash(seed * 1.3 + i) > 0.5 ? "255" : "20";
                pen.FillStyle = $"rgba({v},{v},{v},{Js.Str(0.25 + amt * 0.45)})";
                pen.FillRect(Hash(seed + i * 1.7) * W, Hash(seed + i * 2.9) * H, 3 + Hash(i) * 14, 2);
            }
        }

        static readonly (double w, string ink)[] Cross = { (5, "rgba(0,0,0,.6)"), (2, "#fff") }, Mesh = { (5, "rgba(0,0,0,.7)"), (2, "#fff") };

        /// Battery, height, speed, a level line, nets, points, and what the department has spent. `play`: it is live, so the keys are explained too.
        public static void DrawFpvHud(Pen pen, FpvFacts f, double t, bool play, FpvHelp help = null, double floor = H)
        {
            if (f.Phase == "open")
            {
                DrawOpening(pen, t - f.At, help);
                return;
            }
            pen.Save();
            // Goggles: dark round corners.
            var g = pen.CreateRadialGradient(W / 2, H / 2, H * 0.52, W / 2, H / 2, H * 1.02);
            g.AddColorStop(0, "rgba(0,0,0,0)");
            g.AddColorStop(1, "rgba(0,0,0,.72)");
            pen.FillStyle = g;
            pen.FillRect(0, 0, W, H);
            Snow(pen, t, f.Dead ? 1 : f.Snow);
            var auto = f.Phase == "tour";
            var fly = f.Phase == "fly";
            var left = Math.Ceiling(f.Battery * BatteryS);
            var low = f.Battery < 0.2 && !auto;
            // The video has the department's name in that corner already.
            if (play) Osd(pen, "PAID LEAVE PD AIR UNIT", 48, 58, 22);
            Osd(pen, auto ? "AUTOPILOT" : fly ? "MANUAL" : f.Battery > 0 ? "HOLDING" : "LANDED, SORT OF", 48, 86, 22, "left", auto ? Yellow : "#fff");
            Osd(pen, $"SPENT TODAY ${((f.Lost + 1) * Price).ToString("#,##0", CultureInfo.InvariantCulture)}", W - 48, 58, 22, "right");
            Osd(pen, $"DRONES LOST {Js.Str(f.Lost)}", W - 48, 86, 22, "right", f.Lost != 0 ? Pink : "#fff");
            if (f.Dead)
            {
                Osd(pen, "NO SIGNAL", W / 2, H / 2, 54, "center");
                pen.Restore();
                return;
            }
            // The level line, tilting against the picture, and the cross in the middle.
            pen.Save();
            pen.Translate(W / 2, H / 2);
            foreach (var (w, ink) in Cross)
            {
                pen.StrokeStyle = ink;
                pen.LineWidth = w;
                pen.BeginPath();
                pen.MoveTo(-9, 0);
                pen.LineTo(9, 0);
                pen.MoveTo(0, -9);
                pen.LineTo(0, 9);
                pen.Stroke();
                pen.Save();
                pen.Rotate(f.Roll);
                pen.BeginPath();
                for (var s = -1; s <= 1; s += 2)
                {
                    pen.MoveTo(s * 70, 0);
                    pen.LineTo(s * 150, 0);
                    pen.LineTo(s * 150, 10);
                }
                pen.Stroke();
                pen.Restore();
            }
            pen.Restore();
            // In the video all of it stays above the player's buttons (`floor`).
            var low1 = Math.Min(H - 64, floor - 20);
            Osd(pen, $"BATTERY {Js.Str(Math.Floor(left / 60))}:{Js.Str(left % 60).PadLeft(2, '0')}", 48, low1 - 30, 26, "left", low ? Red : "#fff");
            pen.FillStyle = "rgba(0,0,0,.6)";
            pen.FillRect(46, low1 - 18, 168, 18);
            pen.FillStyle = low ? Red : "#e8f4e4";
            pen.FillRect(49, low1 - 15, 162 * f.Battery, 12);
            if (low && Math.Floor(t * 3) % 2 != 0) Osd(pen, "HURRY UP", 230, low1 - 2, 22, "left", Red);
            Osd(pen, $"ALT {Js.Fixed(f.Alt, 1)}M", W - 48, low1 - 30, 24, "right");
            Osd(pen, $"{Js.Str(Js.Round(f.Speed * 2.237))} MPH", W - 48, low1, 24, "right");
            if (!auto)
            {
                Osd(pen, $"{Js.Str(f.Score)} PTS", W - 48, 118, 28, "right", Yellow);
                // Not over the first "your turn".
                var clear = t - f.At > 2;
                if (fly && play && help != null)
                {
                    foreach (var m in help.Mates) Osd(pen, m.Name, m.X, m.Y, 16, "center", "#9fd4ff");
                    foreach (var m in help.Marks) if (clear || m.Edge != 0) Mark(pen, m, f.Full, t);
                }
                if (fly)
                {
                    Goal(pen, f, play ? NextStep(f, t, help) : "", JustNow(f, t));
                    // Nets loaded, drawn as little squares of mesh.
                    for (var i = 0; i < 4; i++)
                    {
                        double x = 48 + i * 42, y = low1 - 104;
                        pen.GlobalAlpha = i < f.Ammo ? 1 : 0.25;
                        foreach (var (w, ink) in Mesh)
                        {
                            pen.StrokeStyle = ink;
                            pen.LineWidth = w;
                            pen.BeginPath();
                            for (var k = 0; k <= 3; k++)
                            {
                                pen.MoveTo(x + k * 10, y);
                                pen.LineTo(x + k * 10, y + 30);
                                pen.MoveTo(x, y + k * 10);
                                pen.LineTo(x + 30, y + k * 10);
                            }
                            pen.Stroke();
                        }
                    }
                    pen.GlobalAlpha = 1;
                    var load = f.Every - f.Swipes % f.Every;
                    if (play) Osd(pen, f.Ammo != 0 ? "NETS: LEFT CLICK" : $"NEXT NET IN {Js.Str(load)} CLOSE {(load == 1 ? "PASS" : "PASSES")}", 48, low1 - 118, 18, "left", Yellow);
                }
                if (f.Phase == "fall") Result(pen, f, t - f.At, play);
            }
            if (play && auto)
            {
                Goal(pen, f, "WATCH HOW IT IS DONE. YOU FLY NEXT.", null);
                if (t - f.At > SkipAfter + 0.5) Osd(pen, "CLICK TO TAKE OVER NOW", W / 2, H - 150, 20, "center", Yellow);
            }
            pen.Restore();
        }

        sealed class Fresh { public string text, ink; public double items, age; }
        /// What just happened: a close pass or a net that landed, for a second and a half.
        static Fresh JustNow(FpvFacts f, double t)
        {
            var net = -9.0;
            if (f.Netted != null) foreach (var n in f.Netted) net = Math.Max(net, n.At);
            if (f.Netted != null && t - net < 1.6)
                return new Fresh { text = f.Netted.Count > 1 ? "NETTED BOTH OF THEM!" : "NETTED!  +250", ink = Blue, age = t - net };
            var c = f.Close;
            var age = c != null ? t - c.At : 9;
            if (c == null || age >= 1.4) return null;
            var word = c.Both ? "BOTH OF THEM" : c.D < 0.6 ? "WAY TOO CLOSE" : c.D < 1.1 ? "TOO CLOSE" : "CLOSE";
            var streak = f.Combo > 1 ? $"  X{Js.Str(Math.Min(5, f.Combo))}" : "";
            var fell = c.Items != 0 ? $":  {Js.Str(c.Items)} {(c.Items == 1 ? "THING" : "THINGS")} DROPPED" : "";
            return new Fresh { text = word + streak + fell, ink = Green, items = c.Items, age = age };
        }

        /// What the player is after, always in the same place: the task, how far along it is, and the next thing to do.
        static void Goal(Pen pen, FpvFacts f, string next, Fresh now)
        {
            var all = f.Full * 2;
            var done = all - f.Left;
            const double w = 600, x = W / 2 - 300, y = 114;
            pen.FillStyle = "rgba(0,0,0,.45)";
            pen.FillRect(x - 14, y - 2, w + 28, next != "" || now != null ? 112 : 80);
            Osd(pen, "GOAL: MAKE THEM DROP WHAT THEY STOLE", W / 2, y + 26, 26, "center");
            var step = w / all;
            for (var i = 0; i < all; i++)
            {
                // What fell out just now flashes white.
                var fresh = now != null && i < done && i >= done - now.items && now.age < 0.5;
                pen.FillStyle = fresh ? "#fff" : i < done ? Green : "rgba(255,255,255,.22)";
                pen.FillRect(x + i * step + 2, y + 38, step - 4, 14);
            }
            Osd(pen, $"{Js.Str(done)} OF {Js.Str(all)} DROPPED", x, y + 74, 18, "left", Green);
            Osd(pen, "OR NET THEM BOTH", x + w, y + 74, 18, "right", Blue);
            // How the last pass went takes the place of the next step for a moment: never the two over each other.
            if (now != null) Osd(pen, now.text, W / 2, y + 103, 25 + 7 * Math.Max(0, 1 - now.age * 6), "center", now.ink);
            else if (next != "") Osd(pen, next, W / 2, y + 101, 20, "center", Yellow);
        }

        /// One thing to do next, for whoever has never flown it.
        public static string NextStep(FpvFacts f, double t, FpvHelp help = null)
        {
            if (f.Dead || help == null) return "";
            var seen = help.Marks;
            if (f.Netted != null && f.Netted.Count > 0)
            {
                var stuck = f.Netted[0];
                var other = help.Name(1 - stuck.Si) ?? "THE OTHER ONE";
                // Still running: it is off again in a few seconds.
                if (stuck.Up) return f.Ammo != 0 ? $"QUICK! NET {other} TOO!" : "SAVE UP TWO NETS TO CATCH THEM BOTH.";
                return f.Ammo != 0 ? $"{help.Name(stuck.Si)} IS STUCK. NOW NET {other}!" : $"{help.Name(stuck.Si)} IS STUCK. FLY CLOSE PAST {other} TO LOAD A NET.";
            }
            if (f.Apart && t % 8 < 4) return "THEY SPLIT UP. TAKE ONE EACH.";
            if (seen.Count == 0) return $"CAN'T SEE THEM? {help.Up} TO GO UP AND LOOK OVER THE CARS.";
            if (seen.All(m => m.Edge != 0)) return "TURN WITH THE MOUSE. THE ARROW IS WHERE THEY ARE.";
            var near = seen.Min(m => m.Dist);
            if (f.Swipes == 0)
            {
                if (near > 9) return $"POINT AT THEM WITH THE MOUSE AND HOLD {help.Go}";
                return f.Speed < 5.5 ? "TOO SLOW. HOLD SHIFT AND SHOOT PAST THEIR HEADS." : "RIGHT OVER THEIR HEADS, CLOSE!";
            }
            if (f.Ammo != 0 && f.Hits == 0 && f.Swipes > 1 && t % 15 < 6) return "YOU HAVE A NET. AIM AT THEM AND LEFT CLICK.";
            if (near > 16) return "GET BACK IN CLOSE. HOLD SHIFT TO GO FASTER.";
            return t % 12 < 6 ? "FLY FAST AND CLOSE. EVERY PASS SHAKES THINGS OUT." : "CLOSER IS BETTER: TWO THINGS INSTEAD OF ONE.";
        }

        static void Mark(Pen pen, FpvMark m, double full, double t)
        {
            if (m.Edge != 0)
            {
                var x = W / 2 + m.Edge * (W / 2 - 60) + m.Edge * 6 * Math.Sin(t * 7);
                pen.BeginPath();
                pen.MoveTo(x + m.Edge * 26, m.Y);
                pen.LineTo(x, m.Y - 20);
                pen.LineTo(x, m.Y + 20);
                pen.ClosePath();
                pen.LineWidth = 6;
                pen.StrokeStyle = "rgba(0,0,0,.8)";
                pen.Stroke();
                pen.FillStyle = Yellow;
                pen.Fill();
                Osd(pen, m.Name, x - m.Edge * 12, m.Y + 7, 20, m.Edge > 0 ? "right" : "left", Yellow);
                return;
            }
            // Smaller further off, but never too small to read.
            var px = Math.Max(15, Math.Min(24, 150 / Math.Max(m.Dist, 1)));
            var cell = px * 0.42;
            var w = full * cell;
            Osd(pen, m.Netted ? $"{m.Name}: NETTED" : m.Name, m.X, m.Y - cell - 5, px, "center", m.Netted ? Blue : "#fff");
            pen.FillStyle = "rgba(0,0,0,.65)";
            pen.FillRect(m.X - w / 2 - 2, m.Y - cell - 1, w + 4, cell + 2);
            for (var i = 0; i < m.Bag; i++)
            {
                pen.FillStyle = Yellow;
                pen.FillRect(m.X - w / 2 + i * cell + 1, m.Y - cell + 1, cell - 2, cell - 2);
            }
        }

        /// How it went, and what to do now.
        static void Result(Pen pen, FpvFacts f, double since, bool play)
        {
            var all = f.Full * 2;
            var (head, ink) = f.Why == "netted" ? ("GOT THEM BOTH", Blue) : f.Why == "dropped" ? ("THEY DROPPED EVERYTHING", Green) : ("BATTERY DEAD", Pink);
            pen.GlobalAlpha = Math.Min(1, since * 3);
            Osd(pen, head, W / 2, 158, 52, "center", ink);
            Osd(pen, $"{Js.Str(all - f.Left)} OF {Js.Str(all)} THINGS DROPPED    BEST STREAK X{Js.Str(f.Best)}    NETTED {Js.Str(f.Hits)}", W / 2, 196, 22, "center");
            if (play && since > 1.6) Osd(pen, "GOGGLES OFF. NOW GO AND TALK TO THEM.", W / 2, 230, 22, "center", Yellow);
            pen.GlobalAlpha = 1;
        }

        static readonly Regex Stop = new Regex(@"\.\z");
        /// Before the flight: black bars like a film, and what the call is.
        static void DrawOpening(Pen pen, double s, FpvHelp help)
        {
            pen.Save();
            // The top one is deep enough for the radio's words.
            var k = Math.Min(1, s * 2.5);
            var bar = 62 * k;
            pen.FillStyle = "#000";
            pen.FillRect(0, 0, W, 92 * k);
            pen.FillRect(0, H - bar, W, bar);
            if (!string.IsNullOrEmpty(help?.Title))
            {
                pen.GlobalAlpha = Math.Min(1, Math.Min(Math.Max(0, (s - 0.4) * 3), Math.Max(0, (8 - s) * 2)));
                pen.FillStyle = "rgba(0,0,0,.55)";
                pen.FillRect(44, 104, 446, 176);
                Osd(pen, help.Title, 60, 170, 62, "left", Yellow);
                var lines = (help.Sub ?? "").Split(new[] { ". " }, StringSplitOptions.None);
                for (var i = 0; i < lines.Length; i++) Osd(pen, Stop.Replace(lines[i], ""), 62, 208 + i * 30, 23);
                pen.GlobalAlpha = 1;
            }
            if (help != null && s > OpenSkip) Osd(pen, "CLICK TO SKIP", W - 112, H - 24, 18, "right", "#c9ced6");
            // The goggles come on: the picture tears, and the next thing you see is what the drone sees.
            Snow(pen, s, Math.Max(0, (s - 11.9) * 2));
            pen.Restore();
        }

        /// How long the keys stay up: long enough to read while flying.
        const double KeysS = 24;
        /// The keys, for the first seconds of the player's own flight. `since`: seconds since they got it.
        public static void DrawFpvKeys(Pen pen, double since, string move, string up)
        {
            if (since < 0 || since > KeysS) return;
            pen.Save();
            pen.GlobalAlpha = Math.Min(1, Math.Min(since * 3, (KeysS - since) * 1.5));
            if (since < 2) Osd(pen, "YOUR TURN", W / 2, 296, 60, "center", Yellow);
            var rows = new[] { ("MOUSE", "STEER"), (move, "FLY"), ("SHIFT", "FASTER"), (up, "UP"), ("RIGHT MOUSE", "DOWN"), ("LEFT MOUSE", "SHOOT A NET") };
            const double y = H - 318;
            pen.FillStyle = "rgba(0,0,0,.45)";
            pen.FillRect(W - 356, y - 26, 312, rows.Length * 27 + 12);
            for (var i = 0; i < rows.Length; i++)
            {
                Osd(pen, rows[i].Item1, W - 204, y + i * 27, 19, "right", Yellow);
                Osd(pen, rows[i].Item2, W - 190, y + i * 27, 19);
            }
            pen.Restore();
        }
    }
}
