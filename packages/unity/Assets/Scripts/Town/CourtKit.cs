using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using Shape = PaidLeave.Three.Shape;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.RoomKit;

namespace PaidLeave.Town
{
    using Room = PaidLeave.Sim.Room;
    public static partial class CourtKit
    {
        /// The Municipal Court on Market St, in what used to be a tennis shop: a temple front that is only a front, and
        /// behind it one courtroom with Her Honor up on a chair at the far end. Drawn in the building's own coordinates
        /// (its corner at the origin, the street at z = 11); what blocks people and bullets is in
        /// `content/levels/courthouse.json`, and the people in it are in the sim's `residents.ts`.
        internal static readonly double W = 17;
        internal static readonly double D = 11;
        internal static readonly double MID = W / 2;
        internal static readonly double CARPET = 0x7a2f3a;
        internal static readonly double TEAL = 0x2f6f73;
        internal static readonly double FELT = 0xc8dc3a;
        /// A tennis ball. They keep turning up.
        internal static PartKit Ball(PartKit k, double x, double y, double z) => k.Add(Paint(FELT, 0.35), new SphereGeometry(0.035, 10, 7), (x, y, z));
        /// A fish, nose along -x, lying on its side at `at`.
        internal static void Fish(PartKit k, (double, double, double) b_, double hex = 0x7f9aa8, double turn = 0)
        {
            var (x, y, z) = b_;
            var body = new SphereGeometry(0.5, 14, 8).Scale(0.44, 0.09, 0.17);
            var tail = new ConeGeometry(0.1, 0.14, 4).Scale(1, 1, 0.25).RotateX(H).RotateY(-H).Translate(0.27, 0, 0);
            k.Add(Paint(hex), body, (x, y, z), (0, turn, 0));
            k.Add(Paint(hex), tail, (x, y, z), (0, turn, 0));
            var (c, s) = (Math.Cos(turn), Math.Sin(turn));
            k.Add(Paint(WHITE), new SphereGeometry(0.02, 8, 6), (x - 0.16 * c, y + 0.038, z + 0.16 * s));
            k.Add(Paint(BLACK), new SphereGeometry(0.011, 6, 5), (x - 0.16 * c, y + 0.054, z + 0.16 * s));
        }
        /// The street side: four columns, a pediment, and a pair of scales that has made up its mind.
        internal static Group Front()
        {
            var k = new PartKit();
            var signs = new Signs();
            var lit = new Glow();
            double step = 0xd8ccb0;
            // A floor of pale stone out to the columns, flat enough to walk over.
            k.Box(step, (11.6, 0.03, 1.9), (MID, 0.015, D + 1.0));
            k.Box(VEIN, (11.6, 0.032, 0.08), (MID, 0.016, D + 1.93));
            foreach (var x in new List<double> { 3.42, 6.62, 10.38, 13.58 })
                Column(k, x, 12.3, 4.4, 0.36);
            // What the columns hold up.
            k.Box(MARBLE, (11.7, 0.34, 1.75), (MID, 4.57, D + 0.88));
            k.Box(step, (11.9, 0.08, 1.95), (MID, 4.76, D + 0.94));
            k.Box(MARBLE, (11.7, 0.72, 1.7), (MID, 5.14, D + 0.86));
            k.Box(step, (12.3, 0.14, 2.1), (MID, 5.56, D + 1.0));
            Shape Gable(double w, double h) => new Shape(new List<Vector2> { new Vector2(-w / 2, 0), new Vector2(w / 2, 0), new Vector2(0, h) });
            k.Add(Paint(MARBLE), new ExtrudeGeometry(Gable(11.6, 1.95), new ExtrudeOptions { depth = 1.5, bevelEnabled = false }), (MID, 5.62, D + 0.1));
            double slope = Math.Atan2(1.95, 5.8);
            foreach (var s in new List<double> { -1, 1 })
                k.Box(step, (6.45, 0.2, 2.0), (MID + s * 2.98, 6.66, D + 1.0), (0, 0, -s * slope));
            // The scales, well down on one side. There is a coin in that pan.
            var (sy, sz) = (6.1, D + 1.66);
            k.Tube(BRASS, (0.035, 0.05, 0.95), (MID, sy + 0.12, sz), (0, 0, 0), 10);
            k.Add(Paint(BRASS), new SphereGeometry(0.08, 10, 8), (MID, sy + 0.62, sz));
            k.Tube(BRASS, (0.03, 0.03, 1.9), (MID, sy + 0.5, sz), (0, 0, H - 0.2), 8);
            foreach (var s in new List<double> { -1, 1 })
            {
                var (px, py) = (MID + s * 0.92, sy + 0.5 - s * 0.19);
                foreach (var u in new List<double> { -1, 1 })
                    k.Tube(BRASS, (0.008, 0.008, 0.36), (px + u * 0.1, py - 0.17, sz), (0, 0, u * 0.56), 5);
                k.Tube(BRASS, (0.24, 0.13, 0.07), (px, py - 0.36, sz), (0, 0, 0), 16);
            }
            k.Tube(0xe0b83a, (0.1, 0.1, 0.05), (MID + 0.92, sy + 0.02, sz), (0, 0, 0), 14);
            signs.Put((MID, 5.14, D + 1.716), (9.6, 0.56), 0, (x, w, h) =>
                {
                    x.fillStyle = Css(CARPET);
                    x.FillRect(0, 0, w, h);
                    Words(x, "MUNICIPAL COURT", new List<double> { w * 0.02, h * 0.06, w * 0.96, h * 0.9 }, "#ffe6a0", SERIF);
                }, 170);
            // Banners between the columns, and the old shop's name that nobody has scraped off.
            foreach (var (x, text) in new List<(double, string)> { (5.02, "NIGHT\nCOURT\n\n9 TO 5"), (11.98, "WALK IN\nGUILTY\n\nPARK\nFREE") })
            {
                k.Tube(BRASS, (0.02, 0.02, 1.3), (x, 4.28, D + 0.75), (0, 0, H), 8);
                signs.Put((x, 3.42, D + 0.76), (1.12, 1.64), 0, (c, w, h) =>
                    {
                        c.fillStyle = Css(CARPET);
                        c.FillRect(0, 0, w, h);
                        c.strokeStyle = "#e8c56a";
                        c.lineWidth = w * 0.03;
                        c.StrokeRect(w * 0.05, w * 0.05, w * 0.9, h - w * 0.1);
                        Words(c, text, new List<double> { w * 0.12, h * 0.08, w * 0.76, h * 0.84 }, "#f6e6b8", SERIF);
                });
                k.Box(DARKWOOD, (1.14, 1.66, 0.02), (x, 3.42, D + 0.742));
            }
            signs.Put((MID, 2.86, D + 0.085), (2.5, 0.42), 0, (x, w, h) =>
                {
                    x.fillStyle = Css(0xe9dcc0);
                    x.FillRect(0, 0, w, h);
                    x.globalAlpha = 0.4;
                    Words(x, "TENNIS SUPPLY", new List<double> { w * 0.03, h * 0.1, w * 0.94, h * 0.8 }, "#8a3a30");
            });
            // The door case, a lamp each side, the hours, and an ash bin.
            k.Box(WALNUT, (0.16, 2.3, 0.14), (7.76, 1.15, D + 0.1));
            k.Box(WALNUT, (0.16, 2.3, 0.14), (9.24, 1.15, D + 0.1));
            k.Box(WALNUT, (1.9, 0.22, 0.2), (MID, 2.32, D + 0.12));
            foreach (var x in new List<double> { 7.35, 9.65 })
            {
                k.Box(BRASS, (0.06, 0.3, 0.14), (x, 2.1, D + 0.12));
                lit.Add(0xffe2a0, 1.5, new SphereGeometry(0.13, 12, 9), (x, 2.32, D + 0.24));
            }
            Frame(k, (10.45, 1.55, D + 0.1), (0.72, 0.62), 0);
            signs.Put((10.45, 1.55, D + 0.102), (0.72, 0.62), 0, Notice("DRESS CODE", "PANTS", CARPET), 330);
            foreach (var s in new List<double> { -1, 1 })
            {
                double x = MID + s * 7.55;
                k.Box(step, (0.9, 0.5, 0.6), (x, 0.25, D + 0.45));
                k.Add(Paint(0x2f6a3a), new IcosahedronGeometry(0.42, 1).Scale(1, 0.9, 0.7), (x, 0.8, D + 0.45));
            }
            var @out = k.Bake("set:courtFront");
            @out.Add(Js.Cat<Object3D>(signs.Build().children, new List<Object3D> { lit.Build() }).ToArray());
            return @out;
        }
        /// A row chair for the jury: teal, tipped up when there is nobody in it.
        internal static void Juror(PartKit k, double z, bool used)
        {
            k.Box(IRON, (0.06, 0.42, 0.5), (0.5, 0.21, z));
            if (used)
                k.Box(TEAL, (0.5, 0.09, 0.56), (0.72, 0.43, z));
            else
                k.Box(TEAL, (0.1, 0.5, 0.56), (0.55, 0.68, z), (0, 0, 0.12));
            k.Box(0x265b5e, (0.1, 0.62, 0.56), (0.42, 0.82, z), (0, 0, 0.08));
            foreach (var s in new List<double> { -1, 1 })
                k.Box(DARKWOOD, (0.42, 0.05, 0.06), (0.66, 0.66, z + s * 0.33));
        }
        /// A bench with a low back, `w` long, sat on facing -z.
        internal static void Pew(PartKit k, double x, double z, double w)
        {
            k.Box(PANEL, (w, 0.07, 0.48), (x + w / 2, 0.415, z + 0.24));
            k.Box(WALNUT, (w, 0.52, 0.07), (x + w / 2, 0.69, z + 0.515));
            k.Box(DARKWOOD, (w, 0.05, 0.12), (x + w / 2, 0.955, z + 0.515));
            foreach (var u in new List<double> { 0.05, w / 2, w - 0.05 })
                k.Box(DARKWOOD, (0.09, 0.84, 0.56), (x + u, 0.42, z + 0.27));
        }
        /// The courtroom: the bench at the end of the aisle, and everything you pass on the way to it.
        internal static Group Room()
        {
            var k = new PartKit();
            var lit = new Glow();
            var signs = new Signs();
            void Hang((double, double, double) at, (double, double) size, double ry, Action<Pen, double, double> draw, double? dots = null, double? hex = null)
            {
                Frame(k, at, size, ry, hex);
                signs.Put(at, size, ry, draw, dots ?? 260);
            }
            // ---- floor: a runner up the aisle to the bench, on what is still a tennis court
            PartKit Flat(double hex, double x0, double x1, double z0, double z1, double y = 0.006) => k.Box(hex, (x1 - x0, 0.004, z1 - z0), ((x0 + x1) / 2, y, (z0 + z1) / 2));
            Flat(CARPET, MID - 0.75, MID + 0.75, 2.9, 7.26);
            foreach (var s in new List<double> { -1, 1 })
                Flat(BRASS, MID + s * 0.8 - 0.03, MID + s * 0.8 + 0.03, 2.9, 10.9);
            foreach (var (a, b, c, d) in new List<(double, double, double, double)> { (3.0, 3.06, 2.8, 7.1), (13.2, 13.26, 2.8, 7.1), (3.0, 7.7, 5.9, 5.96), (9.3, 13.26, 5.9, 5.96) })
                Flat(0xf4f0e2, a, b, c, d, 0.0055);
            Shade(k, 0, W, 0, 3.9);
            Shade(k, 13, 1.15, 3.8, 3.9);
            Shade(k, 15.15, 1.85, 3.8, 3.9);
            // ---- panelling, a moulding and lit panels in the ceiling
            Panelling(k, (0.06, 0, 10.94), 10.88, 1.1, H);
            Panelling(k, (16.94, 0, 3.86), 7.08, 1.1, -H);
            Panelling(k, (1.5, 0, 10.94), 1.44, 0.8, Math.PI);
            foreach (var (a, b) in new List<(double, double)> { (0.06, 5.4), (11.6, 12.94) })
                Panelling(k, (a, 0, 0.06), b - a, 1.1, 0);
            // Behind the bench it goes all the way up.
            Panelling(k, (5.4, 0, 0.06), 6.2, 2.45, 0);
            void Crown((double, double, double) dims, (double, double, double) at)
            {
                k.Box(MARBLE, (dims.Item1, 0.16, dims.Item3), (at.Item1, 3.11, at.Item3));
                k.Box(BRASS, (dims.Item1 + 0.01, 0.02, dims.Item3 + 0.01), (at.Item1, 3.02, at.Item3));
            }
            Crown((16.9, 0, 0.12), (MID, 0, 10.88));
            Crown((12.9, 0, 0.12), (6.5, 0, 0.12));
            Crown((0.12, 0, 10.8), (0.12, 0, 5.5));
            Crown((0.12, 0, 7.1), (16.88, 0, 7.4));
            foreach (var z in new List<double> { 2.6, 4.9, 7.2, 9.5 })
                k.Box(DARKWOOD, (16.8, 0.14, 0.18), (MID, 3.13, z));
            foreach (var x in new List<double> { 3.4, 6.8, 10.2, 13.6 })
            {
                foreach (var z in new List<double> { 3.75, 6.05, 8.35 })
                {
                    k.Box(BRASS, (1.3, 0.03, 0.62), (x, 3.185, z));
                    lit.Add(0xffe9c0, 1.1, new BoxGeometry(1.18, 0.03, 0.5), (x, 3.178, z));
                }
            }
            // ---- the bench
            double bz = 2.2;
            k.Box(DARKWOOD, (5.1, 0.12, 0.6), (MID, 0.06, bz));
            k.Box(WALNUT, (5.0, 1.08, 0.5), (MID, 0.6, bz));
            for (var i = 0; i < 5; i++)
            {
                double x = 6.5 + i;
                if (i == 2)
                    continue;
                k.Box(DARKWOOD, (0.84, 0.8, 0.012), (x, 0.6, bz + 0.256));
                k.Box(PANEL, (0.72, 0.68, 0.035), (x, 0.6, bz + 0.26));
                k.Box(BRASS, (0.12, 0.12, 0.02), (x, 0.6, bz + 0.285), (0, 0, H / 2));
            }
            foreach (var x in new List<double> { 6.03, 7.97, 9.03, 10.97 })
                k.Box(DARKWOOD, (0.1, 1.08, 0.05), (x, 0.6, bz + 0.265));
            k.Box(DARKWOOD, (5.16, 0.07, 0.68), (MID, 1.165, bz + 0.02));
            k.Box(BRASS, (5.17, 0.014, 0.69), (MID, 1.12, bz + 0.02));
            foreach (var x in new List<double> { 6.125, 10.875 })
            {
                k.Box(WALNUT, (0.25, 0.94, 1.0), (x, 0.53, 1.45));
                k.Box(DARKWOOD, (0.32, 0.06, 1.05), (x, 1.02, 1.45));
            }
            // The seal on it: scales, a racket, and the town's motto.
            k.Tube(BRASS, (0.36, 0.36, 0.04), (MID, 0.62, bz + 0.27), (H, 0, 0), 32);
            signs.Put((MID, 0.62, bz + 0.292), (0.5, 0.5), 0, (x, w, h) =>
                {
                    x.fillStyle = Css(CARPET);
                    x.FillRect(0, 0, w, h);
                    Words(x, "IN\nLUNCH\nWE TRUST", new List<double> { w * 0.08, h * 0.12, w * 0.84, h * 0.76 }, "#f0cf7a", SERIF);
                }, 340);
            // The chair: far too tall, so that she looks down on everybody.
            k.Box(DARKWOOD, (0.62, 0.72, 0.5), (MID, 0.36, 0.95));
            k.Box(CARPET, (0.64, 0.14, 0.56), (MID, 0.8, 0.95));
            k.Box(DARKWOOD, (0.8, 1.35, 0.1), (MID, 1.5, 0.62));
            k.Box(CARPET, (0.62, 1.1, 0.06), (MID, 1.48, 0.69));
            foreach (var s in new List<double> { -1, 1 })
            {
                k.Box(DARKWOOD, (0.08, 0.06, 0.5), (MID + s * 0.38, 1.14, 0.92));
                k.Box(DARKWOOD, (0.08, 0.34, 0.07), (MID + s * 0.38, 0.98, 1.12));
                k.Add(Paint(BRASS), new SphereGeometry(0.07, 10, 8), (MID + s * 0.36, 2.2, 0.62));
            }
            // On it: her name, the gavel, a stack of files, the lunch, a stamp with one word, a ball.
            k.Box(BRASS, (1.12, 0.2, 0.03), (MID, 1.31, bz + 0.2), (-0.15, 0, 0));
            signs.Put((MID, 1.312, bz + 0.22), (1.08, 0.16), 0, Plate("HON. B. LENIENT", DARKWOOD), 420);
            k.Tube(0x9a5a2c, (0.07, 0.075, 0.03), (7.62, 1.215, bz + 0.1), (0, 0, 0), 14);
            k.Tube(0x9a5a2c, (0.045, 0.045, 0.14), (7.6, 1.275, bz + 0.1), (H, 0.5, 0), 12);
            k.Tube(0x9a5a2c, (0.014, 0.014, 0.28), (7.76, 1.275, bz + 0.03), (0, 0.45, H), 8);
            for (var i = 0; i < 7; i++)
                k.Box(i % 3 != 0 ? 0xd9c48c : 0xc9a860, (0.34, 0.03, 0.26), (6.75, 1.215 + i * 0.031, bz), (0, ((i * 5) % 4) * 0.09 - 0.12, 0));
            k.Box(WHITE, (0.34, 0.012, 0.28), (9.72, 1.207, bz));
            k.Box(0xe9c98c, (0.24, 0.05, 0.13), (9.72, 1.235, bz), (0, 0.4, 0));
            k.Box(0x7fae4a, (0.25, 0.018, 0.14), (9.72, 1.268, bz), (0, 0.4, 0));
            k.Box(0xe9c98c, (0.24, 0.05, 0.13), (9.72, 1.3, bz), (0, 0.4, 0));
            k.Tube(0xc0392b, (0.05, 0.04, 0.17), (10.05, 1.285, bz - 0.05), (0, 0, 0), 12);
            k.Tube(WHITE, (0.006, 0.006, 0.1), (10.06, 1.41, bz - 0.05), (0, 0, 0.2), 5);
            k.Tube(DARKWOOD, (0.03, 0.036, 0.1), (9.2, 1.25, bz - 0.1), (0, 0, 0), 10);
            Ball(k, 10.5, 1.235, bz + 0.12);
            // Behind it, for whoever walks round: slippers, a heater, a crossword.
            foreach (var s in new List<double> { -1, 1 })
                k.Box(0xe88ab0, (0.11, 0.08, 0.26), (9.35 + s * 0.08, 0.04, 1.0 + s * 0.04), (0, 0.3, 0));
            k.Box(0xd8d4c8, (0.36, 0.4, 0.16), (7.3, 0.2, 1.72));
            lit.Add(0xff7a30, 1.5, new BoxGeometry(0.28, 0.26, 0.01), (7.3, 0.22, 1.635));
            k.Box(WHITE, (0.3, 0.006, 0.4), (6.6, 1.053, 1.45), (0, 0.2, 0));
            // On the wall: the motto, the clock, a flag each side.
            k.Box(0x1a1b22, (5.2, 0.42, 0.05), (MID, 2.76, 0.12));
            Frame(k, (MID, 2.76, 0.147), (5.1, 0.34), 0);
            signs.Put((MID, 2.76, 0.15), (5.1, 0.34), 0, Plate("JUSTICE, SCHEDULE PERMITTING", 0x1a1b22), 230);
            foreach (var (x, c) in new List<(double, double)> { (6.0, 0x2c5aa0), (11.0, 0xb8322a) })
            {
                k.Tube(BRASS, (0.16, 0.2, 0.08), (x, 0.04, 0.5), (0, 0, 0), 14);
                k.Tube(BRASS, (0.022, 0.022, 2.6), (x, 1.35, 0.5), (0, 0, 0), 8);
                k.Add(Paint(BRASS), new SphereGeometry(0.05, 8, 6), (x, 2.67, 0.5));
                for (var i = 0; i < 5; i++)
                {
                    double sway = Math.Sin(i * 1.9) * 0.05;
                    k.Box(c, (0.1, 1.15 - i * 0.08, 0.03), (x + 0.07 + i * 0.09, 1.98 - i * 0.05, 0.5 + sway), (0, i % 2 != 0 ? 0.5 : -0.5, 0));
                    k.Box(WHITE, (0.102, 0.14, 0.034), (x + 0.07 + i * 0.09, 2.16 - i * 0.05, 0.5 + sway), (0, i % 2 != 0 ? 0.5 : -0.5, 0));
                }
            }
            k.Tube(BRASS, (0.27, 0.27, 0.05), (4.6, 2.35, 0.1), (H, 0, 0), 24);
            signs.Put((4.6, 2.35, 0.13), (0.36, 0.36), 0, Dial(12, 58), 300);
            // ---- the witness box, with the big book in it (a phone book)
            k.Box(WALNUT, (1.5, 0.92, 0.1), (4.55, 0.46, 2.36));
            k.Box(PANEL, (1.24, 0.64, 0.03), (4.55, 0.46, 2.415));
            k.Box(WALNUT, (0.1, 0.92, 1.24), (3.86, 0.46, 1.7));
            k.Box(DARKWOOD, (1.62, 0.06, 0.2), (4.55, 0.95, 2.36));
            k.Box(DARKWOOD, (0.18, 0.06, 1.3), (3.86, 0.95, 1.7));
            signs.Put((4.55, 0.52, 2.432), (0.92, 0.22), 0, Plate("WITNESS", DARKWOOD), 300);
            k.Box(DARKWOOD, (0.5, 0.07, 0.5), (4.55, 0.43, 1.45));
            k.Box(DARKWOOD, (0.5, 0.6, 0.06), (4.55, 0.76, 1.22));
            foreach (var s in new List<double> { -1, 1 })
            {
                foreach (var u in new List<double> { -1, 1 })
                    k.Box(DARKWOOD, (0.05, 0.42, 0.05), (4.55 + s * 0.21, 0.21, 1.45 + u * 0.21));
            }
            k.Box(0xe8c23a, (0.3, 0.09, 0.22), (4.95, 1.025, 2.36), (0, 0.15, 0));
            k.Tube(IRON, (0.008, 0.008, 0.26), (4.2, 1.1, 2.36), (0.4, 0, 0), 6);
            k.Add(Paint(BLACK), new SphereGeometry(0.03, 8, 6), (4.2, 1.22, 2.31));
            // ---- the jury
            for (var i = 0; i < 5; i++)
                Juror(k, 3.75 + i * 0.85, i != 2 && i != 4);
            k.Box(WALNUT, (0.12, 0.8, 4.0), (2.525, 0.4, 5.0));
            k.Box(DARKWOOD, (0.22, 0.06, 4.06), (2.525, 0.83, 5.0));
            for (var i = 0; i < 5; i++)
                k.Box(PANEL, (0.03, 0.54, 0.62), (2.592, 0.42, 3.4 + i * 0.8));
            k.Box(WALNUT, (2.4, 0.8, 0.1), (1.26, 0.4, 3.06));
            k.Box(DARKWOOD, (2.4, 0.06, 0.18), (1.26, 0.83, 3.06));
            signs.Put((2.612, 0.44, 5.0), (0.6, 0.2), H, Plate("JURY\n(MOSTLY)", DARKWOOD), 320);
            // What they have been living on since Tuesday.
            k.Box(0xd9c48c, (0.36, 0.05, 0.36), (2.5, 0.885, 4.35), (0, 0.2, 0));
            k.Box(0xb8322a, (0.2, 0.006, 0.2), (2.5, 0.914, 4.35), (0, 0.2, 0));
            foreach (var (z, c) in new List<(double, double)> { (5.1, WHITE), (5.24, 0x9a5a2c), (6.5, WHITE) })
                k.Tube(c, (0.04, 0.03, 0.1), (2.52, 0.91, z), (0, 0, 0), 10);
            k.Box(0x4a6fa0, (0.5, 0.1, 0.9), (1.7, 0.05, 6.45), (0, 0.2, 0));
            k.Box(WHITE, (0.4, 0.1, 0.24), (1.75, 0.13, 6.12), (0, 0.25, 0));
            Hang((0.1, 1.85, 5.0), (1.5, 0.72), H, Notice("JURY DUTY", "YOU WERE OUTSIDE", TEAL));
            // ---- two tables, one of them ready
            foreach (var x in new List<double> { 6.5, 10.5 })
            {
                k.Box(WALNUT, (1.8, 0.07, 0.8), (x, 0.745, 4.575));
                k.Box(DARKWOOD, (1.82, 0.03, 0.82), (x, 0.7, 4.575));
                k.Box(PANEL, (1.6, 0.42, 0.04), (x, 0.46, 4.28));
                foreach (var s in new List<double> { -1, 1 })
                {
                    foreach (var u in new List<double> { -1, 1 })
                        k.Box(DARKWOOD, (0.09, 0.7, 0.09), (x + s * 0.82, 0.35, 4.575 + u * 0.32));
                }
            }
            void Chair(double x, double z, double ry)
            {
                var (s, c) = (Math.Sin(ry), Math.Cos(ry));
                k.Tube(IRON, (0.03, 0.03, 0.36), (x, 0.22, z), (0, 0, 0), 8);
                k.Tube(IRON, (0.05, 0.26, 0.05), (x, 0.04, z), (0, 0, 0), 5);
                k.Box(0x2b2f3a, (0.5, 0.1, 0.5), (x, 0.42, z), (0, ry, 0));
                k.Box(0x2b2f3a, (0.46, 0.55, 0.08), (x + s * 0.25, 0.78, z + c * 0.25), (0, ry, 0));
            }
            Chair(6.47, 5.55, 0.2);
            Chair(11.25, 5.85, 0.9);
            k.Box(0x1c3a6a, (0.92, 0.22, 0.03), (6.5, 0.89, 4.584));
            signs.Put((6.5, 0.89, 4.568), (0.9, 0.2), Math.PI, Plate("THE CITY", 0x1c3a6a, 0xdfeaff), 320);
            signs.Put((6.5, 0.89, 4.6), (0.9, 0.2), 0, Plate("THE CITY", 0x1c3a6a, 0xdfeaff), 320);
            k.Box(0x5a3a1c, (0.92, 0.22, 0.03), (10.5, 0.89, 4.584));
            signs.Put((10.5, 0.89, 4.6), (0.9, 0.2), 0, Plate("SOME GUY", 0x5a3a1c, 0xffe0b0), 320);
            signs.Put((10.5, 0.89, 4.568), (0.9, 0.2), Math.PI, Plate("SOME GUY", 0x5a3a1c, 0xffe0b0), 320);
            // The city's lawyer has left his jacket and a note. Some Guy has brought a carrier bag.
            for (var i = 0; i < 9; i++)
                k.Box(i % 2 != 0 ? WHITE : 0xd9c48c, (0.32, 0.035, 0.24), (5.95, 0.8 + i * 0.036, 4.7), (0, (i % 3) * 0.1, 0));
            k.Box(0x2a3450, (0.5, 0.42, 0.14), (6.47, 0.9, 5.8), (0.1, 0.2, 0));
            k.Box(0xf4eea0, (0.2, 0.004, 0.2), (7.0, 0.784, 4.75), (0, 0.3, 0));
            signs.Put((6.47, 0.94, 5.89), (0.34, 0.2), 0, Notice("BACK AT 3", "GO AHEAD", 0x2a3450), 500);
            k.Box(WHITE, (0.26, 0.3, 0.16), (9.85, 0.93, 4.72), (0, 0.3, 0));
            k.Box(0x2f8a4a, (0.264, 0.1, 0.164), (9.85, 0.95, 4.72), (0, 0.3, 0));
            // ---- the rail and its gate, hooked open
            foreach (var (x0, x1) in new List<(double, double)> { (3.2, 7.6), (9.4, 13.8) })
            {
                k.Box(DARKWOOD, (x1 - x0, 0.08, 0.17), ((x0 + x1) / 2, 0.83, 7.26));
                k.Box(DARKWOOD, (x1 - x0, 0.09, 0.12), ((x0 + x1) / 2, 0.05, 7.26));
                double n = Js.Round((x1 - x0) / 0.22);
                for (var i = 1; i < n; i++)
                {
                    double x = x0 + (i * (x1 - x0)) / n;
                    k.Tube(PANEL, (0.022, 0.034, 0.36), (x, 0.62, 7.26), (0, 0, 0), 8);
                    k.Tube(PANEL, (0.034, 0.022, 0.34), (x, 0.26, 7.26), (0, 0, 0), 8);
                }
                foreach (var x in new List<double> { x0, x1 })
                {
                    k.Box(WALNUT, (0.15, 0.92, 0.17), (x, 0.46, 7.26));
                    k.Add(Paint(BRASS), new SphereGeometry(0.075, 10, 8), (x, 0.98, 7.26));
                }
            }
            // ---- pews
            foreach (var z in new List<double> { 8.0, 9.35 })
            {
                foreach (var x in new List<double> { 3.0, 9.8 })
                    Pew(k, x, z, 4.2);
            }
            k.Box(0x3a6aa0, (0.24, 0.012, 0.32), (4.1, 0.456, 8.2), (0, 0.4, 0));
            k.Box(0x6a4a2a, (0.3, 0.2, 0.14), (10.25, 0.55, 8.2), (0, 0.2, 0));
            k.Tube(WHITE, (0.04, 0.03, 0.1), (13.2, 0.5, 9.6), (0, 0, 0), 10);
            Ball(k, 5.2, 0.036, 8.8);
            Ball(k, 12.6, 0.036, 6.4);
            // ---- by the door: take a number, leave a gun
            k.Box(0xc9402f, (0.42, 1.1, 0.42), (0.53, 0.55, 9.78));
            k.Box(WHITE, (0.46, 0.26, 0.46), (0.53, 1.23, 9.78));
            k.Box(BLACK, (0.02, 0.05, 0.22), (0.77, 1.18, 9.78));
            k.Box(WHITE, (0.14, 0.004, 0.12), (0.83, 1.17, 9.78), (0, 0, -0.5));
            signs.Put((0.748, 0.72, 9.78), (0.36, 0.42), H, Notice("TAKE A NUMBER", "NEXT:\n131", 0x1a1b22), 420);
            for (var i = 0; i < 9; i++)
                k.Box(WHITE, (0.1, 0.003, 0.07), (0.95 + (i % 3) * 0.17, 0.006, 9.5 + ((i * 7) % 5) * 0.13), (0, i, 0));
            k.Box(0x1a1b22, (0.08, 0.66, 1.3), (0.12, 2.35, 9.78));
            signs.Put((0.166, 2.35, 9.78), (1.24, 0.6), H, (x, w, h) =>
                {
                    x.fillStyle = "#14151a";
                    x.FillRect(0, 0, w, h);
                    Words(x, "NOW SERVING", new List<double> { w * 0.06, h * 0.05, w * 0.88, h * 0.26 }, "#ffe6a8");
                    Words(x, "41", new List<double> { w * 0.2, h * 0.3, w * 0.6, h * 0.66 }, "#ff5a4a");
            });
            k.Box(WALNUT, (0.4, 0.9, 0.4), (9.95, 0.45, 10.55));
            k.Box(DARKWOOD, (0.46, 0.05, 0.46), (9.95, 0.92, 10.55));
            k.Add(Paint(0x9ac0d0), new SphereGeometry(0.21, 16, 8, 0, Math.PI * 2, H, H), (9.95, 1.15, 10.55));
            // Two guns, some mints, and somebody's keys.
            foreach (var (dx, a) in new List<(double, double)> { (-0.05, 0.4), (0.07, 2.3) })
            {
                k.Box(BLACK, (0.2, 0.05, 0.035), (9.95 + dx, 1.17, 10.55), (0.3, a, 0.15));
                k.Box(BLACK, (0.05, 0.12, 0.034), (9.95 + dx + 0.07 * Math.Cos(a), 1.13, 10.55 - 0.07 * Math.Sin(a)), (0.3, a, 0.15));
            }
            for (var i = 0; i < 9; i++)
                k.Add(Paint(i % 2 != 0 ? 0xd83a3a : WHITE), new SphereGeometry(0.022, 6, 5), (9.95 + 0.12 * Math.Cos(i * 2.4), 1.12, 10.55 + 0.12 * Math.Sin(i * 2.4)));
            signs.Put((9.95, 0.6, 10.345), (0.34, 0.34), Math.PI, Notice("GUNS", "IN BOWL\nTAKE A MINT", CARPET), 480);
            signs.Put((9.745, 0.6, 10.55), (0.34, 0.34), -H, Notice("GUNS", "IN BOWL\nTAKE A MINT", CARPET), 480);
            // ---- the right wall: the exhibits, the fountain, the prices
            k.Box(WALNUT, (0.74, 0.06, 2.1), (16.57, 0.77, 5.55));
            foreach (var z in new List<double> { 4.6, 6.5 })
            {
                foreach (var x in new List<double> { 16.28, 16.86 })
                    k.Box(DARKWOOD, (0.07, 0.75, 0.07), (x, 0.375, z));
            }
            k.Box(0xd8e4ec, (0.5, 0.02, 0.34), (16.55, 0.81, 4.9));
            Fish(k, (16.55, 0.86, 4.9), 0x7f9aa8, H);
            k.Box(WHITE, (0.24, 0.005, 0.34), (16.55, 0.803, 5.55), (0, 0.15, 0));
            k.Box(0xd8e4ec, (0.5, 0.02, 0.34), (16.55, 0.81, 6.18));
            Fish(k, (16.55, 0.86, 6.18), 0x7f9aa8, -H);
            foreach (var (z, t) in new List<(double, string)> { (4.9, "EXHIBIT A"), (5.55, "GIFT\nRECEIPT"), (6.18, "EXHIBIT B\n(SAME FISH)") })
            {
                k.Box(BRASS, (0.02, 0.17, 0.42), (16.24, 0.885, z));
                signs.Put((16.226, 0.885, z), (0.4, 0.15), -H, Notice(t.Cut("\n")[0], t.Cut("\n").At(1) ?? "FISH", CARPET), 480);
            }
            Hang((16.9, 1.95, 5.55), (1.7, 0.78), -H, Notice("TODAY", "GUILTY $40    VERY GUILTY $80\nNOT GUILTY: SEE CLERK $120", CARPET), 230);
            Hang((16.9, 1.95, 8.2), (0.9, 0.62), -H, Notice("NO SPITTING", "NEW FOUNTAIN SOON", TEAL));
            Hang((16.9, 1.95, 9.9), (0.86, 0.86), -H, Notice("LOST", "ONE LAWYER\nLAST SEEN\nPARKING", 0x1c3a6a));
            Plant(k, 16.5, 10.45, 0.6);
            Plant(k, 0.45, 8.6, 1.9);
            Plant(k, 12.55, 0.55, 2.7);
            signs.Put((14.65, 2.42, 3.866), (1.1, 0.22), 0, Plate("CHAMBERS (NAPPING)", DARKWOOD), 320);
            Camera(k, lit, 0.1, 2.75, 7.6, H);
            Camera(k, lit, 16.9, 2.75, 10.6, -2.2);
            Hang((MID, 2.62, 10.915), (2.0, 0.32), Math.PI, Plate("THANK YOU FOR PLEADING", 0x5a1c1c), 260);
            var @out = k.BakeRoom("set:courtRoom");
            @out.Add(Js.Cat<Object3D>(signs.Build().children, new List<Object3D> { lit.Build() }).ToArray());
            return @out;
        }
        internal static readonly List<string> VERDICTS = new List<string> { "GUILTY", "LUNCH", "GUILTY", "$40", "GUILTY", "SPIN AGAIN", "GUILTY", "HIS BROTHER" };
        /// How it is really decided.
        internal static void WheelFace(Pen x, double w, double h)
        {
            x.fillStyle = Css(DARKWOOD);
            x.FillRect(0, 0, w, h);
            x.Translate(w / 2, h / 2);
            double r = w * 0.48;
            VERDICTS.ForEach((v, i) =>
                {
                    double step = (Math.PI * 2) / VERDICTS.Count;
                    x.fillStyle = v == "GUILTY" ? "#b8322a" : new List<string> { "#2f6f73", "#e0b52a", "#f2efe6", "#3a6aa0" }[(int)((i - 1) / 2)];
                    x.BeginPath();
                    x.MoveTo(0, 0);
                    x.Arc(0, 0, r, (i - 0.5) * step - H, (i + 0.5) * step - H);
                    x.Fill();
                    x.Save();
                    x.Rotate(i * step);
                    Words(x, v, new List<double> { -r * 0.33, -r * 0.92, r * 0.66, r * 0.26 }, v == "$40" || v == "SPIN AGAIN" ? "#1d1d20" : "#ffffff");
                    x.Restore();
            });
        }
        /// Her chambers: a couch with a blanket, a putting green, the last of the tennis stock, and the wheel.
        internal static Group Chambers()
        {
            var k = new PartKit();
            var lit = new Glow();
            var signs = new Signs();
            Panelling(k, (13.06, 0, 0.06), 3.88, 1.1, 0);
            Panelling(k, (16.94, 0, 0.06), 3.68, 1.1, -H);
            k.Box(BRASS, (1.0, 0.03, 0.6), (15, 3.185, 1.9));
            lit.Add(0xffe9c0, 1.1, new BoxGeometry(0.88, 0.03, 0.48), (15, 3.178, 1.9));
            // The wheel, on the back wall where the door frames it.
            k.Tube(BRASS, (0.72, 0.72, 0.05), (14.5, 1.9, 0.12), (H, 0, 0), 40);
            var wheel = new CircleGeometry(0.67, 40);
            for (var i = 0; i < 16; i++)
            {
                double a = ((double)i / 16) * Math.PI * 2;
                k.Tube(BRASS, (0.018, 0.018, 0.07), (14.5 + Math.Cos(a) * 0.69, 1.9 + Math.Sin(a) * 0.69, 0.17), (H, 0, 0), 6);
            }
            k.Tube(BRASS, (0.07, 0.07, 0.07), (14.5, 1.9, 0.17), (H, 0, 0), 14);
            k.Add(Paint(WHITE), new ConeGeometry(0.06, 0.18, 4), (14.5, 2.62, 0.18), (Math.PI, 0, 0));
            signs.Put((14.5, 2.88, 0.075), (1.2, 0.2), 0, Plate("PRECEDENT", DARKWOOD), 320);
            // A couch and a blanket.
            k.Box(0x4a5a3a, (0.68, 0.36, 2.0), (13.42, 0.24, 1.9));
            k.Box(0x3f4d32, (0.18, 0.72, 2.0), (13.16, 0.42, 1.9));
            foreach (var z in new List<double> { 0.98, 2.82 })
                k.Box(0x3f4d32, (0.68, 0.56, 0.18), (13.42, 0.3, z));
            k.Box(0xc0503a, (0.6, 0.07, 1.1), (13.48, 0.45, 2.1), (0, 0.06, 0));
            k.Box(0xd8b04a, (0.61, 0.074, 0.16), (13.48, 0.45, 2.2), (0, 0.06, 0));
            k.Box(WHITE, (0.4, 0.13, 0.32), (13.46, 0.5, 1.25), (0, 0.1, 0.1));
            // The putting green.
            k.Box(0x3f8a4a, (0.5, 0.012, 2.4), (14.75, 0.01, 1.9));
            k.Tube(BLACK, (0.06, 0.06, 0.004), (14.75, 0.018, 0.9), (0, 0, 0), 16);
            k.Tube(WHITE, (0.008, 0.008, 0.5), (14.75, 0.27, 0.9), (0, 0, 0), 6);
            k.Box(0xb8322a, (0.16, 0.1, 0.008), (14.84, 0.46, 0.9));
            foreach (var (x, z) in new List<(double, double)> { (14.68, 2.7), (14.82, 1.3), (14.95, 0.7) })
                k.Add(Paint(WHITE), new SphereGeometry(0.022, 8, 6), (x, 0.036, z));
            k.Tube(STEEL, (0.01, 0.01, 0.95), (13.12, 0.5, 3.45), (0.1, 0, 0.06), 6);
            k.Box(IRON, (0.13, 0.04, 0.05), (13.16, 0.04, 3.5));
            // The coffee, a bin of robes, and what the shop left behind.
            k.Box(WALNUT, (1.6, 0.94, 0.4), (16.1, 0.47, 0.3));
            k.Box(DARKWOOD, (1.66, 0.06, 0.46), (16.1, 0.97, 0.3));
            foreach (var x in new List<double> { 15.7, 16.5 })
                k.Box(PANEL, (0.68, 0.7, 0.03), (x, 0.5, 0.505));
            k.Box(WHITE, (0.36, 0.3, 0.3), (16.5, 1.15, 0.3));
            k.Box(BLACK, (0.26, 0.2, 0.02), (16.46, 1.15, 0.455));
            for (var i = 0; i < 5; i++)
                k.Box(0xb08a58, (0.58, 0.32, 0.48), (16.55, 0.16 + (i % 3) * 0.33, i < 3 ? 2.78 : 3.3), (0, (i - 2) * 0.05, 0));
            foreach (var (y, z) in new List<(double, double)> { (0.16, 2.78), (0.49, 2.78), (0.16, 3.3) })
                signs.Put((16.235, y, z), (0.4, 0.2), -H, Notice("BALLS", "144 PCS", 0x8a3a30, 0xd9b888), 260);
            foreach (var (i, z) in new List<double> { 2.55, 2.9 }.Entries())
            {
                var (y, hoop) = (1.35, new TorusGeometry(0.15, 0.016, 6, 20).Scale(0.82, 1, 1));
                k.Add(Paint(i != 0 ? 0xb8322a : 0x2f7fd0), hoop, (16.82, y + 0.22, z), (0, H, 0));
                k.Add(Paint(WHITE), new CircleGeometry(0.13, 16).Scale(0.82, 1, 1), (16.815, y + 0.22, z), (0, -H, 0));
                k.Tube(BLACK, (0.016, 0.016, 0.3), (16.82, y - 0.08, z), (0, 0, 0), 7);
            }
            foreach (var (x, z) in new List<(double, double)> { (16.0, 2.3), (15.9, 3.4), (16.02, 1.4) })
                Ball(k, x, 0.036, z);
            var @out = k.BakeRoom("set:courtChambers");
            @out.Add(Js.Cat<Object3D>(signs.Build().children, new List<Object3D> { lit.Build() }).ToArray());
            var c = new Page();
            c.width = c.height = 512;
            WheelFace(c.GetContext(), 512, 512);
            var map = new CanvasTexture(c);
            map.srgb = true;
            var m = new Mesh(wheel, new MeshBasicMaterial { map = map, color = 0xe6e2da, fog = true });
            m.position.Set(14.5, 1.9, 0.152);
            @out.Add(m);
            return @out;
        }
        /// The white collar over a judge's robe, on the chest of whoever wears it.
        public static Group JudgeCollar()
        {
            var k = new PartKit();
            foreach (var s in new List<double> { -1, 1 })
                k.Box(WHITE, (0.055, 0.17, 0.02), (s * 0.034, 0.36, 0.175), (-0.12, 0, s * 0.12));
            k.Box(WHITE, (0.15, 0.04, 0.03), (0, 0.45, 0.155), (-0.12, 0, 0));
            return k.Build("judgeCollar", false);
        }
        public static readonly Table<Func<Group>> COURT_PIECES = new Table<Func<Group>> { ["courtFront"] = Front, ["courtRoom"] = Room, ["courtChambers"] = Chambers };
    }
}
