using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.StationKit;
using static PaidLeave.Town.StationParts;

namespace PaidLeave.Town
{
    public static partial class StationWests
    {
        /// The ready room, where every shift starts, and the public side with the front desk.
        /// Who is on, who is out, and the one who has not moved his peg.
        internal static void Board(Pen x, double w, double h)
        {
            Fill(x, w, h, 0xf7f6f0);
            Words(x, "ON SHIFT", (w * 0.05, h * 0.03, w * 0.9, h * 0.16), Css(NAVY));
            var rows = new List<List<string>> { new List<string> { "12", "YOU", "#1f7a3a" }, new List<string> { "14", "LUNCH", "#c23a2a" },
                new List<string> { "K9", "OUT BACK", "#1f5aa0" }, new List<string> { "CHIEF", "—", "#22242c" } };
            rows.ForEach((a_, i) =>
                {
                    var who = a_.At(0);
                    var what = a_.At(1);
                    var ink = a_.At(2);
                    double y = h * (0.23 + i * 0.19);
                    x.fillStyle = "#c9c7bd";
                    x.FillRect(w * 0.05, y, w * 0.9, 3);
                    Words(x, who, (w * 0.06, y + 4, w * 0.36, h * 0.17), Css(NAVY), PLAIN);
                    Words(x, what, (w * 0.46, y + 4, w * 0.48, h * 0.17), ink, HAND);
            });
        }
        /// The film that has been on this telly since the shop shut.
        internal static void Paused(Pen x, double w, double h)
        {
            Fill(x, w, h, 0x1c3f8c);
            x.fillStyle = "#e8c65a";
            x.BeginPath();
            x.Arc(w * 0.68, h * 0.42, h * 0.17, 0, 7);
            x.Fill();
            x.fillStyle = "#0d1a3c";
            x.FillRect(0, h * 0.68, w, h * 0.32);
            x.fillStyle = "rgba(255,255,255,.35)";
            x.FillRect(0, h * 0.52, w, h * 0.04);
            Words(x, "PAUSE", (w * 0.05, h * 0.05, w * 0.42, h * 0.2), "#ffffff", PLAIN);
        }
        /// A film poster nobody took down: a shape and a title.
        internal static Action<Pen, double, double> Poster(string title, double back, string ink, Action<Pen, double, double> art) => (x, w, h) =>
        {
            Fill(x, w, h, back);
            art(x, w, h);
            Words(x, title, (w * 0.06, h * 0.72, w * 0.88, h * 0.22), ink);
        };
        internal static void Disc(Pen x, string color, double u, double v, double r)
        {
            x.fillStyle = color;
            x.BeginPath();
            x.Arc(u, v, r, 0, 7);
            x.Fill();
        }
        internal static void Lockers(StationKitStation s)
        {
            var names = new List<string> { "12", "14", "K9", "9", "7", "3", "CHIEF", "LOST" };
            s.Put((-0.32, 0, 5), -H, () =>
                {
                    names.ForEach((name, i) =>
                        {
                            double x = -2.1 + i * 0.6;
                            var open = i == 1;
                            if (open)
                            {
                                // Lunch is kept here in bulk.
                                s.Box(0x2a3440, (0.58, 1.95, 0.04), (x, 0, -0.23));
                                foreach (var e in new List<double> { -1, 1 })
                                    s.Box(0x4f8a9a, (0.02, 1.95, 0.48), (x + e * 0.28, 0, 0));
                                s.Box(0x4f8a9a, (0.58, 0.03, 0.48), (x, 1.92, 0));
                                foreach (var y in new List<double> { 0.05, 0.62, 1.2 })
                                    s.Box(0x6a9aa6, (0.54, 0.02, 0.44), (x, y, 0));
                                for (var k = 0; k < 5; k++)
                                    s.Box(0xf09ac0, (0.44, 0.09, 0.32), (x + (Wob(k, 1) - 0.5) * 0.05, 0.64 + k * 0.095, 0));
                                for (var k = 0; k < 5; k++)
                                    s.Box(0xf09ac0, (0.44, 0.09, 0.32), (x, 0.07 + k * 0.095, 0));
                                s.Tube(0xf2f0e6, (0.05, 0.04, 0.2), (x - 0.12, 1.22, 0.05));
                                s.Box(0x4f8a9a, (0.56, 1.9, 0.025), (x - 0.5, 0.02, 0.36), (0, -0.75, 0));
                                return;
                            }
                            s.Box(i % 2 != 0 ? 0x4f8a9a : 0x5796a6, (0.585, 1.95, 0.48), (x, 0, 0));
                            for (var k = 0; k < 3; k++)
                                s.Box(0x2a4650, (0.3, 0.018, 0.01), (x, 1.62 + k * 0.05, 0.241));
                            s.Box(BLACK, (0.03, 0.12, 0.03), (x + 0.2, 0.95, 0.25));
                            s.Pic((x, 1.45, 0.245), (0.3, 0.13), 0, Paper(name, 0x1b1d24, PLAIN), 200);
                    });
                    // The Chief's: cobwebs of tape and one padlock too many. Lost property: a sleeve that wants out.
                    for (var k = 0; k < 3; k++)
                        s.Box(GOLD, (0.07, 0.09, 0.05), (1.62, 0.8 + k * 0.13, 0.26));
                    s.Box(0xc03a5a, (0.12, 0.5, 0.03), (2.24, 0.55, 0.26), (0, 0, 0.12));
                    s.Box(0x3a6a4a, (0.1, 0.28, 0.03), (1.98, 1.1, 0.26), (0, 0, -0.1));
                    // On top: hats, a cone, a trophy for taking part, a tuba.
                    s.Tube(0xf08030, (0.02, 0.12, 0.36), (-2.1, 1.95, 0));
                    s.Box(0xf08030, (0.3, 0.02, 0.3), (-2.1, 1.95, 0));
                    s.Box(0xb08a5a, (0.5, 0.32, 0.4), (-0.9, 1.95, 0));
                    s.Pic((-0.9, 2.11, 0.205), (0.4, 0.2), 0, Paper("XMAS", 0x8e2f2f, HAND, 0xb08a5a), 200);
                    s.Tube(GOLD, (0.09, 0.03, 0.17), (0.3, 2.08, 0));
                    s.Box(DARK, (0.14, 0.12, 0.14), (0.3, 1.96, 0));
                    s.Tube(GOLD, (0.26, 0.06, 0.4), (1.3, 1.98, 0), (0.3, 0, 0.5), 14);
            });
            // The bench in front, a boot, and the other boot.
            s.Box(OAK, (0.32, 0.05, 2.9), (-1.39, 0.4, 4.95));
            foreach (var z in new List<double> { 3.8, 6.1 })
                s.Box(IRON, (0.24, 0.4, 0.06), (-1.39, 0, z));
            StationKitStation Boot(double x, double y, double z, double ry) => s.Put((x, y, z), ry, () =>
                {
                    s.Box(BLACK, (0.1, 0.09, 0.27), (0, 0, 0.03));
                    s.Box(BLACK, (0.1, 0.2, 0.12), (0, 0.06, -0.05));
            });
            Boot(-1.4, 0.45, 4.1, 1.2);
            Boot(-1.05, 0, 5.8, 2.6);
            s.Box(0x5f7fa0, (0.24, 0.05, 0.3), (-1.4, 0.45, 5.6), (0, 0.4, 0));
        }
        /// Radios, tasers and what should hang on the outlines.
        internal static void Gear(StationKitStation s)
        {
            s.Put((-2.33, 0, 8.18), Math.PI, () =>
                {
                    s.Box(0x66727e, (3.1, 0.9, 0.46), (0, 0, 0));
                    s.Box(OAK, (3.16, 0.05, 0.52), (0, 0.9, 0));
                    for (var i = 0; i < 4; i++)
                    {
                        s.Box(0x7d8a96, (0.7, 0.36, 0.015), (-1.14 + i * 0.76, 0.48, 0.235));
                        s.Box(BLACK, (0.22, 0.025, 0.02), (-1.14 + i * 0.76, 0.66, 0.25));
                        s.Box(0x7d8a96, (0.7, 0.36, 0.015), (-1.14 + i * 0.76, 0.07, 0.235));
                    }
                    s.Box(0xb99360, (2.9, 1.15, 0.03), (0, 1.15, -0.22));
                    // Eight outlines, three things.
                    void MakeShape(double x, double y, double what, bool there)
                    {
                        var (hex, d) = there ? new List<double> { BLACK, 0.06 } : new List<double> { WHITE, 0.006 };
                        double z = -0.2 + d / 2;
                        if (what == 0)
                        {
                            s.Box(hex, (0.26, 0.08, d), (x, y, z));
                            s.Box(hex, (0.08, 0.15, d), (x + 0.08, y - 0.13, z));
                        }
                        else if (what == 1)
                        {
                            s.Box(hex, (0.12, 0.24, d), (x, y - 0.13, z));
                            s.Box(hex, (0.025, 0.14, d), (x - 0.03, y + 0.11, z));
                        }
                        else
                            s.Box(hex, (0.05, 0.42, d), (x, y - 0.2, z));
                    }
                    new List<double> { 0, 0, 0, 1, 1, 1, 2, 2 }.ForEach((what, i) => MakeShape(-1.26 + i * 0.36, 1.95, what, i == 3 || i == 6));
                    s.Box(GOLD, (0.26, 0.08, 0.06), (-0.9, 1.45, -0.17));
                    s.Box(GOLD, (0.08, 0.15, 0.06), (-0.82, 1.32, -0.17));
                    Note(s, (0.05, 1.45, -0.198), (0.7, 0.24), 0, "BORROWED", 0xc23a2a, true);
                    s.Box(0xe05a3a, (0.3, 0.13, 0.08), (0.95, 1.4, -0.16));
                    s.Box(0xe05a3a, (0.08, 0.16, 0.08), (1.03, 1.27, -0.16));
                    s.Tube(0x4ab0e0, (0.06, 0.06, 0.12), (0.88, 1.52, -0.16));
                    // Six chargers, one radio; and a rack of clipboards.
                    s.Box(BLACK, (1.0, 0.09, 0.24), (-0.85, 0.95, 0));
                    for (var i = 0; i < 6; i++)
                        s.Glow(i == 4 ? 0x40ff70 : 0xff4030, 1.2, new BoxGeometry(0.03, 0.02, 0.01), (-1.27 + i * 0.165, 0.99, 0.125));
                    s.Box(0x2a2e38, (0.09, 0.2, 0.06), (-0.61, 1.0, 0));
                    s.Rod(BLACK, 0.01, (-0.64, 1.2, 0), (-0.64, 1.36, 0));
                    Stack(s, (0.25, 0.95, 0.02), 4, 3);
                    s.Ball(NAVY, 0.14, (0.85, 0.98, 0), (1, 0.75, 1));
                    s.Box(BLACK, (0.22, 0.015, 0.13), (0.85, 0.96, 0.16));
                    s.Box(0xd9b46a, (0.26, 0.06, 0.12), (1.3, 0.95, 0.05), (0, 0.4, 0));
            });
        }
        internal static void BreakCorner(StationKitStation s)
        {
            // Couch: taped, slept on, still warm.
            s.Put((-7.49, 0, 1.55), H, () =>
                {
                    s.Box(0x7a5236, (2.1, 0.3, 0.88), (0, 0.06, 0));
                    s.Box(0x8a5f40, (2.1, 0.5, 0.24), (0, 0.34, -0.33), (-0.12, 0, 0));
                    foreach (var e in new List<double> { -1, 1 })
                    {
                        s.Box(0x8a5f40, (0.22, 0.54, 0.88), (e * 0.95, 0.06, 0));
                        s.Box(0x9a6c4a, (0.82, 0.15, 0.62), (e * 0.42, 0.35, 0.1));
                    }
                    s.Box(0xb9bdc4, (0.1, 0.155, 0.63), (0.5, 0.352, 0.1), (0, 0.5, 0));
                    s.Box(0xb9bdc4, (0.5, 0.156, 0.08), (0.45, 0.353, 0.2));
                    s.Box(0x4a6aa8, (0.8, 0.05, 0.7), (-0.45, 0.5, 0.12), (0.03, 0.15, 0.04));
                    s.Box(WHITE, (0.4, 0.12, 0.3), (-0.68, 0.53, -0.02), (0, 0.3, 0.2));
            });
            s.Hang((-7.905, 1.95, 2.6), (1.5, 1.05), H, Board, STEEL, 300);
            s.Box(BLACK, (0.05, 0.03, 0.14), (-7.88, 1.37, 2.9));
            // Telly on a cart, turned to the couch.
            s.Put((-4.7, 0, 1.35), -H, () =>
                {
                    foreach (var x in new List<double> { -0.36, 0.36 })
                    {
                        foreach (var z in new List<double> { -0.24, 0.24 })
                            s.Box(BLACK, (0.035, 0.82, 0.035), (x, 0.04, z));
                    }
                    foreach (var y in new List<double> { 0.16, 0.8 })
                        s.Box(IRON, (0.8, 0.03, 0.56), (0, y, 0));
                    s.Box(BLACK, (0.5, 0.1, 0.34), (0, 0.19, 0));
                    s.Glow(0x40e0a0, 1.2, new BoxGeometry(0.12, 0.03, 0.01), (0.12, 0.24, 0.175));
                    Tapes(s, (-0.02, 0.3, 0), 0.5, 5);
                    Crt(s, (0, 0.83, -0.02), 0, Paused, 1.35);
                    s.Rod(STEEL, 0.006, (0.05, 1.44, -0.1), (0.3, 1.85, -0.14), 4);
                    s.Rod(STEEL, 0.006, (-0.05, 1.44, -0.1), (-0.3, 1.8, -0.14), 4);
            });
            // Coffee.
            s.Put((-2.65, 0, 0.37), 0, () =>
                {
                    s.Box(TEAL, (2.7, 0.88, 0.58), (0, 0, 0));
                    s.Box(0xe0d8c4, (2.76, 0.05, 0.64), (0, 0.88, 0));
                    for (var i = 0; i < 4; i++)
                    {
                        s.Box(0x3a939a, (0.6, 0.68, 0.015), (-1.0 + i * 0.67, 0.1, 0.295));
                        s.Box(STEEL, (0.03, 0.14, 0.02), (-0.78 + i * 0.67, 0.55, 0.31));
                    }
                    s.Box(IRON, (0.32, 0.36, 0.26), (-1.05, 0.93, -0.04));
                    s.Box(BLACK, (0.26, 0.17, 0.05), (-1.05, 1.0, 0.1));
                    s.Tube(0x1c0f08, (0.08, 0.09, 0.15), (-1.05, 0.95, 0.12));
                    s.Glow(0xff3020, 1.3, new BoxGeometry(0.03, 0.03, 0.01), (-0.94, 1.24, 0.1));
                    Note(s, (-1.05, 1.42, -0.27), (0.36, 0.16), 0, "SINCE 2009", 0x22242c, true);
                    new List<double> { 0xe05a92, 0x3f7a52, GOLD, 0x2f5f8e }.ForEach((hex, i) => Mug(s, (-0.68 + i * 0.13, 0.93, 0.12 - (i % 2) * 0.12), hex));
                    Donuts(s, (0.12, 0.93, 0.02), 0.15, 1);
                    s.Box(0xc9ccd2, (0.5, 0.28, 0.34), (0.68, 0.93, -0.06));
                    s.Box(BLACK, (0.32, 0.2, 0.01), (0.62, 0.97, 0.115));
                    s.Box(0xa8c860, (0.1, 0.05, 0.02), (0.6, 1.0, 0.118));
                    s.Box(WHITE, (0.05, 0.06, 0.012), (0.87, 1.1, 0.116));
                    s.Pic((0.62, 1.32, 0.02), (0.44, 0.17), 0, Paper("NOT FOR\nEVIDENCE", 0xc23a2a), 300);
                    s.Tube(0x8a5a34, (0.09, 0.08, 0.2), (1.1, 0.93, 0));
                    s.Box(OAK, (1.4, 0.03, 0.22), (0.55, 1.72, -0.18));
                    Tapes(s, (0.55, 1.75, -0.2), 1.3, 11, 0.7);
            });
            // Fridge: whose lunch it is has been settled before.
            s.Put((-0.775, 0, 0.39), 0, () =>
                {
                    s.Box(0xe8e2d0, (0.74, 1.78, 0.6), (0, 0.02, 0));
                    s.Box(0xf4f0e2, (0.72, 0.56, 0.04), (0, 1.22, 0.31));
                    s.Box(0xf4f0e2, (0.72, 1.14, 0.04), (0, 0.05, 0.31));
                    s.Box(STEEL, (0.03, 0.3, 0.04), (-0.3, 1.3, 0.35));
                    s.Box(STEEL, (0.03, 0.4, 0.04), (-0.3, 0.7, 0.35));
                    s.Pic((0.08, 0.72, 0.335), (0.46, 0.14), 0, (x, w, h) =>
                        {
                            Fill(x, w, h, 0xf2c21a);
                            Words(x, "EXHIBIT  EXHIBIT", (0, 0, w, h), "#15161a", PLAIN);
                    });
                    Note(s, (0.1, 1.5, 0.335), (0.34, 0.24), 0, "WHO ATE\nEXHIBIT C", 0x1f5aa0, true);
                    s.Tube(0xb8653a, (0.1, 0.07, 0.12), (0.18, 1.8, 0));
                    s.Box(0xc98a5a, (0.4, 0.2, 0.3), (-0.095, 1.8, 0));
            });
        }
        public static Group StationWest()
        {
            var s = new StationKitStation();
            PaintRooms(s, new List<string> { "ready" });
            s.Own(Carpet(new List<(double, double, double, double)> { (-8, 0, 0, 8.5) }));
            Lamp(s, -5.6, 1.9);
            Lamp(s, -5.6, 4.5);
            Lamp(s, -5.6, 7.1, true, true);
            Lamp(s, -2.4, 1.9);
            Lamp(s, -2.4, 4.5);
            Lamp(s, -2.4, 7.1);
            BreakCorner(s);
            Lockers(s);
            Gear(s);
            // The way out: the shop's gates, still beeping at nobody, and the board for the films with explosions.
            foreach (var z in new List<double> { 3.63, 5.37 })
            {
                s.Box(BEIGE, (0.46, 0.06, 0.13), (-7.37, 0, z));
                s.Box(BEIGE, (0.05, 1.4, 0.07), (-7.57, 0.05, z));
                s.Box(BEIGE, (0.05, 1.4, 0.07), (-7.17, 0.05, z));
                s.Box(BEIGE, (0.45, 0.06, 0.08), (-7.37, 1.4, z));
                foreach (var y in new List<double> { 0.4, 0.8, 1.15 })
                    s.Box(0xb0a890, (0.36, 0.04, 0.04), (-7.37, y, z));
            }
            Genre(s, "ACTION", (-7.35, 2.86, 4.5), H, "CARS", 1.9);
            s.Pic((-6.6, 0.016, 4.5), (0.9, 1.5), H, (x, w, h) =>
                {
                    Fill(x, w, h, 0x2a2c34);
                    Words(x, "BE KIND\nREWIND", (w * 0.06, h * 0.1, w * 0.88, h * 0.8), "#8f8a78");
                }, 160, -H);
            Genre(s, "HORROR", (-2.65, 2.86, 1.15), 0, "COFFEE", 1.8);
            Genre(s, "LATE FEES", (-2.33, 2.86, 7.35), Math.PI, "GUNS", 1.9);
            // The front window looks straight at the donut shop. So does the department's best telescope.
            s.Put((-5.62, 0, 7.78), -0.18, () =>
                {
                    for (var i = 0; i < 3; i++)
                        s.Rod(DARK, 0.02, (0, 1.1, 0), (Math.Sin(i * 2.09) * 0.24, 0, Math.Cos(i * 2.09) * 0.24));
                    s.Rod(GOLD, 0.055, (0, 1.1, -0.3), (0, 1.32, 0.42), 10);
                    s.Rod(BLACK, 0.035, (0, 1.07, -0.4), (0, 1.1, -0.3), 8);
            });
            s.Hang((-4.18, 1.62, 8.405), (0.42, 0.62), Math.PI, Paper("6:02 GLAZED\n6:14 GLAZED\n6:31 JAM\n6:40 GLAZED\n7:05 SHUT?!\n7:06 OPEN", 0x22242c, HAND), OAK, 340);
            // Posters left by the shop, and a film star with a new head.
            var dark = Poster("BAD COP II", 0xc23a2a, "#ffe9b0", (x, w, h) =>
                {
                    Disc(x, "#f2a03a", w * 0.5, h * 0.36, w * 0.36);
                    x.fillStyle = "#1b1d24";
                    x.FillRect(w * 0.3, h * 0.28, w * 0.4, h * 0.42);
                    Disc(x, "#1b1d24", w * 0.5, h * 0.24, w * 0.13);
            });
            s.Hang((-7.26, 1.6, 8.405), (0.62, 0.92), Math.PI, dark, BLACK, 200);
            s.Hang((-0.095, 1.65, 7.9), (0.62, 0.92), -H, Poster("CLOCK OFF", 0x1c3f6c, "#ffffff", (x, w, h) =>
                {
                    Disc(x, "#f0ead8", w * 0.5, h * 0.38, w * 0.33);
                    x.fillStyle = "#c23a2a";
                    x.FillRect(w * 0.48, h * 0.18, w * 0.05, h * 0.21);
                    x.FillRect(w * 0.48, h * 0.37, w * 0.24, h * 0.03);
            }), BLACK, 200);
            s.Hang((-0.095, 1.55, 0.5), (0.5, 0.66), -H, Paper("EMPLOYEE\nOF THE\nMONTH\n\n(VACANT)", 0x27304a), GOLD, 220);
            Balls(s, -5.2, 2.3, 4, 0.6, 2);
            Marker(s, (-6.7, 0, 2.95), 4, 0.6);
            Donut(s, (-6.72, 0.03, 2.78), PINK);
            Plant(s, (-7.55, 0, 7.9), false);
            return s.Build("stationWest");
        }
        public static Group StationLobby()
        {
            var s = new StationKitStation();
            PaintRooms(s, new List<string> { "lobby", "desk" });
            s.Own(Carpet(new List<(double, double, double, double)> { (0, 10, 0, 3.2) }));
            foreach (var x in new List<double> { 1.8, 5, 8.2 })
                Lamp(s, x, 5.8);
            Lamp(s, 2.6, 1.5);
            Lamp(s, 6.6, 1.5);
            // The floor: big black and white squares, worn where the queue stands.
            for (var i = 0; i < 12; i++)
            {
                for (int k = i % 2; k < 6; k += 2)
                    s.Add(0x4a5866, new PlaneGeometry(0.81, 0.85), (0.1 + 0.408 + i * 0.8166, 0.011, 3.3 + 0.425 + k * 0.85), (-H, 0, 0));
            }
            // Four seats out of a cinema, one up, one taken by a cactus.
            s.Put((0.55, 0, 6.2), H, () =>
                {
                    for (var i = 0; i < 5; i++)
                    {
                        double x = -1.6 + i * 0.8;
                        s.Box(BLACK, (0.07, 0.62, 0.6), (x + (i == 4 ? 0.4 : -0.4), 0, 0));
                        var up = i == 3;
                        s.Box(0xb0303a, (0.68, 0.12, 0.5), up ? (x, 0.36, -0.1) : (x, 0.36, 0.08), up ? (-1.25, 0, 0) : ((double, double, double)?)null);
                        s.Box(0xc23a44, (0.68, 0.56, 0.12), (x, 0.4, -0.32), (-0.12, 0, 0));
                    }
                    Plant(s, (1.6, 0.48, 0.05), true, 2);
                    Note(s, (0.8, 0.72, -0.235), (0.42, 0.18), 0, "WET", 0xc23a2a, true);
            });
            // The table, with something to read from when the shop was open.
            s.Box(OAK, (1.4, 0.05, 0.8), (1.7, 0.7, 6.2));
            foreach (var x in new List<double> { 1.1, 2.3 })
            {
                foreach (var z in new List<double> { 5.9, 6.5 })
                    s.Box(DARK, (0.06, 0.7, 0.06), (x, 0, z));
            }
            s.Box(0x2f5f8e, (0.22, 0.012, 0.3), (1.2, 0.75, 6.42), (0, 0.3, 0));
            s.Box(0xc23a44, (0.22, 0.012, 0.3), (1.28, 0.762, 6.38), (0, -0.2, 0));
            // Snacks: one row left, and it is stuck.
            s.Put((9.6, 0, 4.3), -H, () =>
                {
                    s.Box(0xb8322a, (0.8, 1.85, 0.64), (0, 0, 0));
                    s.Box(BLACK, (0.52, 1.2, 0.01), (-0.09, 0.5, 0.322));
                    for (var r = 0; r < 4; r++)
                    {
                        s.Box(STEEL, (0.5, 0.015, 0.02), (-0.09, 0.6 + r * 0.28, 0.33));
                        for (var c = 0; c < 4; c++)
                        {
                            if (r == 1 || Wob(r * 4 + c, 4) > 0.72)
                                s.Box(new List<double> { GOLD, 0x3f9a4a, PINK, 0x4ab0e0 }[c], (0.09, 0.16, 0.02), (-0.27 + c * 0.12, 0.62 + r * 0.28, 0.335),
                                    (0, 0, r == 1 && c == 2 ? 0.5 : 0));
                        }
                    }
                    s.Box(IRON, (0.12, 0.3, 0.02), (0.29, 1.1, 0.325));
                    s.Glow(0x60e0ff, 1.1, new BoxGeometry(0.1, 0.05, 0.01), (0.29, 1.5, 0.327));
                    s.Box(BLACK, (0.5, 0.18, 0.02), (-0.09, 0.2, 0.325));
                    Note(s, (0.02, 1.72, 0.326), (0.6, 0.17), 0, "ATE MY BADGE", 0x22242c, true);
            });
            // Staff picks: the shop's rack, the department's faces.
            s.Put((9.78, 0, 6.3), -H, () =>
                {
                    s.Box(0x2b2f7a, (1.8, 1.7, 0.1), (0, 0, -0.08));
                    s.Pic((0, 1.55, -0.026), (1.7, 0.24), 0, (x, w, h) =>
                        {
                            Fill(x, w, h, 0x2b2f7a);
                            Words(x, "STAFF PICKS", (0, h * 0.06, w, h * 0.9), "#ffd23a");
                    });
                    var SKIN = new List<string> { "#e0ac7c", "#8a5a3a", "#f0c8a0", "#b87a4a" };
                    for (var r_ = 0; r_ < 2; r_++)
                    {
                        var r = r_;
                        s.Box(GOLD, (1.76, 0.03, 0.14), (0, 0.18 + r * 0.66, 0.02));
                        for (var c_ = 0; c_ < 4; c_++)
                        {
                            var c = c_;
                            s.Pic((-0.66 + c * 0.44, 0.5 + r * 0.66, 0.0), (0.38, 0.54), 0, (x, w, h) =>
                                {
                                    Fill(x, w, h, 0xf1e4c4);
                                    double i = r * 4 + c;
                                    Words(x, i == 5 ? "FOUND" : "WANTED", (w * 0.06, h * 0.03, w * 0.88, h * 0.17), "#5a2a1a");
                                    Disc(x, SKIN[(int)(i % 4)], w / 2, h * 0.47, w * 0.23);
                                    x.fillStyle = new List<string> { "#3a2416", "#1b1d24", "#c98a2a", "#8a8a90" }[(int)((i * 3) % 4)];
                                    x.FillRect(w * 0.26, h * 0.25, w * 0.48, h * (i % 3 != 0 ? 0.1 : 0.16));
                                    x.fillStyle = "#15161a";
                                    x.FillRect(w * 0.38, h * 0.45, w * 0.06, h * 0.035);
                                    x.FillRect(w * 0.56, h * 0.45, w * 0.06, h * 0.035);
                                    x.FillRect(w * 0.42, h * 0.56, w * 0.16, h * 0.02);
                                    Words(x, new List<string> { "★★★★★", "★★", "★★★★", "★" }[(int)(i % 4)], (w * 0.05, h * 0.76, w * 0.9, h * 0.18), "#c98a1a");
                                }, 230);
                        }
                    }
            });
            // Take a number. They have got as far as 3.
            s.Put((3.92, 0, 8.26), Math.PI, () =>
                {
                    s.Tube(IRON, (0.03, 0.03, 0.95), (0, 0, 0));
                    s.Tube(IRON, (0.17, 0.19, 0.04), (0, 0, 0), null, 14);
                    s.Box(0xc23a2a, (0.26, 0.3, 0.2), (0, 0.95, 0));
                    s.Tube(0xc23a2a, (0.13, 0.13, 0.2), (0, 1.15, 0), (H, 0, 0), 14);
                    s.Box(WHITE, (0.07, 0.12, 0.01), (0, 0.88, 0.11), (0.3, 0, 0));
                    s.Pic((0, 1.13, 0.102), (0.22, 0.2), 0, Paper("TAKE\nA NO.", 0xf6f3ea, null, 0xc23a2a), 260);
                    for (var i = 0; i < 7; i++)
                        s.Box(WHITE, (0.06, 0.004, 0.09), (Math.Sin(i * 2.4) * (0.25 + i * 0.06), 0.014, 0.3 + Math.Cos(i * 2.4) * 0.3), (0, i, 0));
            });
            // Complaints are taken in at the top and seen to at once.
            s.Put((6.29, 0, 8.23), Math.PI, () =>
                {
                    s.Box(0x4a5560, (0.52, 0.62, 0.4), (0, 0, 0));
                    s.Box(0xd9e2e8, (0.44, 0.44, 0.01), (0, 0.08, 0.202));
                    for (var i = 0; i < 26; i++)
                        s.Box(i % 5 != 0 ? WHITE : 0xf2d58a, (0.018, 0.2 + 0.2 * Wob(i), 0.012), (-0.2 + (i % 13) * 0.033, 0.09, 0.21), (0, 0, (Wob(i, 2) - 0.5) * 0.9));
                    s.Box(BLACK, (0.54, 0.14, 0.42), (0, 0.62, 0));
                    s.Box(OAK, (0.46, 0.34, 0.34), (0, 0.76, 0));
                    s.Box(BLACK, (0.3, 0.02, 0.05), (0, 1.09, 0.03));
                    s.Pic((0, 0.94, 0.172), (0.42, 0.2), 0, Paper("COMPLAINTS", 0xf6f3ea, null, 0x5e3b22), 300);
                    s.Box(WHITE, (0.2, 0.2, 0.006), (0, 1.05, 0.03), (0.1, 0, 0));
                    s.Glow(0x50ff70, 1.3, new BoxGeometry(0.03, 0.03, 0.01), (0.2, 0.69, 0.212));
            });
            Genre(s, "COMEDY", (6.29, 2.86, 7.75), Math.PI, null, 1.5);
            Genre(s, "DRAMA", (3.2, 2.86, 3.6), 0, "FRONT DESK", 1.9);
            // Now serving.
            s.Put((5.9, 2.72, 3.31), 0, () =>
                {
                    s.Box(BLACK, (1.2, 0.36, 0.08), (0, -0.18, 0));
                    s.Pic((0, 0, 0.043), (1.14, 0.32), 0, (x, w, h) =>
                        {
                            Fill(x, w, h, 0x120606);
                            Words(x, "NOW SERVING", (w * 0.04, h * 0.12, w * 0.6, h * 0.76), "#ff5a3a");
                            Words(x, "3", (w * 0.68, 0, w * 0.28, h * 1.02), "#ffb03a");
                        }, 260);
            });
            s.Pic((8.75, 2.5, 3.268), (0.76, 0.2), 0, Paper("STAFF", 0xf6f3ea, null, 0x2375a2));
            Note(s, (0.068, 1.85, 5.2), (0.62, 0.8), H, "IF YOU SEE\nSOMETHING\n\nTAKE A\nNUMBER", NAVY);
            s.Hang((0.095, 1.75, 7.3), (0.62, 0.92), H, Poster("EVIDENCE\nOF LOVE", 0xe58aa8, "#ffffff", (x, w, h) =>
                {
                    Disc(x, "#c23a44", w * 0.38, h * 0.32, w * 0.2);
                    Disc(x, "#c23a44", w * 0.62, h * 0.32, w * 0.2);
                    x.fillStyle = "#c23a44";
                    x.BeginPath();
                    x.MoveTo(w * 0.2, h * 0.38);
                    x.LineTo(w * 0.8, h * 0.38);
                    x.LineTo(w * 0.5, h * 0.66);
                    x.Fill();
            }), BLACK, 200);
            // ---- behind the glass
            s.Put((4, 0, 2.6), 0, () =>
                {
                    s.Box(TEAL, (7.2, 0.9, 0.5), (0, 0, 0));
                    s.Box(GOLD, (7.21, 0.06, 0.51), (0, 0.62, 0));
                    s.Box(OAK, (7.3, 0.05, 0.62), (0, 0.9, 0));
                    Crt(s, (-2.4, 0.95, 0), Math.PI, Terminal("PLATE?"));
                    Keyboard(s, (-2.4, 0.95, -0.22), Math.PI);
                    Crt(s, (0.7, 0.95, 0), Math.PI, Terminal("SOLITAIRE", 3));
                    Keyboard(s, (0.7, 0.95, -0.22), Math.PI);
                    s.Tube(GOLD, (0.02, 0.06, 0.05), (-0.8, 0.95, 0.14), null, 12);
                    Note(s, (-0.45, 1.05, 0.2), (0.3, 0.16), 0, "BROKEN", 0xc23a2a, true);
                    s.Box(DARK, (0.03, 0.1, 0.03), (-0.45, 0.95, 0.17));
                    Stack(s, (2.3, 0.95, 0), 7, 6);
                    Stack(s, (2.75, 0.95, 0.02), 3, 9);
                    Donuts(s, (1.6, 0.95, 0), Math.PI, 5);
                    Mug(s, (-1.6, 0.95, -0.1), PINK);
                    Mug(s, (-1.45, 0.95, 0.1), TEAL);
            });
            Chair(s, (2.8, 1.8), 0.2);
            // The shelves of the shop. What is on them is cases now, which is why some come with a sequel.
            s.Put((4.8, 0, 0.2), 0, () =>
                {
                    s.Box(0x2b2f7a, (7.6, 2.0, 0.03), (0, 0, -0.12));
                    for (var i = 0; i < 5; i++)
                        s.Box(0x3a40a0, (0.04, 2.0, 0.28), (-3.78 + i * 1.89, 0, 0));
                    for (var r = 0; r < 5; r++)
                    {
                        s.Box(0x3a40a0, (7.6, 0.03, 0.28), (0, 0.08 + r * 0.46, 0));
                        if (r == 4)
                            break;
                        for (var c = 0; c < 4; c++)
                        {
                            var (x, i) = (-2.835 + c * 1.89, (double)(r * 4 + c));
                            if (i % 5 == 3)
                            {
                                for (var k = 0; k < 3; k++)
                                {
                                    s.Box(0xc9a06a, (0.44, 0.28, 0.24), (x - 0.55 + k * 0.55, 0.11 + r * 0.46, 0));
                                    s.Box(WHITE, (0.2, 0.09, 0.01), (x - 0.55 + k * 0.55, 0.2 + r * 0.46, 0.122));
                                }
                            }
                            else
                                Tapes(s, (x, 0.11 + r * 0.46, 0.02), 1.78, i * 3, i % 4 == 1 ? 0.5 : 0.9);
                        }
                    }
            });
            foreach (var (x, t) in new List<(double, string)> { (1.96, "UNSOLVED"), (3.86, "UNSOLVED"), (5.74, "UNSOLVED"), (7.64, "SOLVED") })
                s.Pic((x, 2.2, 0.125), (1.3, 0.2), 0, (c, w, h) =>
                {
                    Fill(c, w, h, 0x2b2f7a);
                    Words(c, t, (0, 0, w, h), "#ffd23a");
            });
            return s.Build("stationLobby");
        }
    }
}
