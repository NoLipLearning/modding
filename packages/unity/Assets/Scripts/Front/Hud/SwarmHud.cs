using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// The drones over the data center (packages/unity/bridge/front/swarmHud.ts).
    public sealed class SwarmFacts
    {
        public sealed class Drone
        {
            public int Id, Kind;
            public Vec3 At, Speed;
            /// About to dive, or diving.
            public bool Hot;
        }
        public double T, At, N, Of, Left, Hp;
        /// `wave`, `break`, `done`, `down` ...
        public string Phase;
        public Drone[] List;
        /// Null: nothing to show.
        public static SwarmFacts Read(Json f) => f == null || !f.IsObject ? null : new SwarmFacts
        {
            T = f["t"].Number, Phase = f["phase"].Text, At = f["at"].Number, N = f["n"].Number, Of = f["of"].Number, Left = f["left"].Number, Hp = f["hp"].Number,
            List = f["list"].Items.Select(d =>
            {
                var v = d.Items.Select(n => n.Number).ToArray();
                return new Drone { Id = (int)v[0], Kind = (int)v[1], At = new Vec3(v[2], v[3], v[4]), Speed = new Vec3(v[5], v[6], v[7]), Hot = v[8] != 0 };
            }).ToArray(),
        };
    }

    /// The data center's display (packages/client/src/hud/swarmHud.ts). For the first wave a free trial of somebody's tracking software
    /// finds the drones one by one, with green triangles and a lot of numbers, and then it runs out. After that there is only how much
    /// of the building is left, how many are still coming, and an arrow at whatever is about to dive.
    public sealed class SwarmHud
    {
        public sealed class Mark
        {
            public int Id, Kind;
            public double X, Y, Dist, Speed;
            public bool Hot;
            /// Not in the picture: which way to turn (radians, 0 is right).
            public double? Edge;
        }
        public SwarmFacts Now;
        public List<Mark> Marks = new List<Mark>();

        /// As swarmHud.ts worked it out.
        public static SwarmHud Read(Json s) => new SwarmHud
        {
            Now = new SwarmFacts { T = s.Num("t"), Phase = s.Str("phase"), At = s.Num("at"), N = s.Num("n"), Of = s.Num("of"), Left = s.Num("left"), Hp = s.Num("hp"), List = Array.Empty<SwarmFacts.Drone>() },
            Marks = s["marks"].Items.Select(m => new Mark
            {
                Id = (int)m.Num("id"), Kind = (int)m.Num("kind"), X = m.Num("x"), Y = m.Num("y"), Dist = m.Num("dist"), Speed = m.Num("speed"), Hot = m.Flag("hot"), Edge = m.Maybe("edge"),
            }).ToList(),
        };

        const string Mono = "\"Share Tech Mono\",\"Consolas\",monospace", Green = "#39ff6a";
        const double W = Draw.W, H = Draw.H;
        /// The first one is found this long into the wave, and one more every `Each` (s).
        const double First = 1, Each = 0.42;
        /// How strongly the chest camera's lens bends the picture (render/bodycamPass.ts `LENS_K`).
        const double LensK = 0.34;

        /// Where the lens really puts a point: a triangle that is meant to sit on a dot in the sky has to be bent as the picture is.
        static (double x, double y) Bent((double x, double y) p, double fx)
        {
            var k = LensK * fx;
            var a = W / H;
            var (qx, qy) = ((p.x / W - 0.5) * a, p.y / H - 0.5);
            var (x, y) = (qx, qy);
            for (var i = 0; i < 5; i++)
            {
                var m = (1 + k * 0.5) / (1 + k * (x * x + y * y));
                (x, y) = (qx * m, qy * m);
            }
            return ((x / a + 0.5) * W, (y + 0.5) * H);
        }
        /// What can be seen from the camera at `eye` right now, and which way the diving ones are. `fx`: how strong the lens is (0 to 1).
        public static SwarmHud See(SwarmFacts f, Vec3 eye, double yaw, Project project, double fx)
        {
            if (f == null) return null;
            var s = new SwarmHud { Now = f };
            foreach (var d in f.List)
            {
                var (dx, dy, dz) = (d.At.X - eye.X, d.At.Y - eye.Y, d.At.Z - eye.Z);
                var ahead = -dx * Math.Sin(yaw) - dz * Math.Cos(yaw);
                var right = dx * Math.Cos(yaw) - dz * Math.Sin(yaw);
                var m = new Mark { Id = d.Id, Kind = d.Kind, Dist = HudRead.Hypot(dx, dy, dz), Speed = HudRead.Hypot(d.Speed.X, d.Speed.Y, d.Speed.Z), Hot = d.Hot };
                var at = ahead > 0.5 && project(d.At) is { } flat ? Bent(flat, fx) : ((double x, double y)?)null;
                if (at is { } p && p.x > 30 && p.x < W - 30 && p.y > 20 && p.y < H - 20) (m.X, m.Y) = p;
                else m.Edge = Math.Atan2(-ahead, right);
                s.Marks.Add(m);
            }
            return s;
        }

        static void Ink(Pen pen, string s, double x, double y, double px, string color, string align = "left")
        {
            pen.Font = $"700 {Js.Str(px)}px {Mono}";
            pen.TextAlign = align;
            pen.LineJoin = "round";
            pen.LineWidth = Math.Max(3, px / 5);
            pen.StrokeStyle = "rgba(0,0,0,.75)";
            pen.StrokeText(s, x, y);
            pen.FillStyle = color;
            pen.FillText(s, x, y);
        }
        static void Tri(Pen pen, double x, double y, double r, double turn)
        {
            pen.BeginPath();
            for (var i = 0; i < 3; i++)
            {
                var a = turn + Math.PI / 2 + i * Math.PI * 2 / 3;
                if (i == 0) pen.MoveTo(x + Math.Cos(a) * r, y + Math.Sin(a) * r);
                else pen.LineTo(x + Math.Cos(a) * r, y + Math.Sin(a) * r);
            }
            pen.ClosePath();
        }
        static double Ease(double k)
        {
            var u = 1 - Math.Max(0, Math.Min(1, k));
            return 1 - u * u * u;
        }
        static string Pad(double n, int to, char with = '0') => Js.Str(n).PadLeft(to, with);

        void Trial(Pen pen)
        {
            var s = Now;
            var t = s.T - s.At;
            var on = Ease((t - 0.25) / 0.4);
            if (on <= 0) return;
            pen.Save();
            pen.GlobalAlpha = on;
            pen.StrokeStyle = Green;
            pen.LineWidth = 2.5;
            // The frame snaps in from outside the picture.
            var (mx, my) = (150 - (1 - on) * 200, 118 - (1 - on) * 200);
            foreach (var (x, y, sx, sy) in new[] { (mx, my, 1, 1), (W - mx, my, -1, 1), (mx, H - my, 1, -1), (W - mx, H - my, -1, -1) })
            {
                pen.BeginPath();
                pen.MoveTo(x + sx * 54, y);
                pen.LineTo(x, y);
                pen.LineTo(x, y + sy * 54);
                pen.Stroke();
            }
            // One quick pass of a scan line, again and again until everything has been found.
            if (t < 5)
            {
                var y = my + t * 1.3 % 1 * (H - 2 * my);
                pen.GlobalAlpha = 0.35 * on;
                pen.FillStyle = Green;
                pen.FillRect(mx, y, W - 2 * mx, 2);
                pen.GlobalAlpha = 0.08 * on;
                pen.FillRect(mx, y - 40, W - 2 * mx, 40);
                pen.GlobalAlpha = on;
            }
            // Two rings of ticks turning against each other round the middle.
            foreach (var (r, n, dir) in new[] { (92.0, 24, 1), (106.0, 12, -1) })
                for (var i = 0; i < n; i++)
                {
                    var a = (double)i / n * Math.PI * 2 + s.T * dir * 0.9;
                    pen.GlobalAlpha = 0.3 * on;
                    pen.BeginPath();
                    pen.MoveTo(W / 2 + Math.Cos(a) * r, H / 2 + Math.Sin(a) * r);
                    pen.LineTo(W / 2 + Math.Cos(a) * (r + 7), H / 2 + Math.Sin(a) * (r + 7));
                    pen.Stroke();
                }
            pen.GlobalAlpha = on;
            Ink(pen, "SKYWARDEN PRO", mx + 14, H - my - 34, 20, Green);
            Ink(pen, $"FREE TRIAL  {Js.Str(s.Left)} LEFT", mx + 14, H - my - 12, 16, Green);
            var found = Math.Min(8, Marks.Count(m => t > First + m.Id * Each));
            if (found > 0)
            {
                pen.FillStyle = "rgba(4,20,9,.62)";
                pen.FillRect(W - mx - 182, 240, 180, found * 23 + 12);
            }
            var row = 0;
            foreach (var m in Marks)
            {
                var k = Ease((t - First - m.Id * Each) / 0.38);
                if (k <= 0) continue;
                var color = m.Hot ? "#ffef5a" : Green;
                // Its line in the list, with the numbers running.
                var y = 262 + row++ * 23;
                if (row <= 8)
                {
                    var roll = k < 1 ? Math.Floor(Math.Abs(Math.Sin(s.T * 91 + m.Id)) * 999) : Js.Round(m.Dist);
                    Ink(pen, $"{(m.Hot ? "!" : " ")}T{Pad(m.Id + 1, 2)} {Pad(roll, 3)}m {Pad(Js.Round(m.Speed * 2.24), 2)}mph", W - mx - 10, y, 16, color, "right");
                }
                if (m.Edge != null) continue;
                var size = Math.Max(20, Math.Min(62, 640 / m.Dist));
                // It comes down on the target from much bigger, turning, and settles point up.
                pen.GlobalAlpha = on * (0.35 + 0.65 * k);
                pen.StrokeStyle = color;
                pen.LineWidth = 3;
                Tri(pen, m.X, m.Y, size + (1 - k) * 190, Math.PI + (1 - k) * 2.6);
                pen.Stroke();
                if (k < 1) continue;
                pen.GlobalAlpha = on * 0.13;
                pen.FillStyle = Green;
                pen.Fill();
                pen.GlobalAlpha = on;
                Ink(pen, Js.Str(Js.Round(m.Dist)), m.X, m.Y + size * 0.5 + 20, 15, color, "center");
            }
            pen.Restore();
        }
        /// It has run out: the picture tears, and it asks for a card.
        static void Ended(Pen pen, double since)
        {
            if (since > 3) return;
            var shake = since < 0.35 ? Math.Sin(since * 170) * 16 : 0;
            pen.Save();
            pen.GlobalAlpha = Math.Min(1, (3 - since) / 0.25);
            pen.FillStyle = "rgba(6,22,10,.82)";
            pen.FillRect(W / 2 - 235 + shake, 232, 470, 92);
            pen.StrokeStyle = Green;
            pen.LineWidth = 2;
            pen.StrokeRect(W / 2 - 235 + shake, 232, 470, 92);
            Ink(pen, "YOUR FREE TRIAL HAS ENDED", W / 2 + shake, 272, 28, Green, "center");
            Ink(pen, "Upgrade to keep seeing drones", W / 2 - shake, 304, 18, "#d8ffe2", "center");
            pen.Restore();
        }
        void Status(Pen pen)
        {
            var s = Now;
            const double w = 380, x = W / 2 - 190, y = 118;
            var low = s.Hp <= 30;
            var color = low ? "#ff5a4a" : s.Hp <= 60 ? "#ffc83a" : "#e8f4ff";
            pen.FillStyle = "rgba(0,0,0,.5)";
            pen.FillRect(x - 4, y, w + 8, 14);
            pen.FillStyle = color;
            if (!low || Math.Sin(s.T * 9) > -0.4) pen.FillRect(x, y + 4, w * s.Hp / 100, 6);
            Ink(pen, $"UPTIME {Js.Str(s.Hp)}%", x, y + 34, 18, color);
            var text = s.Phase == "wave" ? $"WAVE {Js.Str(s.N)}/{Js.Str(s.Of)}   {Js.Str(s.Left)} LEFT" : s.Phase == "break" ? "STAND BY" : "";
            Ink(pen, text, x + w, y + 34, 18, "#e8f4ff", "right");
        }

        public static void DrawSwarmHud(Pen pen, SwarmHud hud)
        {
            var s = hud.Now;
            pen.Save();
            pen.TextBaseline = "alphabetic";
            if (s.Phase == "wave" && s.N == 1) hud.Trial(pen);
            if (s.Phase == "break" && s.N == 1) Ended(pen, s.T - s.At);
            if (s.N > 0 && s.Phase != "done" && s.Phase != "down" && !(s.N == 1 && s.Phase == "wave")) hud.Status(pen);
            var blink = Math.Sin(s.T * 26) > -0.3;
            foreach (var m in hud.Marks)
            {
                if (!m.Hot || !blink) continue;
                if (m.Edge is { } edge)
                {
                    // Behind you, or off to a side: which way to turn.
                    pen.FillStyle = "#ff4a3a";
                    pen.StrokeStyle = "rgba(0,0,0,.7)";
                    pen.LineWidth = 3;
                    Tri(pen, W / 2 + Math.Cos(edge) * 330, H / 2 + Math.Sin(edge) * 215, 20, edge - Math.PI / 2);
                    pen.Stroke();
                    pen.Fill();
                }
                else if (s.N > 1)
                {
                    var r = Math.Max(14, Math.Min(60, 420 / m.Dist));
                    pen.StrokeStyle = "#ff4a3a";
                    pen.LineWidth = 3;
                    pen.BeginPath();
                    pen.Arc(m.X, m.Y, r, 0, Math.PI * 2);
                    pen.Stroke();
                    if (m.Kind == 3) Ink(pen, "PACKAGE", m.X, m.Y - r - 6, 14, "#ff8a7a", "center");
                }
            }
            pen.Restore();
        }
    }
}
