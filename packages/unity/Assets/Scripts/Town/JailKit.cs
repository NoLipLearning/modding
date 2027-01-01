using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.RoomKit;

namespace PaidLeave.Town
{
    public static partial class JailKit
    {
        /// The county jail on Market St: one room with the booking desk and three cells along the back, the third of
        /// them the premium one. Drawn in the building's own coordinates (its corner at the origin, the street at
        /// z = 11); what blocks people is in `content/levels/jail.json`, and the people are in the sim's `residents.ts`.
        internal static readonly double W = 9.4;
        internal static readonly double D = 11;
        internal static readonly double BAR = 0x66727e;
        internal static readonly double YELLOW = 0xe8b84a;
        internal static readonly double BARS_Z = 3.6;
        internal static readonly double TOP = 2.75;
        /// Upright bars every hand's width from `x0` to `x1`, with the rails that hold them.
        internal static void Bars(PartKit k, double x0, double x1, double z, double y0 = 0, double? y1In = null, List<double> rails = null)
        {
            var y1 = y1In ?? TOP;
            rails ??= new List<double> { 0.1, 1.02, 2.12 };
            double n = Math.Max(1, Js.Round((x1 - x0) / 0.155));
            for (var i = 0; i <= n; i++)
                k.Tube(BAR, (0.021, 0.021, y1 - y0), (x0 + (i * (x1 - x0)) / n, (y0 + y1) / 2, z), (0, 0, 0), 7);
            foreach (var y in rails)
                k.Box(BAR, (x1 - x0 + 0.05, 0.075, 0.055), ((x0 + x1) / 2, y, z));
        }
        /// A cell door `w` wide, hung at the origin and closed along +x.
        public static Group CellDoor(double w)
        {
            var k = new PartKit();
            Bars(k, 0.04, w - 0.04, 0, 0.04, 2.36, new List<double> { 0.08, 1.02, 2.12, 2.34 });
            k.Box(0xd9a72c, (0.17, 0.3, 0.1), (w - 0.12, 1.04, 0));
            k.Tube(BLACK, (0.025, 0.025, 0.11), (w - 0.12, 1.06, 0), (H, 0, 0), 10);
            return k.Bake("cellDoor");
        }
        /// The street side: a barred window, a steel door case, wire along the roof, and the prices.
        internal static Group Front()
        {
            var k = new PartKit();
            var lit = new Glow();
            var signs = new Signs();
            double z = D + 0.07;
            // Block courses and a yellow kerb line.
            for (var i = 0; i < 7; i++)
            {
                double y = 0.42 + i * 0.42;
                // (Not across the door or the window.)
                var gaps = Js.Cat<double>((y < 2.4 ? new List<double> { 1.8, 3.3 } : new List<double>()), (y > 0.95 && y < 2.4 ? new List<double> { 5.06, 7.94 } : new List<double>()));
                var ends = Js.Cat<double>(new List<double> { 0 }, gaps, new List<double> { W });
                for (var j = 0; j < ends.Count; j += 2)
                {
                    var (a, b) = (ends[j], ends[j + 1]);
                    k.Box(0x98958d, (b - a, 0.018, 0.02), ((a + b) / 2, y, z));
                    // Upright joints, every other course half a block along.
                    for (double x = i % 2 != 0 ? 0.45 : 0.9; x < b; x += 0.9)
                    {
                        if (x > a)
                            k.Box(0x98958d, (0.018, 0.4, 0.02), (x, y - 0.21, z));
                    }
                }
            }
            // The window: bars you can see the desk through.
            k.Box(0x55616b, (2.86, 0.12, 0.16), (6.5, 1.04, z + 0.02));
            k.Box(0x55616b, (2.86, 0.12, 0.16), (6.5, 2.26, z + 0.02));
            foreach (var x in new List<double> { 5.13, 7.87 })
                k.Box(0x55616b, (0.12, 1.3, 0.16), (x, 1.65, z + 0.02));
            Bars(k, 5.3, 7.7, z + 0.05, 1.08, 2.24, new List<double> { 1.65 });
            // The door case, striped, with a lamp in a cage.
            foreach (var x in new List<double> { 1.88, 3.22 })
                k.Box(0x55616b, (0.18, 2.24, 0.18), (x, 1.12, z + 0.02));
            k.Box(0x55616b, (1.52, 0.2, 0.18), (2.55, 2.24, z + 0.02));
            for (var i = 0; i < 7; i++)
                k.Box(i % 2 != 0 ? BLACK : YELLOW, (0.215, 0.1, 0.02), (1.905 + i * 0.215, 2.24, z + 0.12));
            lit.Add(0xffd9a0, 1.6, new SphereGeometry(0.11, 12, 9), (2.55, 2.52, z + 0.16));
            k.Add(Paint(IRON), new TorusGeometry(0.14, 0.012, 5, 16), (2.55, 2.52, z + 0.16));
            k.Add(Paint(IRON), new TorusGeometry(0.14, 0.012, 5, 16), (2.55, 2.52, z + 0.16), (0, H, 0));
            k.Box(0xd8b04a, (1.2, 0.02, 0.7), (2.55, 0.012, z + 0.5));
            // Wire along the front of the roof.
            for (var i = 0; i < 26; i++)
                k.Add(Paint(STEEL), new TorusGeometry(0.24, 0.012, 4, 14), (0.2 + i * 0.36, 5.4, D), (0.1, H + (i % 2 != 0 ? 0.42 : -0.42), 0));
            foreach (var x in new List<double> { 0.15, 3.2, 6.2, 9.25 })
                k.Tube(IRON, (0.025, 0.025, 0.6), (x, 5.42, D), (0, 0, 0), 6);
            // What it costs, and a suggestion box.
            Frame(k, (4.2, 1.6, z + 0.03), (0.9, 0.86), 0, IRON);
            signs.Put((4.2, 1.6, z + 0.032), (0.9, 0.86), 0, Notice("ROOMS", "NIGHT $0\nWITH TV $35\nLATE CHECKOUT\nLIFE", 0x32435a), 330);
            Frame(k, (8.62, 1.62, z + 0.03), (0.8, 0.7), 0, IRON);
            signs.Put((8.62, 1.62, z + 0.032), (0.8, 0.7), 0, Notice("MUGSHOTS", "WALLET SIZE $5\nXMAS CARDS $12", 0xa03a2a), 330);
            var @out = k.Bake("set:jailFront");
            @out.Add(Js.Cat<Object3D>(signs.Build().children, new List<Object3D> { lit.Build() }).ToArray());
            return @out;
        }
        /// Somebody's photograph: a height chart, a face that did not want this, and a board.
        internal static Action<Pen, double, double> Mugshot(double skin, double hair, double top, string name, double mood) => (x, w, h) =>
        {
            x.fillStyle = "#c9d2d4";
            x.FillRect(0, 0, w, h);
            x.fillStyle = "#8a989c";
            for (var i = 1; i < 6; i++)
                x.FillRect(0, h * i * 0.13, w, 2);
            void Blob(double c, double cx, double cy, double rx, double ry)
            {
                x.fillStyle = Css(c);
                x.BeginPath();
                x.Ellipse(cx * w, cy * h, rx * w, ry * h, 0, 0, Math.PI * 2);
                x.Fill();
            }
            Blob(top, 0.5, 0.86, 0.38, 0.2);
            Blob(hair, 0.5, 0.34, 0.25, 0.24);
            Blob(skin, 0.5, 0.42, 0.21, 0.23);
            foreach (var s in new List<double> { -1, 1 })
            {
                Blob(0xffffff, 0.5 + s * 0.085, 0.4, 0.05, 0.04);
                Blob(0x1d1d20, 0.5 + s * 0.085 + 0.012, 0.405, 0.02, 0.022);
                x.strokeStyle = Css(hair);
                x.lineWidth = w * 0.03;
                x.BeginPath();
                x.MoveTo((0.5 + s * 0.14) * w, (0.33 - mood * 0.02) * h);
                x.LineTo((0.5 + s * 0.04) * w, (0.33 + mood * 0.03) * h);
                x.Stroke();
            }
            x.strokeStyle = "#5a2a26";
            x.BeginPath();
            x.Arc(w * 0.5, (mood > 0 ? 0.6 : 0.49) * h, w * 0.08, mood > 0 ? Math.PI * 1.15 : 0.3, mood > 0 ? Math.PI * 1.85 : Math.PI - 0.3);
            x.Stroke();
            x.fillStyle = "#1d1d20";
            x.FillRect(w * 0.14, h * 0.76, w * 0.72, h * 0.18);
            Words(x, name, new List<double> { w * 0.17, h * 0.77, w * 0.66, h * 0.16 }, "#ffffff");
        };
        /// A steel bunk against the left wall of a cell, with another over it, high enough to sit up under.
        internal static void Bunk(PartKit k, double x)
        {
            foreach (var y in new List<double> { 0.36, 1.74 })
            {
                k.Box(BAR, (0.9, 0.05, 2.0), (x + 0.45, y, 1.3));
                k.Box(y < 1 ? 0x3f6f8f : 0x5a7a5a, (0.82, 0.12, 1.92), (x + 0.45, y + 0.085, 1.3));
                k.Box(0xf1ead8, (0.56, 0.1, 0.32), (x + 0.45, y + 0.18, 0.52), (0.06, 0, 0));
            }
            foreach (var z in new List<double> { 0.33, 2.27 })
                k.Box(BAR, (0.05, 2.1, 0.05), (x + 0.87, 1.05, z));
        }
        internal static Group Room()
        {
            var k = new PartKit();
            var lit = new Glow();
            var signs = new Signs();
            void Hang((double, double, double) at, (double, double) size, double ry, Action<Pen, double, double> draw, double? dots = null)
            {
                Frame(k, at, size, ry, IRON);
                signs.Put(at, size, ry, draw, dots ?? 260);
            }
            Shade(k, 0, W, 0, 3.9);
            // ---- walls painted green to the shoulder, lamps in cages, the line you stay behind
            double band = 0x5f8578;
            k.Box(band, (0.02, 1.25, D - 0.12), (0.07, 0.625, D / 2));
            k.Box(band, (0.02, 1.25, D - BARS_Z), (W - 0.07, 0.625, (D + BARS_Z) / 2));
            k.Box(band, (1.9, 1.05, 0.02), (1.0, 0.525, D - 0.07));
            foreach (var x in new List<double> { 0.085, W - 0.085 })
                k.Box(YELLOW, (0.012, 0.05, D - BARS_Z), (x, 1.27, (D + BARS_Z) / 2));
            k.Box(YELLOW, (W - 0.14, 0.004, 0.12), (W / 2, 0.005, 4.55));
            foreach (var (x, z) in new List<(double, double)> { (2.4, 6.0), (6.9, 6.0), (2.4, 9.0), (6.9, 9.0), (1.5, 1.9), (4.35, 1.9) })
            {
                k.Box(IRON, (1.3, 0.05, 0.34), (x, 3.17, z));
                lit.Add(0xe8f4ff, 1.1, new BoxGeometry(1.2, 0.05, 0.24), (x, 3.15, z));
            }
            // Pipes, because there are always pipes.
            foreach (var z in new List<double> { 4.1, 4.25 })
                k.Tube(z > 4.2 ? 0xb06a3a : 0x8a989c, (0.045, 0.045, W - 0.14), (W / 2, 3.05, z), (0, 0, H), 8);
            // ---- the bars
            foreach (var (a, b) in new List<(double, double)> { (0.08, 1.7), (2.6, 2.84), (2.96, 4.6), (5.5, 5.74), (5.86, 6.3), (7.2, 9.32) })
                Bars(k, a, b, BARS_Z);
            foreach (var a in new List<double> { 1.7, 4.6, 6.3 })
            {
                Bars(k, a, a + 0.9, BARS_Z, 2.42, TOP, new List<double> { 2.42 });
                foreach (var x in new List<double> { a, a + 0.9 })
                    k.Box(0x55616b, (0.07, TOP, 0.09), (x, TOP / 2, BARS_Z));
            }
            k.Box(0x55616b, (W - 0.14, 0.12, 0.1), (W / 2, TOP, BARS_Z));
            foreach (var (x, w, t, back, ink) in new List<(double, double, string, double, double)> { (1.45, 1.2, "CELL 1", 0x22303c, 0xdfe8f0),
                (4.3, 1.2, "CELL 2", 0x22303c, 0xdfe8f0), (7.6, 2.4, "PREMIUM", 0x5a1c3a, 0xffd45a) })
                signs.Put((x, 2.98, BARS_Z + 0.07), (w, 0.28), 0, Plate(t, back, ink), 260);
            foreach (var (x, w) in new List<(double, double)> { (1.45, 1.26), (4.3, 1.26), (7.6, 2.46) })
                k.Box(BLACK, (w, 0.33, 0.04), (x, 2.98, BARS_Z + 0.045));
            // ---- cells one and two: bunks, days counted on the wall, and a duck
            Bunk(k, 0.1);
            Bunk(k, 3.0);
            void Tally(double x, double y, double n)
            {
                for (var i = 0; i < n; i++)
                {
                    if (i % 5 == 4)
                        k.Box(WHITE, (0.36, 0.02, 0.012), (x + Math.Floor((double)i / 5) * 0.46 + 0.12, y, 0.072), (0, 0, 0.5));
                    else
                        k.Box(WHITE, (0.02, 0.22, 0.01), (x + Math.Floor((double)i / 5) * 0.46 + (i % 5) * 0.08, y, 0.07), (0, 0, 0.05 * ((i % 3) - 1)));
                }
            }
            Tally(1.2, 1.9, 14);
            Tally(1.2, 1.55, 4);
            Tally(4.1, 2.3, 2);
            signs.Put((4.75, 1.65, 0.075), (1.25, 0.95), 0, (x, w, h) =>
                {
                    x.fillStyle = "#a9bdb2";
                    x.FillRect(0, 0, w, h);
                    x.strokeStyle = "#f4efe0";
                    x.lineWidth = w * 0.022;
                    x.lineCap = x.lineJoin = "round";
                    // The duck: a head, a body, a wing, and feet it was in two minds about.
                    x.BeginPath();
                    x.Arc(w * 0.34, h * 0.3, w * 0.12, 0.9, Math.PI * 2.05);
                    x.Stroke();
                    x.BeginPath();
                    x.MoveTo(w * 0.23, h * 0.27);
                    x.LineTo(w * 0.09, h * 0.33);
                    x.LineTo(w * 0.23, h * 0.38);
                    x.MoveTo(w * 0.42, h * 0.42);
                    x.QuadraticCurveTo(w * 0.62, h * 0.5, w * 0.9, h * 0.36);
                    x.QuadraticCurveTo(w * 0.86, h * 0.8, w * 0.52, h * 0.8);
                    x.QuadraticCurveTo(w * 0.22, h * 0.78, w * 0.29, h * 0.42);
                    x.MoveTo(w * 0.5, h * 0.58);
                    x.QuadraticCurveTo(w * 0.62, h * 0.74, w * 0.74, h * 0.56);
                    foreach (var u in new List<double> { 0.46, 0.6 })
                    {
                        x.MoveTo(w * u, h * 0.8);
                        x.LineTo(w * u, h * 0.93);
                        x.LineTo(w * (u - 0.07), h * 0.95);
                    }
                    x.Stroke();
                    x.fillStyle = "#f4efe0";
                    x.BeginPath();
                    x.Arc(w * 0.31, h * 0.27, w * 0.018, 0, 7);
                    x.Fill();
                }, 260);
            // ---- premium: a rug, something on the television, a fish of his own
            k.Box(0xb8322a, (2.7, 0.012, 2.5), (7.6, 0.008, 1.75));
            k.Box(YELLOW, (2.45, 0.014, 2.25), (7.6, 0.008, 1.75));
            k.Box(0x8a2430, (2.3, 0.016, 2.1), (7.6, 0.008, 1.75));
            k.Box(0x6a3a5a, (3.44, 3.1, 0.02), (7.6, 1.55, 0.07));
            for (var i = 0; i < 9; i++)
                k.Box(0x7a4a6a, (0.12, 3.1, 0.024), (6.05 + i * 0.39, 1.55, 0.071));
            k.Box(WALNUT, (1.2, 0.62, 0.42), (6.7, 0.31, 0.33));
            k.Box(0x3a2216, (1.26, 0.05, 0.48), (6.7, 0.64, 0.33));
            k.Box(WALNUT, (0.5, 0.42, 0.9), (9.0, 0.21, 1.65));
            // The tank is open at the front: a pane of glass would only hide him.
            var (tx, ty, tz) = (6.7, 0.67, 0.33);
            k.Box(0x3aa0d8, (0.9, 0.44, 0.02), (tx, ty + 0.22, tz - 0.16));
            foreach (var s in new List<double> { -1, 1 })
                k.Box(0x58b4e0, (0.02, 0.44, 0.34), (tx + s * 0.44, ty + 0.22, tz));
            k.Box(0xe8c878, (0.88, 0.07, 0.34), (tx, ty + 0.035, tz));
            foreach (var y in new List<double> { 0.01, 0.46 })
                k.Box(BLACK, (0.96, y > 0.1 ? 0.06 : 0.03, 0.4), (tx, ty + y, tz));
            foreach (var s in new List<double> { -1, 1 })
                k.Box(BLACK, (0.03, 0.44, 0.03), (tx + s * 0.455, ty + 0.22, tz + 0.18));
            for (var i = 0; i < 5; i++)
                k.Box(0x2f8a4a, (0.03, 0.2 + (i % 3) * 0.05, 0.02), (tx + 0.24 + i * 0.035, ty + 0.16, tz - 0.08 + (i % 2) * 0.05), (0, 0, ((i % 3) - 1) * 0.2));
            // The fish. He is most of the tank.
            double FISH = 0xf08a2a;
            k.Add(Paint(FISH), new SphereGeometry(0.5, 16, 10).Scale(0.46, 0.26, 0.16), (tx - 0.08, ty + 0.24, tz + 0.02));
            k.Add(Paint(FISH), new ConeGeometry(0.11, 0.16, 4).Scale(1, 1, 0.25).RotateZ(H), (tx + 0.19, ty + 0.24, tz + 0.02));
            k.Add(Paint(0xf6e6c8), new SphereGeometry(0.5, 12, 8).Scale(0.07, 0.262, 0.164), (tx - 0.12, ty + 0.24, tz + 0.02));
            k.Add(Paint(WHITE), new SphereGeometry(0.034, 10, 8), (tx - 0.21, ty + 0.27, tz + 0.075));
            k.Add(Paint(BLACK), new SphereGeometry(0.018, 8, 6), (tx - 0.215, ty + 0.272, tz + 0.1));
            foreach (var (i, c) in new List<double> { 0xd8c08a, 0xc0503a, 0x3a6aa0 }.Entries())
                k.Box(c, (0.3, 0.06, 0.3), (8.55 - i * 0.02, 0.03 + i * 0.062, 2.75), (0, i * 0.25, 0));
            k.Tube(0xc0392b, (0.04, 0.04, 0.13), (7.35, 0.08, 2.35), (0, 0, 0), 10);
            k.Tube(0x2f8a4a, (0.04, 0.04, 0.13), (7.5, 0.055, 2.5), (H, 0.7, 0), 10);
            Hang((8.15, 1.95, 0.09), (0.95, 0.66), 0, (x, w, h) =>
                {
                    // A window on the sea. It is a poster of one.
                    x.fillStyle = "#6cc0e8";
                    x.FillRect(0, 0, w, h);
                    x.fillStyle = "#2f7fb0";
                    x.FillRect(0, h * 0.5, w, h * 0.26);
                    x.fillStyle = "#f0d8a0";
                    x.FillRect(0, h * 0.74, w, h * 0.26);
                    x.fillStyle = "#ffe070";
                    x.BeginPath();
                    x.Arc(w * 0.76, h * 0.24, h * 0.13, 0, 7);
                    x.Fill();
                    x.fillStyle = "#ffffff";
                    x.FillRect(w * 0.48, 0, w * 0.04, h);
                    x.FillRect(0, h * 0.45, w, h * 0.05);
            });
            signs.Put((6.02, 1.3, BARS_Z + 0.06), (0.3, 0.4), 0, Notice("PLEASE", "KNOCK", 0x5a1c3a), 460);
            // ---- booking: the desk, and what is on it
            k.Box(0x2f6f73, (3.2, 0.95, 0.6), (7.0, 0.475, 8.02));
            k.Box(0x285f63, (0.7, 0.95, 0.6), (8.95, 0.475, 8.02));
            k.Box(0x265457, (3.2, 0.12, 0.66), (7.0, 0.06, 8.02));
            k.Box(WALNUT, (3.95, 0.07, 0.76), (7.36, 0.985, 8.02));
            k.Box(BLACK, (2.1, 0.36, 0.03), (7.0, 0.56, 8.325));
            signs.Put((7.0, 0.56, 8.343), (2.04, 0.3), 0, Plate("PLEASE RATE YOUR STAY", 0x1a2a2c, 0xaef0d0), 260);
            // Five faces to press, four of them worn out.
            k.Box(BLACK, (0.66, 0.04, 0.2), (5.85, 1.05, 8.2), (0.35, 0, 0));
            for (var i = 0; i < 5; i++)
                k.Tube(new List<double> { 0xc0392b, 0xe07a2a, 0xe8c23a, 0x9ac23a, 0x3aa05a }[i], (0.045, 0.045, 0.03), (5.61 + i * 0.12, 1.075, 8.2), (0.35, 0, 0), 12);
            k.Box(BLACK, (0.42, 0.28, 0.03), (7.75, 1.24, 7.9), (-0.1, -0.3, 0));
            k.Tube(IRON, (0.02, 0.03, 0.12), (7.75, 1.06, 7.88), (0, 0, 0), 8);
            k.Add(Paint(BRASS), new SphereGeometry(0.06, 12, 6, 0, Math.PI * 2, 0, H), (6.55, 1.02, 8.2));
            k.Box(BLACK, (0.24, 0.03, 0.18), (6.98, 1.035, 8.12));
            k.Box(0x3a3a44, (0.2, 0.012, 0.14), (6.98, 1.055, 8.12));
            for (var i = 0; i < 4; i++)
                k.Box(i % 2 != 0 ? 0xd9c48c : WHITE, (0.32, 0.03, 0.24), (7.25, 1.035 + i * 0.03, 7.82), (0, i * 0.12, 0));
            // Keys on a board behind it: hotel keys, with fobs.
            k.Box(WALNUT, (0.05, 0.62, 1.1), (W - 0.1, 1.75, 7.2));
            for (var i = 0; i < 8; i++)
            {
                var (y, z) = (1.92 - Math.Floor((double)i / 4) * 0.3, 6.8 + (i % 4) * 0.27);
                k.Box(BRASS, (0.04, 0.02, 0.02), (W - 0.14, y + 0.06, z));
                if (i % 3 != 0)
                    k.Box(new List<double> { 0xc0392b, 0x2f7fd0, 0xe8c23a }[i % 3], (0.02, 0.15, 0.06), (W - 0.15, y - 0.03, z));
            }
            signs.Put((W - 0.1, 2.24, 7.2), (1.1, 0.24), -H, Plate("KEYS (DO NOT)", 0x1a2a2c), 260);
            // ---- property, in pigeonholes, and not all of it is property
            k.Box(0x6a5038, (0.76, 1.9, 1.6), (W - 0.5, 0.95, 5.8));
            for (var i = 0; i < 4; i++)
            {
                for (var j = 0; j < 4; j++)
                {
                    var (y, z) = (0.3 + i * 0.44, 5.23 + j * 0.38);
                    k.Box(0x2e2218, (0.02, 0.37, 0.33), (W - 0.885, y, z));
                    double what = (i * 4 + j * 7) % 6;
                    if (what < 3)
                        k.Box(new List<double> { 0xb08a58, 0x9aa7ad, 0xd8d4c8 }[(int)what], (0.1, 0.2 + what * 0.03, 0.25), (W - 0.92, y - 0.07, z));
                    else if (what == 3)
                        k.Add(Paint(0xe07a2a), new SphereGeometry(0.11, 10, 8), (W - 0.93, y - 0.07, z));
                    else if (what == 4)
                        k.Box(0x3a4a6a, (0.12, 0.09, 0.28), (W - 0.93, y - 0.14, z));
                }
            }
            // A leg, and a trombone's worth of brass.
            k.Tube(0xe0b896, (0.07, 0.05, 0.62), (W - 0.6, 2.22, 5.4), (0, 0, 0.1), 10);
            k.Box(0x8a5a3a, (0.26, 0.09, 0.11), (W - 0.68, 1.95, 5.4));
            k.Tube(BRASS, (0.16, 0.03, 0.4), (W - 0.62, 2.02, 6.15), (0.9, 0, 0), 14);
            signs.Put((W - 0.9, 1.93, 5.8), (1.5, 0.18), -H, Plate("YOUR THINGS (MOST OF THEM)", 0x2e2218), 240);
            k.Box(0x2e2218, (0.02, 0.2, 1.54), (W - 0.888, 1.93, 5.8));
            // ---- the mugshot wall: stand here
            double mz = 6.6;
            k.Box(0xf4efe0, (0.03, 2.2, 1.7), (0.1, 1.22, mz));
            for (var i = 0; i < 9; i++)
                k.Box(0x22262e, (0.012, i % 2 != 0 ? 0.014 : 0.03, i % 2 != 0 ? 1.0 : 1.62), (0.122, 0.5 + i * 0.22, mz));
            for (var i_ = 0; i_ < 5; i_++)
            {
                var i = i_;
                signs.Put((0.129, 0.565 + i * 0.44, mz + 0.72), (0.16, 0.09), H, (x, w, h) =>
                    {
                        x.fillStyle = "#f4efe0";
                        x.FillRect(0, 0, w, h);
                        Words(x, $"{2 + i}FT", new List<double> { 0, 0, w, h }, "#22262e");
                    }, 300);
            }
            k.Box(BLACK, (0.05, 0.34, 1.7), (0.1, 2.52, mz));
            signs.Put((0.128, 2.52, mz), (1.64, 0.28), H, Plate("SMILE. IT'S FOREVER.", 0x1a1b22, 0xffe6a8), 260);
            foreach (var s in new List<double> { -1, 1 })
                k.Box(YELLOW, (0.26, 0.004, 0.1), (0.62, 0.006, mz + s * 0.1), (0, s * 0.15, 0));
            // The camera, on three legs, with a ring light somebody bought for it.
            for (var i = 0; i < 3; i++)
            {
                double a = i * 2.1;
                k.Tube(BLACK, (0.012, 0.012, 1.4), (2.3 + Math.Cos(a) * 0.17, 0.66, mz + Math.Sin(a) * 0.17), (Math.Sin(a) * -0.24, 0, Math.Cos(a) * 0.24), 5);
            }
            k.Box(BLACK, (0.16, 0.14, 0.2), (2.28, 1.42, mz));
            k.Tube(IRON, (0.05, 0.05, 0.1), (2.16, 1.42, mz), (0, 0, H), 12);
            lit.Add(0xfff4e0, 1.5, new TorusGeometry(0.2, 0.025, 6, 24).RotateY(H), (2.2, 1.42, mz));
            // Past guests.
            var past = new List<(double, double, double, string, double)> { (0xf0c8a8, 0x8a6a3a, 0x2f7a5a, "GARY", 1),
                (0x6e4630, 0x14110f, 0xb8433a, "GARY (2ND)", -1), (0xd1a07e, 0x9a9a96, 0x5a5a8a, "NOT GARY", 1), (0xe0b896, 0xb0522a, 0x24262c, "GARY", -1),
                (0x8a5a3c, 0x2a2018, 0xe0b52a, "MAYOR", 1), (0xf0c8a8, 0xe4e2dc, 0xc87ab0, "HIS MOM", -1) };
            past.ForEach((a_, i) =>
                {
                    var (skin, hair, top, name, mood) = a_;
                    Hang((0.095, 2.2 - (i / 3) * 0.66, 8.35 + (i % 3) * 0.56), (0.44, 0.54), H, Mugshot(skin, hair, top, name, mood), 330);
            });
            // ---- the bench with a rail to be cuffed to, and one pair still on it
            k.Box(BAR, (0.45, 0.06, 1.6), (0.32, 0.43, 9.8));
            foreach (var z in new List<double> { 9.1, 10.5 })
                k.Box(BAR, (0.36, 0.42, 0.06), (0.32, 0.21, z));
            k.Tube(STEEL, (0.02, 0.02, 1.5), (0.13, 0.72, 9.8), (H, 0, 0), 8);
            foreach (var u in new List<double> { 0, 1 })
                k.Add(Paint(STEEL), new TorusGeometry(0.05, 0.009, 5, 14), (0.15, 0.66 - u * 0.1, 9.4 + u * 0.03), (0, u != 0 ? 0.4 : H, 0));
            // ---- the front wall, from inside
            Hang((4.15, 1.75, D - 0.085), (1.1, 0.8), Math.PI, Notice("VISITING HOURS", "DON'T", 0xa03a2a));
            Hang((8.65, 1.75, D - 0.085), (0.9, 0.8), Math.PI, Notice("CHECKOUT 11 AM", "STRIP THE BED\nLEAVE THE SPOON", 0x32435a));
            signs.Put((2.55, 2.5, D - 0.075), (1.7, 0.28), Math.PI, Plate("COME BACK SOON", 0x1a2a2c, 0xaef0d0), 260);
            Camera(k, lit, W - 0.1, 2.75, 10.6, -2.2);
            Camera(k, lit, 0.1, 2.75, 4.0, 1.0);
            var @out = k.BakeRoom("set:jailRoom");
            @out.Add(Js.Cat<Object3D>(signs.Build().children, new List<Object3D> { lit.Build() }).ToArray());
            return @out;
        }
        public static readonly Table<Func<Group>> JAIL_PIECES = new Table<Func<Group>> { ["jailFront"] = Front, ["jailRoom"] = Room };
    }
}
