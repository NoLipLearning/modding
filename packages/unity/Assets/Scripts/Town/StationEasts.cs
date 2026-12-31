using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.StationKit;
using static PaidLeave.Town.StationParts;

namespace PaidLeave.Town
{
    public static partial class StationEasts
    {
        /// The squad room with its four desks, the cell, the evidence and the office of a man nobody has seen.
        /// The one case with any work in it.
        internal static void Manhunt(Pen x, double w, double h)
        {
            Fill(x, w, h, 0xb98a55);
            for (var i = 0; i < 500; i++)
            {
                x.fillStyle = i % 2 != 0 ? "rgba(90,55,25,.35)" : "rgba(255,225,170,.3)";
                x.FillRect(Wob(i, 1) * w, Wob(i, 2) * h, 3, 3);
            }
            void Card(double u, double v, double cw, double ch, double a, Action<Pen, double, double> draw)
            {
                x.Save();
                x.Translate(u * w, v * h);
                x.Rotate(a);
                x.fillStyle = "rgba(40,20,5,.35)";
                x.FillRect((-cw * w) / 2 + 4, (-ch * h) / 2 + 5, cw * w, ch * h);
                x.Translate((-cw * w) / 2, (-ch * h) / 2);
                x.BeginPath();
                x.Rect(0, 0, cw * w, ch * h);
                x.Clip();
                draw(x, cw * w, ch * h);
                x.Restore();
            }
            // The lake, the links and four other places that are not here.
            Card(0.24, 0.56, 0.4, 0.6, -0.02, (c, a, b) =>
                {
                    Fill(c, a, b, 0xdfe8c8);
                    c.fillStyle = "#8fc4de";
                    c.FillRect(0, b * 0.62, a, b * 0.38);
                    c.strokeStyle = "#ffffff";
                    c.lineWidth = 7;
                    for (var i = 0; i < 4; i++)
                    {
                        c.BeginPath();
                        c.MoveTo(a * (0.1 + i * 0.25), 0);
                        c.LineTo(a * (0.18 + i * 0.24), b * 0.62);
                        c.MoveTo(0, b * (0.12 + i * 0.15));
                        c.LineTo(a, b * (0.09 + i * 0.16));
                        c.Stroke();
                    }
                    c.fillStyle = "#d02a20";
                    foreach (var (u, v) in new List<(double, double)> { (0.2, 0.75), (0.44, 0.84), (0.72, 0.72), (0.8, 0.22), (0.55, 0.9) })
                    {
                        c.BeginPath();
                        c.Arc(u * a, v * b, 8, 0, 7);
                        c.Fill();
                    }
            });
            Action<Pen, double, double> Snap(string sky, string ground, string what) => (c, a, b) =>
            {
                Fill(c, a, b, 0xffffff);
                c.fillStyle = sky;
                c.FillRect(a * 0.07, b * 0.07, a * 0.86, b * 0.4);
                c.fillStyle = ground;
                c.FillRect(a * 0.07, b * 0.45, a * 0.86, b * 0.27);
                // From behind, from far away, or both: a hat and a pair of shoulders.
                c.fillStyle = "#27304a";
                c.FillRect(a * 0.42, b * 0.42, a * 0.16, b * 0.2);
                c.FillRect(a * 0.36, b * 0.3, a * 0.28, b * 0.05);
                c.fillStyle = "#d9a57c";
                c.FillRect(a * 0.44, b * 0.34, a * 0.12, b * 0.09);
                Words(c, what, (a * 0.06, b * 0.75, a * 0.88, b * 0.2), "#22242c", HAND);
            };
            Card(0.58, 0.44, 0.15, 0.3, 0.05, Snap("#9fd8ff", "#4aa050", "HOLE 9"));
            Card(0.78, 0.4, 0.15, 0.3, -0.06, Snap("#ffd9a0", "#3a8ac0", "LAKE"));
            Card(0.63, 0.8, 0.15, 0.3, -0.04, Snap("#c8b8e8", "#e8c898", "CRUISE?"));
            Card(0.86, 0.78, 0.2, 0.28, 0.05, Paper("LAST SEEN\nMARCH", 0xc23a2a, HAND));
            Card(0.5, 0.11, 0.62, 0.16, 0.01, Paper("WHERE IS THE CHIEF", 0x22242c, HEAVY));
            // String from everywhere to everywhere.
            x.strokeStyle = "#d02a20";
            x.lineWidth = 3.5;
            var pins = new List<(double, double)> { (0.12, 0.64), (0.21, 0.7), (0.33, 0.62), (0.36, 0.33), (0.58, 0.31), (0.78, 0.27), (0.63, 0.67), (0.86, 0.66) };
            foreach (var (a, b) in new List<(double, double)> { (0, 6), (1, 5), (2, 5), (3, 4), (4, 5), (4, 6), (6, 7), (1, 6) })
            {
                x.BeginPath();
                x.MoveTo(pins[(int)a].Item1 * w, pins[(int)a].Item2 * h);
                x.LineTo(pins[(int)b].Item1 * w, pins[(int)b].Item2 * h);
                x.Stroke();
            }
        }
        internal static void Cases(Pen x, double w, double h)
        {
            Fill(x, w, h, 0xf7f6f0);
            Words(x, "CASES", (w * 0.05, h * 0.04, w * 0.45, h * 0.18), Css(NAVY));
            void Col(string t, double u, double n, string ink)
            {
                Words(x, t, (w * u, h * 0.26, w * 0.28, h * 0.13), ink, PLAIN);
                x.fillStyle = ink;
                for (var i = 0; i < n; i++)
                {
                    var (a, b) = (w * (u + 0.03) + (i % 10) * w * 0.024, h * (0.46 + Math.Floor((double)i / 10) * 0.16));
                    x.FillRect(a, b, 4, h * 0.11);
                    if (i % 5 == 4)
                    {
                        x.Save();
                        x.Translate(a - w * 0.045, b + h * 0.055);
                        x.Rotate(-0.45);
                        x.FillRect(-w * 0.055, -2, w * 0.11, 4);
                        x.Restore();
                    }
                }
            }
            Col("OPEN", 0.03, 30, "#c23a2a");
            Col("LOST", 0.36, 17, "#c98a1a");
            Col("SOLVED", 0.69, 1, "#1f7a3a");
            Words(x, "(HIM AGAIN)", (w * 0.7, h * 0.64, w * 0.27, h * 0.13), "#1f7a3a", HAND);
        }
        /// Four desks, four ways of not doing it.
        internal static void Bullpen(StationKitStation s)
        {
            StationKitStation At(double x, bool back, Action draw) => s.Put((x, 0, back ? 3.675 : 4.425), back ? Math.PI : 0, draw);
            void Plate(string t)
            {
                s.Box(DARK, (0.36, 0.08, 0.05), (0.42, 0.77, 0.3));
                s.Pic((0.42, 0.81, 0.328), (0.34, 0.07), 0, Paper(t, 0xffe9b0, PLAIN, 0x3a2416), 320);
            }
            // 1: under here somewhere is a detective.
            At(12.3, false, () =>
                {
                    Desk(s);
                    double top = 0.77;
                    foreach (var (x, z, n) in new List<(double, double, double)> { (-0.5, -0.12, 24), (-0.16, -0.18, 17), (0.2, -0.16, 21), (0.55, -0.12, 13),
                        (-0.52, 0.18, 9), (0.56, 0.12, 6) })
                        top = Math.Max(top, Stack(s, (x, 0.77, z), n, n, 0.035));
                    s.Box(0x3a6ab0, (0.05, 0.05, 0.2), (0.05, 0.78, 0.2), (0, 0.4, 0));
                    Mug(s, (-0.5, 1.02, 0.18), GOLD);
            });
            // 2: nobody has ever sat here. It gets a prize for it.
            At(14.6, false, () =>
                {
                    Desk(s);
                    Crt(s, (0, 0.77, -0.14), 0, Terminal("NEW USER", 0));
                    Keyboard(s, (0, 0.77, 0.16), 0);
                    s.Tube(0xb8653a, (0.07, 0.05, 0.09), (-0.52, 0.77, 0.08));
                    s.Ball(0x3f9a4a, 0.07, (-0.52, 0.94, 0.08), (1, 1.4, 1));
                    s.Tube(GOLD, (0.07, 0.03, 0.13), (0.55, 0.83, -0.12));
                    s.Box(DARK, (0.1, 0.06, 0.1), (0.55, 0.77, -0.12));
            });
            // 3: on a raid, though not that sort.
            At(12.3, true, () =>
                {
                    Desk(s);
                    foreach (var (x, ry) in new List<(double, double)> { (-0.45, 0.35), (0.12, 0), (0.62, -0.4) })
                        Crt(s, (x, 0.77, -0.16), ry, (c, w, h) =>
                        {
                            Fill(c, w, h, 0x241a44);
                            for (var i = 0; i < 9; i++)
                            {
                                c.fillStyle = new List<string> { "#ff4a8a", "#40e0ff", "#ffd23a" }[i % 3];
                                c.FillRect(Wob(i, 5) * w * 0.85, h * (0.3 + 0.5 * Wob(i, 6)), w * 0.1, h * 0.1);
                            }
                            Words(c, "LVL 80", (w * 0.05, h * 0.04, w * 0.5, h * 0.2), "#ffffff", PLAIN);
                    });
                    Keyboard(s, (0.05, 0.77, 0.18), 0);
                    s.Glow(0xff40a0, 1.2, new BoxGeometry(0.46, 0.008, 0.18), (0.05, 0.773, 0.18));
                    for (var i = 0; i < 5; i++)
                        s.Tube(i % 2 != 0 ? 0x40d060 : 0x30a0e0, (0.03, 0.03, 0.13), (0.52 + (i % 3) * 0.075, 0.77, 0.16 + Math.Floor((double)i / 3) * 0.09));
            });
            // 4: has been watching the donut shop since 2017.
            At(14.6, true, () =>
                {
                    Desk(s);
                    for (var i = 0; i < 4; i++)
                        s.Box(0xf09ac0, (0.44, 0.075, 0.32), (-0.46 + (Wob(i, 4) - 0.5) * 0.06, 0.77 + i * 0.077, -0.05), (0, (Wob(i, 5) - 0.5) * 0.3, 0));
                    Donuts(s, (0.1, 0.77, -0.02), 0.2, 6);
                    s.Rod(BLACK, 0.04, (0.48, 0.82, -0.2), (0.48, 0.82, 0.02), 8);
                    s.Rod(BLACK, 0.04, (0.57, 0.82, -0.2), (0.57, 0.82, 0.02), 8);
                    s.Box(BLACK, (0.1, 0.03, 0.08), (0.525, 0.81, -0.12));
                    Plate("UNDERCOVER");
                    s.Box(0x2f7a3a, (0.02, 0.4, 0.02), (0.66, 0.77, -0.2));
            });
            Chair(s, (12.3, 5.15), 3.0, 0x3a4866);
            Chair(s, (14.6, 5.15), 3.4, 0x3a4866);
            Chair(s, (12.3, 2.95), 0.1, 0xc23a6a);
            Chair(s, (14.6, 2.95), -0.3, 0x3a4866, 0xc8a878);
            Balls(s, 12.9, 5.7, 14, 0.8, 1);
            s.Tube(IRON, (0.15, 0.12, 0.3), (13.45, 0, 5.05), null, 12);
        }
        internal static void Files(StationKitStation s)
        {
            var hues = new List<double> { 0x66727e, 0x5a6a5c, 0x66727e, 0x7a6a58, 0x66727e };
            hues.ForEach((hex, i) => Cabinet(s, 11.27 + i * 0.54, 0.33, hex, i == 3 ? 0.18 : 0));
            Stack(s, (11.3, 1.28, 0.3), 9, 21);
            s.Box(0xc9a06a, (0.46, 0.3, 0.36), (11.85, 1.28, 0.3), (0, 0.1, 0));
            s.Box(0xc9a06a, (0.4, 0.26, 0.34), (11.88, 1.58, 0.3), (0, -0.2, 0));
            Plant(s, (12.9, 1.28, 0.3), false, 3);
            s.Hang((12.35, 2.15, 0.09), (1.9, 0.62), 0, Cases, STEEL, 260);
            // The water has a fish in it.
            s.Box(WHITE, (0.36, 0.95, 0.36), (14.25, 0, 0.28));
            s.Tube(0x7ac0e8, (0.15, 0.15, 0.34), (14.25, 0.97, 0.28), null, 14);
            s.Ball(0xff8a2a, 0.045, (14.22, 1.14, 0.44), (1.5, 0.9, 0.5));
            s.Box(0x4a90d0, (0.06, 0.05, 0.05), (14.17, 0.72, 0.47));
            s.Box(0xd0453a, (0.06, 0.05, 0.05), (14.33, 0.72, 0.47));
            // Copier: still going on the same job, still the same end of him.
            s.Put((10.46, 0, 7.15), H, () =>
                {
                    s.Box(BEIGE, (0.88, 0.86, 0.62), (0, 0, 0));
                    s.Box(0xc6bca4, (0.86, 0.09, 0.6), (0, 0.88, 0));
                    s.Glow(0xb0ffd0, 1.2, new BoxGeometry(0.62, 0.012, 0.012), (0, 0.872, 0.312));
                    s.Box(BLACK, (0.24, 0.05, 0.12), (0.28, 0.97, 0.2));
                    s.Box(0xb0a890, (0.3, 0.02, 0.42), (-0.56, 0.6, 0), (0, 0, 0.25));
                    for (var i = 0; i < 9; i++)
                        s.Pic((-0.62 + (Wob(i, 1) - 0.5) * 0.9, 0.014 + i * 0.003, 0.45 + Wob(i, 2) * 0.5), (0.21, 0.29), Wob(i, 3) * 6, (c, w, h) =>
                        {
                            Fill(c, w, h, 0xf6f3ea);
                            c.fillStyle = "#6a6a70";
                            foreach (var e in new List<double> { 0.34, 0.66 })
                            {
                                c.BeginPath();
                                c.Ellipse(w * e, h * 0.5, w * 0.17, h * 0.27, 0, 0, 7);
                                c.Fill();
                            }
                        }, 100, -H);
            });
        }
        /// Paper that never went anywhere. It now holds the ceiling up, and has started to win.
        internal static void Tower(StationKitStation s)
        {
            double n = 0;
            for (var c = 0; c < 3; c++)
            {
                double high = new List<double> { 5, 8, 7 }[c];
                for (var r = 0; r < high; r++)
                {
                    var (x, y) = (15.7 + c * 0.63, r * 0.385);
                    s.Box(n % 3 != 0 ? 0xc9a06a : 0xb88c58, (0.58, 0.375, 0.62), (x + (Wob(n, 1) - 0.5) * 0.08, y, 7.98 + (Wob(n, 2) - 0.5) * 0.1), (0, (Wob(n, 3) - 0.5) * 0.14, 0));
                    s.Box(0xe6d9b8, (0.6, 0.02, 0.1), (x, y + 0.36, 7.98));
                    if (n % 4 == 1)
                        Note(s, (x, y + 0.18, 7.6), (0.34, 0.15), Math.PI, new List<string> { "TO DO", "TO DO\n(OLD)", "URGENT\n2011", "LAWSUITS\nA – B", "MISC" }[(int)Math.Floor(n / 4)]);
                    n++;
                }
            }
            // The tile it lifted, and the dark above.
            s.Box(BLACK, (1.18, 0.01, 1.1), (16.6, 3.176, 7.85));
            s.Box(0xcfcabb, (1.1, 0.03, 1.0), (16.62, 3.05, 7.95), (0.05, 0, -0.1));
        }
        /// Bars, a bed, and a bird on the outside. The key is where anyone can get it.
        internal static void Cell(StationKitStation s)
        {
            StationKitStation Bar(double x, double z) => s.Rod(0x5a6470, 0.018, (x, 0, z), (x, 2.62, z), 5);
            for (double z = 0.15; z < 2.85; z += 0.13)
                Bar(17, z);
            for (double x = 17; x < 17.31; x += 0.13)
                Bar(x, 2.9);
            for (double x = 18.25; x < 19.98; x += 0.13)
                Bar(x, 2.9);
            foreach (var y in new List<double> { 0.03, 1.05, 2.6 })
            {
                s.Box(0x4a5460, (0.05, 0.05, 2.9), (17, y, 1.45));
                if (y != 1.05 && y != 0.03)
                    s.Box(0x4a5460, (3, 0.05, 0.05), (18.5, y, 2.9));
                s.Box(0x4a5460, (1.75, 0.05, 0.05), (19.12, y, 2.9));
            }
            // The gate, wide open, tied there with a tie.
            s.Put((18.25, 0, 2.93), -0.12, () =>
                {
                    for (var i = 0; i < 8; i++)
                        s.Rod(0x6a7682, 0.018, (0.05 + i * 0.12, 0.06, 0.07), (0.05 + i * 0.12, 2.5, 0.07), 6);
                    foreach (var y in new List<double> { 0.06, 1.05, 2.46 })
                        s.Box(0x6a7682, (0.92, 0.05, 0.05), (0.47, y, 0.07));
                    s.Box(0xc23a2a, (0.06, 0.4, 0.03), (0.55, 0.8, 0.12), (0, 0, 0.1));
            });
            // Bed: made, with a mint on it.
            s.Box(0x4a5460, (0.9, 0.3, 2.0), (19.46, 0, 1.1));
            s.Box(WHITE, (0.88, 0.16, 1.98), (19.46, 0.3, 1.1));
            s.Box(0x7a4a9a, (0.9, 0.04, 1.35), (19.46, 0.45, 1.42));
            s.Box(WHITE, (0.6, 0.12, 0.36), (19.46, 0.46, 0.36));
            s.Box(0x3f9a6a, (0.06, 0.02, 0.06), (19.46, 0.585, 0.36));
            s.Box(WHITE, (0.4, 0.62, 0.2), (17.42, 0.2, 0.16));
            s.Tube(WHITE, (0.2, 0.13, 0.42), (17.42, 0, 0.45), null, 12);
            s.Tube(0xd8d8d4, (0.21, 0.21, 0.04), (17.42, 0.42, 0.45), null, 12);
            // Marks for the days, which gave up counting; a very small framed picture of outside.
            s.Pic((18.3, 1.75, 0.066), (1.1, 0.5), 0, (x, w, h) =>
                {
                    Fill(x, w, h, 0xc4cfc2);
                    x.fillStyle = "#5a6660";
                    for (var i = 0; i < 22; i++)
                        x.FillRect(w * (0.03 + (i % 11) * 0.05 + Math.Floor((double)(i % 11) / 4) * 0.02), h * (0.12 + Math.Floor((double)i / 11) * 0.45), 3, h * 0.3);
                    Words(x, "NICE STAY\n★★★★★", (w * 0.62, h * 0.1, w * 0.36, h * 0.8), "#5a6660", HAND);
            });
            s.Hang((19.4, 1.7, 0.095), (0.5, 0.36), 0, (x, w, h) =>
                {
                    Fill(x, w, h, 0x8fd0f0);
                    x.fillStyle = "#5ab060";
                    x.FillRect(0, h * 0.6, w, h * 0.4);
                }, GOLD);
            // The key on its hook.
            s.Box(DARK, (0.03, 0.18, 0.16), (16.95, 1.5, 2.45));
            s.Add(GOLD, new TorusGeometry(0.05, 0.012, 5, 12), (16.9, 1.5, 2.45), (0, H, 0));
            s.Box(GOLD, (0.015, 0.2, 0.03), (16.9, 1.27, 2.45));
            s.Box(GOLD, (0.015, 0.03, 0.07), (16.9, 1.28, 2.48));
            s.Pic((16.93, 1.8, 2.45), (0.34, 0.15), -H, Paper("KEY", 0x15161a, HEAVY, 0xf2c21a), 260);
        }
        /// The room at the back of the shop, with the curtain, now with evidence in it.
        internal static void Evidence(StationKitStation s)
        {
            s.Box(0x5a4a7a, (1.4, 0.95, 0.1), (20.75, 0, 2.9));
            s.Box(OAK, (1.46, 0.05, 0.3), (20.76, 0.95, 2.9));
            s.Pic((20.76, 0.55, 2.956), (1.2, 0.42), 0, (x, w, h) =>
                {
                    Fill(x, w, h, 0x1b1d24);
                    Words(x, "MUST BE 18", (w * 0.04, h * 0.06, w * 0.92, h * 0.88), "#ff5a8a");
            });
            // A grille over the counter, bent where an arm goes through.
            for (var i = 0; i < 12; i++)
            {
                if (i < 7 || i > 8)
                    s.Rod(STEEL, 0.008, (20.12 + i * 0.123, 1.0, 2.9), (20.12 + i * 0.123, 2.5, 2.9), 4);
            }
            s.Box(STEEL, (1.42, 0.04, 0.04), (20.77, 2.5, 2.9));
            s.Box(0x5a4a7a, (2.9, 0.68, 0.1), (21.5, 2.54, 2.9));
            // The beads, on their strings.
            for (var i = 0; i < 9; i++)
                s.Add(IRON, new PlaneGeometry(0.012, 1.84), (21.56 + i * 0.142, 1.62, 2.9));
            for (var i = 0; i < 9; i++)
            {
                for (var k = 0; k < 7; k++)
                    s.Box(new List<double> { PINK, GOLD, 0x40b0c0 }[(i + k) % 3], (0.035, 0.21, 0.03), (21.56 + i * 0.142, 0.72 + k * 0.255, 2.9 + 0.02 * Math.Sin(k + i)));
            }
            void Shelf(double w)
            {
                for (var r = 0; r < 4; r++)
                    s.Box(STEEL, (w, 0.03, 0.4), (0, 0.12 + r * 0.55, 0));
                foreach (var e in new List<double> { -1, 1 })
                {
                    foreach (var z in new List<double> { -0.18, 0.18 })
                        s.Box(IRON, (0.04, 2.0, 0.04), ((e * w) / 2, 0, z));
                }
            }
            s.Put((21.5, 0, 0.28), 0, () =>
                {
                    Shelf(2.76);
                    void Bag(double x, double y, double hex, double h = 0.3)
                    {
                        s.Box(0xb08a56, (0.24, h, 0.16), (x, y, 0.02));
                        s.Box(0xd0453a, (0.24, 0.04, 0.162), (x, y + h - 0.07, 0.02));
                        s.Add(hex, new PlaneGeometry(0.12, 0.1), (x, y + 0.12, 0.102));
                    }
                    for (var i = 0; i < 7; i++)
                    {
                        if (i != 4)
                            Bag(-1.18 + i * 0.36, 0.15, new List<double> { WHITE, GOLD, PINK }[i % 3], 0.26 + 0.1 * Wob(i));
                    }
                    // Exhibit A: money. There was more of it on Monday.
                    for (var i = 0; i < 9; i++)
                    {
                        if (i < 4 || i > 6)
                        {
                            for (var k = 0; k < 3; k++)
                            {
                                s.Box(0x6aa060, (0.17, 0.05, 0.28), (-1.2 + i * 0.2, 0.7 + k * 0.052, 0));
                                s.Box(WHITE, (0.172, 0.051, 0.06), (-1.2 + i * 0.2, 0.7 + k * 0.052, 0));
                            }
                        }
                    }
                    Note(s, (-0.2, 0.78, 0.18), (0.32, 0.14), 0, "I.O.U.", 0x1f5aa0, true);
                    for (var i = 0; i < 3; i++)
                        Bag(0.62 + i * 0.27, 0.7, GOLD, 0.24);
                    // The third shelf: a traffic light, a garden gnome, a bowling ball, somebody's leg.
                    s.Box(0x2a3a2a, (0.17, 0.42, 0.14), (-1.1, 1.25, 0));
                    new List<double> { 0xff3a2a, 0xffb82a, 0x40e060 }.ForEach((hex, i) => s.Glow(hex, i == 1 ? 1.3 : 0.4, new CylinderGeometry(0.05, 0.05, 0.02, 10),
                        (-1.1, 1.59 - i * 0.125, 0.075), (H, 0, 0)));
                    s.Ball(0x2a2c5a, 0.12, (-0.7, 1.37, 0));
                    s.Tube(0x3a6ab0, (0.05, 0.11, 0.2), (-0.35, 1.25, 0));
                    s.Ball(0xe8b890, 0.06, (-0.35, 1.48, 0));
                    s.Tube(0xd0302a, (0.005, 0.07, 0.17), (-0.35, 1.51, 0));
                    s.Box(0xe0ac7c, (0.1, 0.42, 0.11), (0.05, 1.27, 0));
                    s.Box(0xe0ac7c, (0.1, 0.07, 0.22), (0.05, 1.25, 0.06));
                    for (var i = 0; i < 3; i++)
                        Bag(0.5 + i * 0.32, 1.25, PINK, 0.34);
                    s.Tube(GOLD, (0.16, 0.05, 0.26), (-0.6, 1.8, 0), (0, 0, 0.1), 12);
                    s.Box(0x7a5a3a, (0.5, 0.18, 0.3), (0.6, 1.8, 0));
            });
            // A plant that is a matter for the court and is looked after better than anything else here.
            s.Put((20.29, 0, 1.5), H, () =>
                {
                    Shelf(1.56);
                    for (var i = 0; i < 3; i++)
                        Plant(s, (-0.48 + i * 0.48, 0.7, 0), true, i * 2);
                    s.Glow(0xff60d0, 1.25, new BoxGeometry(1.3, 0.04, 0.1), (0, 1.2, 0));
                    s.Tube(0x40a0d0, (0.07, 0.08, 0.15), (0.55, 0.15, 0.05));
                    for (var i = 0; i < 3; i++)
                        s.Box(0xc9a06a, (0.42, 0.34, 0.34), (-0.5 + i * 0.48, 1.25, 0));
            });
            // The body bag was the only thing that was the right length.
            s.Put((22.61, 0, 1.36), 0, () =>
                {
                    s.Box(IRON, (0.56, 0.22, 1.68), (0, 0, 0));
                    s.Ball(0x23262e, 0.5, (0, 0.27, 0.12), (0.52, 0.2, 1.3));
                    s.Box(STEEL, (0.02, 0.012, 1.0), (0, 0.366, 0.15));
                    s.Box(WHITE, (0.42, 0.1, 0.28), (0, 0.26, -0.66), (0.15, 0, 0));
                    s.Box(0xc23a2a, (0.12, 0.14, 0.08), (0.18, 0.22, -0.86), (0, 0.3, 0));
            });
            s.Hang((22.88, 1.55, 1.5), (0.5, 0.3), -H, Paper("SHH", 0x8e2f2f, HAND), DARK);
        }
        /// Every sign of the Chief but one.
        internal static void Chief(StationKitStation s)
        {
            s.Box(0x7a3a30, (3.3, 0.014, 2.3), (20.3, 0, 6.7));
            s.Box(0x9a5a40, (3.0, 0.016, 2.0), (20.3, 0, 6.7));
            // The desk, and somebody in the chair, seen through the glass: hat, dark glasses, coat. It is a mop.
            s.Put((20.42, 0, 6.7), -H, () =>
                {
                    s.Box(DARK, (1.8, 0.7, 0.74), (0, 0, 0));
                    s.Box(0x7a4a2a, (1.9, 0.07, 0.86), (0, 0.7, 0));
                    s.Box(GOLD, (1.5, 0.03, 0.01), (0, 0.55, 0.375));
                    s.Box(BLACK, (0.5, 0.09, 0.06), (-0.1, 0.77, 0.3));
                    s.Pic((-0.1, 0.815, 0.333), (0.46, 0.075), 0, Paper("CHIEF", 0xffd45a, HEAVY, 0x1b1d24), 300);
                    Stack(s, (0.62, 0.77, 0.06), 19, 40, 0.03);
                    s.Box(0xc23a2a, (0.2, 0.08, 0.16), (-0.62, 0.77, 0.05));
                    s.Box(0xc23a2a, (0.24, 0.05, 0.05), (-0.62, 0.86, 0.05));
                    s.Box(0xe8dcc0, (0.3, 0.005, 0.2), (0.15, 0.771, -0.05));
                    s.Tube(0x40b0c0, (0.05, 0.03, 0.13), (-0.35, 0.77, -0.1));
                    s.Rod(PINK, 0.005, (-0.35, 0.8, -0.1), (-0.3, 0.98, -0.12), 4);
            });
            s.Put((21.57, 0, 6.7), -H, () =>
                {
                    s.Box(0x4a2418, (0.52, 0.1, 0.5), (0, 0.42, 0));
                    s.Box(0x4a2418, (0.52, 0.82, 0.12), (0, 0.48, -0.22));
                    foreach (var e in new List<double> { -1, 1 })
                        s.Box(0x4a2418, (0.07, 0.24, 0.4), (e * 0.27, 0.5, 0.03));
                    s.Tube(BLACK, (0.04, 0.24, 0.38), (0, 0, 0));
                    s.Rod(0xd9b46a, 0.016, (0, 0.1, 0.05), (0, 1.36, 0.02), 6);
                    s.Ball(NAVY, 0.25, (0, 0.8, 0.02), (0.95, 1.05, 0.6));
                    foreach (var e in new List<double> { -1, 1 })
                    {
                        s.Ball(NAVY, 0.12, (e * 0.2, 0.96, 0.03));
                        s.Box(GOLD, (0.11, 0.02, 0.09), (e * 0.23, 1.03, 0.03));
                        s.Tube(NAVY, (0.06, 0.05, 0.36), (e * 0.26, 0.6, 0.08), (0.25, 0, e * 0.12));
                    }
                    s.Box(GOLD, (0.06, 0.07, 0.02), (-0.1, 0.9, 0.165));
                    // The strings of the mop make a fair beard.
                    for (var i = 0; i < 16; i++)
                    {
                        double a = ((double)i / 16) * 6.28;
                        s.Rod(0xe8e0cc, 0.022, (Math.Sin(a) * 0.04, 1.38, Math.Cos(a) * 0.04), (Math.Sin(a) * 0.12, 1.09 + 0.05 * Wob(i), 0.02 + Math.Cos(a) * 0.12), 5);
                    }
                    s.Ball(0xe8e0cc, 0.12, (0, 1.26, 0.02), (1, 1.1, 1));
                    s.Box(BLACK, (0.25, 0.07, 0.02), (0, 1.235, 0.14));
                    foreach (var e in new List<double> { -1, 1 })
                        s.Box(BLACK, (0.015, 0.02, 0.15), (e * 0.125, 1.27, 0.07));
                    s.Tube(NAVY, (0.19, 0.13, 0.1), (0, 1.33, 0.01), (0.1, 0, 0), 14);
                    s.Box(BLACK, (0.22, 0.015, 0.12), (0, 1.33, 0.15), (0.25, 0, 0));
                    s.Box(GOLD, (0.05, 0.06, 0.02), (0, 1.36, 0.175));
            });
            // Bottles in a globe would be a cliché; a putting green is only what he left out.
            s.Box(0x3f9a4a, (0.5, 0.02, 2.4), (18.75, 0, 6.75));
            s.Tube(0x15161a, (0.055, 0.055, 0.004), (18.75, 0.02, 5.8), null, 12);
            s.Rod(WHITE, 0.007, (18.75, 0.02, 5.8), (18.75, 0.62, 5.8), 4);
            s.Box(0xd0302a, (0.16, 0.1, 0.01), (18.83, 0.51, 5.8));
            for (var i = 0; i < 6; i++)
                s.Ball(WHITE, 0.022, (18.6 + 0.35 * Wob(i, 1), 0.04, 6.1 + 1.4 * Wob(i, 2)));
            // Clubs, one gone from the bag; parasol and cool box; and the cases, packed.
            s.Put((22.6, 0, 8.12), 0, () =>
                {
                    s.Tube(0x2f5f8e, (0.16, 0.15, 0.9), (0, 0, 0), (0.05, 0, 0.05), 12);
                    for (var i = 0; i < 5; i++)
                    {
                        var (x, z) = (Math.Sin(i * 1.3) * 0.09, Math.Cos(i * 1.3) * 0.09);
                        s.Rod(STEEL, 0.008, (x, 0.8, z), (x * 1.6, 1.16, z * 1.6), 4);
                        s.Box(i % 2 != 0 ? STEEL : DARK, (0.09, 0.06, 0.05), (x * 1.6, 1.13, z * 1.6));
                    }
            });
            s.Put((22.58, 0, 5.3), 0, () =>
                {
                    s.Box(0x3a8ac0, (0.5, 0.32, 0.34), (0.02, 0, 0.1));
                    s.Box(WHITE, (0.52, 0.08, 0.36), (0.02, 0.32, 0.1));
                    s.Rod(WHITE, 0.018, (0.2, 0, -0.18), (0.24, 1.7, -0.2), 6);
                    s.Tube(PINK, (0.02, 0.09, 1.0), (0.235, 0.75, -0.2), (0, 0, -0.02), 8);
            });
            s.Box(0x8a4a2a, (0.62, 0.42, 0.2), (18.1, 0, 8.26));
            s.Box(GOLD, (0.62, 0.04, 0.21), (18.1, 0.18, 8.26));
            s.Box(0x2f7a8a, (0.5, 0.6, 0.22), (18.1, 0, 7.98), (0, 0.1, 0));
            s.Pic((18.1, 0.3, 7.865), (0.3, 0.16), Math.PI, Paper("MIAMI", 0xc23a2a), 300);
            // On the walls: the marlin, the man, and the calendar.
            s.Put((17.68, 2.75, 6.6), H, () =>
                {
                    s.Box(DARK, (1.5, 0.5, 0.03), (0, -0.25, 0));
                    s.Ball(0x2a5a9a, 0.2, (0, 0, 0.1), (2.6, 0.8, 0.5));
                    s.Ball(0xd0dce4, 0.18, (0.02, -0.05, 0.11), (2.5, 0.6, 0.5));
                    s.Rod(0x1f3a5a, 0.014, (0.48, 0.02, 0.1), (0.86, 0.1, 0.12), 5);
                    s.Add(0x1f4a7a, new ConeGeometry(0.17, 0.42, 4).Scale(1, 1, 0.15), (0.12, 0.27, 0.1), (0, 0, 0.5));
                    foreach (var e in new List<double> { -1, 1 })
                        s.Box(0x1f4a7a, (0.07, 0.34, 0.02), (-0.6, -0.17 + e * 0.13, 0.1), (0, 0, e * 0.7));
                    s.Ball(WHITE, 0.03, (0.38, 0.05, 0.19));
                    s.Ball(BLACK, 0.015, (0.39, 0.05, 0.215));
            });
            s.Hang((18.25, 1.95, 8.405), (0.62, 0.8), Math.PI, (x, w, h) =>
                {
                    Fill(x, w, h, 0x7a9ab8);
                    // A fine portrait, with his thumb over the lens.
                    x.fillStyle = "#27304a";
                    x.FillRect(w * 0.2, h * 0.6, w * 0.6, h * 0.4);
                    x.fillStyle = "#e0ac7c";
                    x.BeginPath();
                    x.Ellipse(w * 0.56, h * 0.38, w * 0.38, h * 0.3, 0.4, 0, 7);
                    x.Fill();
                }, GOLD);
            s.Hang((19.35, 1.85, 8.405), (0.7, 0.72), Math.PI, (x, w, h) =>
                {
                    Fill(x, w, h, 0xf6f3ea);
                    x.fillStyle = "#c23a2a";
                    x.FillRect(0, 0, w, h * 0.2);
                    Words(x, "JUNE", (0, 0, w, h * 0.2), "#ffffff");
                    for (var i = 0; i < 28; i++)
                    {
                        var (a, b) = (w * (0.05 + (i % 7) * 0.13), h * (0.25 + Math.Floor((double)i / 7) * 0.18));
                        x.fillStyle = i == 15 ? "#e05a5a" : "#8fd0a0";
                        x.FillRect(a, b, w * 0.115, h * 0.155);
                        Words(x, i == 15 ? "WORK" : "OFF", (a, b, w * 0.115, h * 0.155), "#22242c", PLAIN);
                    }
                }, DARK, 300);
            // Under the slot in his door: the post.
            for (var i = 0; i < 26; i++)
                s.Box(new List<double> { WHITE, 0xf0e2b8, WHITE, 0xf0a8a0 }[i % 4], (0.24, 0.012, 0.13),
                    (19.15 + (Wob(i, 1) - 0.5) * 0.5, 0.015 + i * 0.006, 5.2 + (Wob(i, 2) - 0.5) * 0.3), (0, Wob(i, 3) * 3, 0));
            // Welcome back, from the last time somebody thought so.
            s.Put((17.52, 2.72, 6.62), -H, () =>
                {
                    s.Pic((0, 0, 0), (2.9, 0.42), 0, (x, w, h) =>
                        {
                            Fill(x, w, h, 0xd9c79a);
                            Words(x, "WELCOME BACK, CHIEF", (w * 0.03, h * 0.06, w * 0.94, h * 0.88), "#a08a6a");
                        }, 170);
                    foreach (var (e, hex) in new List<(double, double)> { (-1.55, 0xb0706a), (-1.68, 0x7a94a0) })
                        s.Ball(hex, 0.09, (e, -0.5 + e * 0.05, 0.06), (1, 0.75, 1));
            });
            Note(s, (17.53, 1.72, 5.2), (0.26, 0.3), -H, "IN A\nMEETING", 0x22242c, true);
        }
        public static Group StationEast()
        {
            var s = new StationKitStation();
            PaintRooms(s, new List<string> { "squad", "holding", "evidence", "chief" });
            s.Own(Carpet(new List<(double, double, double, double)> { (10, 17, 0, 2.9), (10, 23, 2.9, 4.9), (10, 17.6, 4.9, 8.5) }));
            s.Box(0x7a8a82, (3, 0.012, 2.9), (18.5, 0, 1.45));
            s.Box(0x5a5068, (3, 0.012, 2.9), (21.5, 0, 1.45));
            s.Box(0x6a4a34, (5.4, 0.012, 3.6), (20.3, 0, 6.7));
            foreach (var x in new List<double> { 12.3, 14.6 })
            {
                foreach (var z in new List<double> { 1.6, 4.1, 6.6 })
                    Lamp(s, x, z, true, x > 14 && z > 6);
            }
            Lamp(s, 18.5, 1.45);
            Lamp(s, 21.4, 1.4, true, true);
            Lamp(s, 18.6, 3.9);
            Lamp(s, 21.4, 3.9);
            Lamp(s, 19.6, 6.7);
            Lamp(s, 21.9, 6.7, false);
            Bullpen(s);
            Files(s);
            Tower(s);
            Cell(s);
            Evidence(s);
            Chief(s);
            s.Hang((10.095, 1.62, 4.2), (2.7, 1.5), H, Manhunt, DARK, 330);
            Marker(s, (16.2, 0, 5.6), 7, 0.4);
            Donut(s, (16.35, 0.03, 5.75), 0x6a3a20);
            Genre(s, "NEW RELEASES", (18.4, 2.98, 3.25), 0, "HOLDING", 2.1);
            Genre(s, "CLASSICS", (21.5, 2.98, 3.25), 0, "EVIDENCE", 1.6);
            Genre(s, "FANTASY", (17.25, 2.98, 4.35), -H, "CHIEF", 1.6);
            // The way to the lot.
            s.Pic((22.93, 2.52, 3.9), (0.9, 0.22), -H, (x, w, h) =>
                {
                    Fill(x, w, h, 0x1f7a3a);
                    Words(x, "CARS (SOME)", (w * 0.04, 0, w * 0.92, h), "#ffffff");
            });
            s.Box(TEAL, (0.5, 0.012, 1.0), (22.6, 0.003, 3.9));
            return s.Build("stationEast");
        }
        /// The street side: the slot for tapes after hours, still in use, and what faces the pavement.
        public static Group StationFront()
        {
            var s = new StationKitStation(0.05, 512, 0.12);
            // After-hours returns, by the ready room's window.
            s.Put((-7.35, 0, 8.6), 0, () =>
                {
                    s.Box(0x2b2f7a, (0.62, 1.5, 0.14), (0, 0, 0));
                    s.Box(BLACK, (0.44, 0.09, 0.02), (0, 1.12, 0.07));
                    s.Box(0x2a2e38, (0.08, 0.13, 0.12), (0.1, 1.12, 0.12), (0.5, 0, 0.2));
                    s.Box(BLACK, (0.16, 0.05, 0.09), (-0.1, 1.14, 0.1), (0.2, 0.3, 0));
                    s.Pic((0, 0.86, 0.072), (0.54, 0.3), 0, (x, w, h) =>
                        {
                            Fill(x, w, h, 0x2b2f7a);
                            Words(x, "RETURNS", (w * 0.04, h * 0.04, w * 0.92, h * 0.5), "#ffd23a");
                            Words(x, "AFTER HOURS", (w * 0.08, h * 0.58, w * 0.84, h * 0.32), "#ffffff", PLAIN);
                        }, 300);
                    Note(s, (0, 0.58, 0.075), (0.4, 0.18), 0, "WEAPONS", 0xc23a2a, true);
            });
            // Striped canvas over the front windows, sun-bleached at one end.
            void Awn(double x, double w)
            {
                double n = Js.Round(w / 0.3);
                for (var i = 0; i < n; i++)
                    s.Box(i % 2 != 0 ? 0xf0e6cc : i > n - 4 ? 0x7fa8a4 : TEAL, (w / n, 0.03, 0.75), (x - w / 2 + ((i + 0.5) * w) / n, 2.72, 8.9), (0.42, 0, 0));
                for (var i = 0; i < n; i++)
                    s.Box(i % 2 != 0 ? 0xf0e6cc : i > n - 4 ? 0x7fa8a4 : TEAL, (w / n, 0.16, 0.02), (x - w / 2 + ((i + 0.5) * w) / n, 2.43, 9.24));
            }
            Awn(-5.7, 2.7);
            Awn(13.3, 3.1);
            Awn(21.4, 2.3);
            // A step at each of the ways out to the cars.
            s.Box(0xb9b6aa, (0.6, 0.025, 1.7), (-8.32, 0, 4.5));
            s.Box(0xb9b6aa, (1.0, 0.025, 1.3), (23.56, 0, 3.9));
            // What is left of the shop's colours round the outside, and a frame to every window and door.
            var walls = StationWalls().walls;
            foreach (var w in walls.Sub(0, 5))
            {
                var alongX = w.from.z == w.to.z;
                double len = alongX ? w.to.x - w.from.x : w.to.z - w.from.z;
                double @out = alongX ? 1 : w.from.x < 0 ? -1 : 1;
                void Strip(double hex, double a, double b, double y0, double y1, double deep)
                {
                    var (u, off) = ((a + b) / 2, @out * (0.06 + deep / 2));
                    if (alongX)
                        s.Box(hex, (b - a, y1 - y0, deep), (w.from.x + u, y0, w.from.z + off));
                    else
                        s.Box(hex, (deep, y1 - y0, b - a), (w.from.x + off, y0, w.from.z + u));
                }
                var doors = (w.openings ?? new List<Opening>()).Filter(o => o.kind != "window");
                double from = 0;
                foreach (var o in doors.Cat(new Opening { at = len, width = 0 }))
                {
                    Strip(0x8a5a4a, from, o.at, 0, 0.42, 0.05);
                    Strip(0x5f9a9a, from, o.at, 0.42, 0.5, 0.03);
                    Strip(0xb87a94, from, o.at, 0.5, 0.56, 0.03);
                    Strip(0xc9ac68, from, o.at, 0.56, 0.62, 0.03);
                    from = o.at + o.width;
                }
                foreach (var o in w.openings ?? new List<Opening>())
                {
                    var (a, b) = (o.at, o.at + o.width);
                    double top = o.top ?? 2.1;
                    double sill = o.sill ?? 0;
                    Strip(WHITE, a - 0.08, b + 0.08, top, top + 0.1, 0.07);
                    foreach (var e in new List<double> { a - 0.08, b })
                        Strip(WHITE, e, e + 0.08, sill, top, 0.07);
                    if (sill != 0)
                        Strip(WHITE, a - 0.12, b + 0.12, sill - 0.08, sill, 0.13);
                }
            }
            return s.Build("stationFront");
        }
    }

    public sealed class StationEastThing
    {
        public double at;
        public double width;
        public string kind;
        public double? sill;
        public double? top;
    }

    public sealed class StationEastStationFront
    {
        public double at;
        public double width;
    }

}
