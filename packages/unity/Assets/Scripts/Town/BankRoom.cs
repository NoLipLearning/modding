using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using Shape = PaidLeave.Three.Shape;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.RoomKit;

namespace PaidLeave.Town
{
    public static partial class BankRoom
    {
        /// The Petty Cash Credit Union itself: marble, walnut and brass, a line of teller windows (one open),
        /// and a round vault door far too good for what is behind it. The pieces are part of the building and
        /// are drawn in the building's own coordinates (its corner at the origin, the street at z = 12), so
        /// `content/levels/bank.json` stands them at 0, 0. What blocks people and bullets is in that file too.
        /// Everything is baked into a few draws, and all the lettering is one picture.
        /// Everything in front of the counter: floor, walls, ceiling, columns, machines and the waiting corner.
        internal static Group Lobby()
        {
            var k = new PartKit();
            var lit = new Glow();
            var signs = new Signs();
            void Hang((double, double, double) at, (double, double) size, double ry, Action<Pen, double, double> draw, double? dots = null, double? hex = null)
            {
                Frame(k, at, size, ry, hex);
                signs.Put(at, size, ry, draw, dots ?? 260);
            }
            // ---- the floor: a green border, a runner of dark marble to each window, and the seal by the door
            PartKit Flat(double hex, double x0, double x1, double z0, double z1, double y = 0.006) => k.Box(hex, (x1 - x0, 0.004, z1 - z0), ((x0 + x1) / 2, y, (z0 + z1) / 2));
            foreach (var (x0, x1, z0, z1) in new List<(double, double, double, double)> { (0.5, 13.5, 11.2, 11.38), (0.5, 10.2, 7.15, 7.33), (0.5, 0.68, 7.33, 11.2),
                (13.32, 13.5, 3.6, 11.2), (10.02, 10.2, 3.6, 7.15), (10.2, 13.5, 3.6, 3.78) })
                Flat(GREEN, x0, x1, z0, z1);
            foreach (var x in new List<double> { 2.0, 3.4, 4.8, 9.2, 10.6, 12.0 })
            {
                foreach (var z in new List<double> { 8.0, 9.9 })
                    k.Add(Paint(GREEN), new BoxGeometry(0.3, 0.004, 0.3), (x, 0.006, z), (0, H / 2, 0));
            }
            k.Tube(BRASS, (0.98, 0.98, 0.004), (7, 0.006, 10.1), (0, 0, 0), 48);
            var seal = new CircleGeometry(0.93, 40).RotateX(-H);
            // ---- panelling and mouldings
            Panelling(k, (0.06, 0, 11.94), 8.85, 1.05, H);
            Panelling(k, (13.94, 0, 3.06), 8.85, 1.05, -H);
            foreach (var (x0, x1) in new List<(double, double)> { (4.86, 6.4), (7.6, 9.14), (12.86, 13.94), (0.06, 1.14) })
                Panelling(k, (x1, 0, 11.94), x1 - x0, 1.05, Math.PI);
            void Crown((double, double, double) dims, (double, double, double) at)
            {
                k.Box(MARBLE, (dims.Item1, 0.16, dims.Item3), (at.Item1, 3.12, at.Item3));
                k.Box(BRASS, (dims.Item1 + 0.01, 0.02, dims.Item3 + 0.01), (at.Item1, 3.03, at.Item3));
            }
            Crown((13.9, 0, 0.12), (7, 0, 11.88));
            Crown((13.9, 0, 0.12), (7, 0, 3.12));
            Crown((0.12, 0, 8.8), (0.12, 0, 7.5));
            Crown((0.12, 0, 8.8), (13.88, 0, 7.5));
            // ---- a coffered ceiling with lit panels in it
            foreach (var z in new List<double> { 7.2, 9.1, 11 })
                k.Box(MARBLE, (13.8, 0.12, 0.16), (7, 3.14, z));
            foreach (var x in new List<double> { 1.4, 4.2, 7, 9.8, 12.6 })
                k.Box(MARBLE, (0.16, 0.12, 4.7), (x, 3.14, 9.5));
            foreach (var x in new List<double> { 2.8, 5.6, 8.4, 11.2 })
            {
                foreach (var z in new List<double> { 8.15, 10.05 })
                {
                    k.Box(BRASS, (0.96, 0.03, 0.56), (x, 3.185, z));
                    lit.Add(0xffe9c0, 1.1, new BoxGeometry(0.86, 0.03, 0.46), (x, 3.178, z));
                }
            }
            foreach (var x in new List<double> { 11.2, 12.8 })
            {
                k.Box(BRASS, (0.8, 0.03, 0.5), (x, 3.185, 5.2));
                lit.Add(0xffe9c0, 1.1, new BoxGeometry(0.7, 0.03, 0.4), (x, 3.178, 5.2));
            }
            foreach (var x in new List<double> { 3.4, 10.6 })
            {
                Column(k, x, 8.9, 3.2, 0.21);
                // Somebody was told to be festive.
                for (var i = 0; i < 84; i++)
                {
                    double u = (double)i / 83;
                    double a = u * Math.PI * 7;
                    (double, double, double) at = (x + Math.Cos(a) * 0.235, 0.5 + u * 2.15, 8.9 + Math.Sin(a) * 0.235);
                    k.Add(Paint(i % 2 != 0 ? 0x2f6a3a : 0x3f7f45), new IcosahedronGeometry(0.05 + 0.012 * (i % 3), 0), at, (a, i, 0));
                    if (i % 8 == 2)
                        lit.Add(new List<double> { 0xff5040, 0xffd060, 0x60b0ff }[i % 3], 1.6, new SphereGeometry(0.022, 6, 5),
                            (x + Math.Cos(a) * 0.285, at.Item2, 8.9 + Math.Sin(a) * 0.285));
                }
            }
            // ---- left wall: the cash machine, the coin machine, what an account costs
            k.Box(GREEN, (0.62, 1.78, 0.8), (0.4, 0.89, 10.35));
            k.Box(BLACK, (0.04, 0.95, 0.66), (0.7, 1.15, 10.35));
            k.Box(STEEL, (0.2, 0.04, 0.6), (0.76, 0.92, 10.35), (0, 0, -0.15));
            for (var i = 0; i < 12; i++)
                k.Box(0xe8e4da, (0.025, 0.02, 0.035), (0.72 + (i % 4) * 0.03, 0.955 - (i % 4) * 0.004, 10.28 + Math.Floor((double)i / 4) * 0.055));
            k.Box(STEEL, (0.05, 0.05, 0.3), (0.72, 0.72, 10.35));
            signs.Put((0.725, 1.35, 10.35), (0.5, 0.36), H, (x, w, h) =>
                {
                    x.fillStyle = "#123a7a";
                    x.FillRect(0, 0, w, h);
                    Words(x, "OUT OF CASH\nTRY INSIDE", new List<double> { w * 0.06, h * 0.1, w * 0.88, h * 0.52 }, "#ffffff");
                    Words(x, "THIS MESSAGE: $3.50", new List<double> { w * 0.06, h * 0.7, w * 0.88, h * 0.2 }, "#ffd060");
            });
            signs.Put((0.715, 1.67, 10.35), (0.74, 0.17), H, Plate("CASH MACHINE"));
            k.Box(0x8a2a22, (0.56, 1.25, 0.72), (0.38, 0.625, 8.95));
            k.Box(BLACK, (0.03, 0.4, 0.56), (0.67, 0.95, 8.95));
            k.Tube(STEEL, (0.2, 0.1, 0.12), (0.42, 1.31, 8.95), (0, 0, 0), 16);
            for (var i = 0; i < 9; i++)
                k.Tube(i % 2 != 0 ? 0xb06a3a : STEEL, (0.035, 0.035, 0.008), (0.42 + 0.1 * Math.Cos(i * 2.4), 1.365 + (i % 3) * 0.007, 8.95 + 0.1 * Math.Sin(i * 2.4)), (i * 0.2, i, 0), 10);
            signs.Put((0.69, 0.95, 8.95), (0.52, 0.36), H, Notice("COIN COUNTER", "YOU KEEP 40%\nWE KEEP THE REST", 0x8a2a22));
            Hang((0.1, 1.95, 8.95), (1.0, 0.62), H, Notice("MINIMUM BALANCE $500", "UNDER THAT: $35 FEE\nOVER THAT: ALSO $35", GREEN));
            Hang((0.1, 1.95, 7.35), (1.1, 0.66), H, Notice("FREE CHECKING*", "*WE CHECK IF YOU\nHAVE MONEY. $12.", 0x8a5a1c));
            // ---- the writing desks: marble tops, slips, and pens nobody is trusted with
            foreach (var x in new List<double> { 3.5, 10.5 })
            {
                k.Box(DARKWOOD, (1.36, 0.1, 0.42), (x, 0.05, 10.75));
                k.Box(WALNUT, (1.3, 0.86, 0.36), (x, 0.5, 10.75));
                foreach (var s in new List<double> { -1, 1 })
                {
                    foreach (var u in new List<double> { -0.42, 0, 0.42 })
                        k.Box(PANEL, (0.34, 0.62, 0.02), (x + u, 0.5, 10.75 + s * 0.186));
                }
                k.Box(BRASS, (1.34, 0.02, 0.4), (x, 0.93, 10.75));
                k.Box(GREEN, (1.5, 0.05, 0.54), (x, 0.965, 10.75));
                k.Box(DARKWOOD, (0.9, 0.12, 0.14), (x, 1.05, 10.75));
                for (var i = 0; i < 4; i++)
                    k.Box(new List<double> { WHITE, 0xf0d0d0, 0xd0e4f0, 0xf4eec0 }[i], (0.18, 0.1, 0.1), (x - 0.33 + i * 0.22, 1.09, 10.75), (0.25, 0, 0));
                foreach (var s in new List<double> { -1, 1 })
                {
                    k.Tube(BRASS, (0.03, 0.04, 0.03), (x + s * 0.6, 1.005, 10.75), (0, 0, 0), 10);
                    for (var i = 0; i < 8; i++)
                        k.Add(Paint(STEEL), new SphereGeometry(0.008, 5, 4), (x + s * (0.58 - i * 0.022), 1.0, 10.8 + Math.Sin(i * 0.5) * 0.09));
                    k.Tube(BLACK, (0.009, 0.006, 0.15), (x + s * 0.36, 1.0, 10.9), (0, s * 0.6, H), 6);
                }
            }
            // ---- the waiting corner
            k.Box(0x6a2a22, (2.0, 0.012, 2.9), (12.75, 0.012, 9.5));
            k.Box(BRASS, (1.8, 0.014, 2.7), (12.75, 0.012, 9.5));
            k.Box(0x6a2a22, (1.72, 0.016, 2.62), (12.75, 0.012, 9.5));
            k.Box(WALNUT, (0.5, 0.05, 0.9), (12.2, 0.4, 9.5));
            foreach (var (dx, dz) in new List<(double, double)> { (-1, -1), (1, -1), (-1, 1), (1, 1) })
                k.Box(DARKWOOD, (0.05, 0.38, 0.05), (12.2 + dx * 0.2, 0.19, 9.5 + dz * 0.39));
            k.Box(0xc04a3a, (0.21, 0.012, 0.28), (12.2, 0.432, 9.3), (0, 0.3, 0));
            k.Box(0x3a6aa0, (0.21, 0.012, 0.28), (12.24, 0.444, 9.36), (0, -0.4, 0));
            k.Box(0xe0c060, (0.21, 0.012, 0.28), (12.16, 0.432, 9.76), (0, 0.1, 0));
            Plant(k, 13.5, 8.1, 0.4);
            Plant(k, 13.5, 11.0, 2.1);
            Hang((13.9, 1.95, 9.5), (1.5, 0.8), -H, Notice("NOW HIRING", "SECURITY GUARD\n(START TODAY)", 0x1c4a7a));
            Hang((13.9, 1.95, 7.2), (1.15, 0.8), -H, (x, w, h) =>
                {
                    x.fillStyle = Css(GREEN);
                    x.FillRect(0, 0, w, h);
                    Words(x, "DAYS SINCE LAST ROBBERY", new List<double> { w * 0.05, h * 0.06, w * 0.9, h * 0.16 }, "#ffffff");
                    x.fillStyle = Css(WHITE);
                    x.FillRect(w * 0.32, h * 0.28, w * 0.36, h * 0.5);
                    Words(x, "4", new List<double> { w * 0.34, h * 0.3, w * 0.3, h * 0.48 }, "#1d1d20");
                    x.strokeStyle = "#c02a22";
                    x.lineWidth = h * 0.05;
                    x.BeginPath();
                    x.MoveTo(w * 0.35, h * 0.74);
                    x.LineTo(w * 0.65, h * 0.32);
                    x.Stroke();
                    Words(x, "0", new List<double> { w * 0.7, h * 0.3, w * 0.2, h * 0.44 }, "#ff6a5a", "\"Comic Sans MS\", cursive");
                    Words(x, "RECORD: 11", new List<double> { w * 0.2, h * 0.83, w * 0.6, h * 0.12 }, "#f0cf7a");
            });
            // ---- the tree, and its price
            k.Tube(0x8a2a22, (0.2, 0.16, 0.26), (0.85, 0.13, 11.45), (0, 0, 0), 12);
            for (var i = 0; i < 4; i++)
                k.Tube(i % 2 != 0 ? 0x2f6a3a : 0x28583a, (0.02 + 0.03 * (3 - i), 0.44 - i * 0.085, 0.5), (0.85, 0.5 + i * 0.29, 11.45), (0, i, 0), 9);
            for (var i = 0; i < 16; i++)
            {
                var (y, a) = (0.36 + i * 0.07, i * 2.4);
                double r = 0.42 - (y - 0.3) * 0.27;
                lit.Add(new List<double> { 0xff5040, 0xffd060, 0x60b0ff, 0xff80c0 }[i % 4], 1.4, new SphereGeometry(0.027, 7, 5), (0.85 + Math.Cos(a) * r, y, 11.45 + Math.Sin(a) * r));
            }
            lit.Add(0xffe070, 1.8, new OctahedronGeometry(0.09), (0.85, 1.72, 11.45));
            // ---- over the street door
            Hang((7, 2.6, 11.915), (1.7, 0.3), Math.PI, Plate("THANK YOU FOR YOUR MONEY", 0x5a1c1c));
            Camera(k, lit, 0.1, 2.75, 11.8, 2.3);
            Camera(k, lit, 13.9, 2.75, 7.9, -H);
            var @out = k.BakeRoom("set:bankLobby");
            @out.Add(Js.Cat<Object3D>(signs.Build().children, new List<Object3D> { lit.Build() }).ToArray());
            var mat = new MeshBasicMaterial { map = SealTexture(), color = 0xd8d2c4, fog = true };
            var m = new Mesh(seal, mat);
            m.position.Set(7, 0.0095, 10.1);
            @out.Add(m);
            return @out;
        }
        /// The floor seal by the door: a coin with a hand in it. Read by someone walking in.
        internal static CanvasTexture SealTexture()
        {
            var c = new Page();
            c.width = c.height = 512;
            var x = c.GetContext();
            x.fillStyle = Css(GREEN);
            x.FillRect(0, 0, 512, 512);
            x.Translate(256, 256);
            x.strokeStyle = x.fillStyle = "#e8c56a";
            x.lineWidth = 8;
            foreach (var r in new List<double> { 246, 168 })
            {
                x.BeginPath();
                x.Arc(0, 0, r, 0, Math.PI * 2);
                x.Stroke();
            }
            x.font = $"900 44px {SERIF}";
            x.textAlign = "center";
            x.textBaseline = "middle";
            void Ring(string text, double start, double way)
            {
                double step = 0.176;
                text.Cut("").ForEach((ch, i) =>
                    {
                        x.Save();
                        x.Rotate(start + way * (i - (double)(text.Length - 1) / 2) * step);
                        x.Translate(0, -way * 207);
                        x.FillText(ch, 0, 0);
                        x.Restore();
                });
            }
            Ring("PETTY CASH", 0, 1);
            Ring("EST. RECENTLY", 0, -1);
            x.font = $"900 210px {SERIF}";
            x.FillText("¢", 0, 6);
            var t = new CanvasTexture(c);
            t.srgb = true;
            t.anisotropy = 8;
            return t;
        }
        /// Where the four windows are, along the counter.
        internal static readonly (double, double, double, double) WINDOWS = (1.3, 3.7, 6.1, 8.4);
        /// The counter and the four windows over it, the wall behind them, and the loan desk.
        internal static Group Tellers()
        {
            var k = new PartKit();
            var lit = new Glow();
            var signs = new Signs();
            var (L, R) = (0.06, 9.62);
            double len = R - L;
            double mid = (L + R) / 2;
            (double, double, double) At(double x, double y, double z) => (x, y, z);
            k.Box(GREEN, (len, 0.12, 0.6), At(mid, 0.06, 6.4));
            k.Box(WALNUT, (len, 0.76, 0.56), At(mid, 0.48, 6.4));
            k.Box(BRASS, (len, 0.018, 0.6), At(mid, 0.845, 6.4));
            k.Box(MARBLE, (len + 0.08, 0.06, 0.74), At(mid, 0.89, 6.42));
            k.Box(VEIN, (len + 0.082, 0.012, 0.742), At(mid, 0.885, 6.42));
            double n = 13;
            for (var i = 0; i < n; i++)
            {
                double x = L + ((i + 0.5) * len) / n;
                k.Box(DARKWOOD, (len / n - 0.1, 0.56, 0.012), At(x, 0.48, 6.685));
                k.Box(PANEL, (len / n - 0.18, 0.48, 0.03), At(x, 0.48, 6.69));
                k.Box(BRASS, (0.1, 0.1, 0.02), At(x, 0.48, 6.704), (0, 0, H / 2));
            }
            k.Box(PANEL, (0.03, 0.5, 0.4), At(R + 0.005, 0.48, 6.4));
            // A brass foot rail.
            k.Tube(BRASS, (0.018, 0.018, len - 0.2), At(mid, 0.2, 6.8), (0, 0, H), 8);
            for (var i = 0; i <= 6; i++)
                k.Box(BRASS, (0.03, 0.03, 0.12), At(L + 0.2 + ((len - 0.4) * i) / 6, 0.2, 6.75));
            // The canopy on its posts, and the fins between windows.
            foreach (var x in new List<double> { L + 0.05, 2.5, 4.9, 7.25, R - 0.05 })
            {
                k.Box(WALNUT, (0.05, 0.36, 0.5), At(x, 1.1, 6.38));
                k.Box(BRASS, (0.06, 0.02, 0.51), At(x, 1.285, 6.38));
                k.Tube(BRASS, (0.02, 0.02, 1.25), At(x, 1.9, 6.58), (0, 0, 0), 8);
                k.Add(Paint(BRASS), new SphereGeometry(0.036, 8, 6), At(x, 1.32, 6.58));
            }
            k.Box(WALNUT, (len + 0.1, 0.42, 0.34), At(mid, 2.72, 6.5));
            k.Box(BRASS, (len + 0.12, 0.025, 0.37), At(mid, 2.52, 6.5));
            k.Box(BRASS, (len + 0.12, 0.025, 0.37), At(mid, 2.92, 6.5));
            k.Box(DARKWOOD, (len + 0.18, 0.07, 0.42), At(mid, 2.965, 6.5));
            signs.Put((mid, 2.72, 6.676), (6.4, 0.32), 0, Plate("PETTY CASH CREDIT UNION", WALNUT), 200);
            // Lamps under the canopy.
            new List<double> { WINDOWS.Item1, WINDOWS.Item2, WINDOWS.Item3, WINDOWS.Item4 }.ForEach((x, i) =>
                {
                    k.Tube(BRASS, (0.03, 0.09, 0.07), At(x, 2.48, 6.5), (0, 0, 0), 12);
                    lit.Add(0xffe2a0, 1.6, new SphereGeometry(0.06, 10, 6), At(x, 2.435, 6.5));
                    var (label, back) = new List<(string, double)> { ("1: CLOSED", 0x5a1c1c), ("2: CLOSED", 0x5a1c1c), ("3: ON BREAK\nSINCE MAY", 0x5a1c1c),
                        ("4: OPEN\n(SORRY)", 0x1c4a2c) }[(int)i];
                    foreach (var s in new List<double> { -1, 1 })
                        k.Tube(BRASS, (0.006, 0.006, 0.14), At(x + s * 0.24, 2.44, 6.62), (0, 0, 0), 5);
                    k.Box(BRASS, (0.66, 0.26, 0.02), At(x, 2.26, 6.62));
                    signs.Put((x, 2.26, 6.632), (0.62, 0.22), 0, Plate(label, back, 0xffe9b0), 300);
                    // What is on the counter: a screen with its back to you, keys, a tray, a stamp, a pen on a chain.
                    k.Box(BLACK, (0.4, 0.27, 0.03), At(x + 0.62, 1.17, 6.3), (-0.12, 0.35, 0));
                    k.Tube(IRON, (0.02, 0.025, 0.14), At(x + 0.62, 0.99, 6.28), (0, 0, 0), 8);
                    k.Box(IRON, (0.2, 0.015, 0.15), At(x + 0.62, 0.928, 6.28));
                    k.Box(0xd8d4c8, (0.34, 0.02, 0.12), At(x + 0.12, 0.93, 6.17));
                    k.Box(STEEL, (0.34, 0.012, 0.2), At(x, 0.926, 6.6));
                    k.Box(IRON, (0.3, 0.014, 0.16), At(x, 0.927, 6.6));
                    k.Tube(BRASS, (0.03, 0.04, 0.03), At(x - 0.42, 0.935, 6.66), (0, 0, 0), 10);
                    for (var j = 0; j < 7; j++)
                        k.Add(Paint(STEEL), new SphereGeometry(0.008, 5, 4), At(x - 0.4 + j * 0.02, 0.93, 6.66 + Math.Sin(j * 0.6) * 0.04));
                    k.Tube(BLACK, (0.009, 0.006, 0.15), At(x - 0.2, 0.93, 6.69), (0, 0.2, H), 6);
                    // Coin rolls by one, a bowl of sweets by another, a counting machine, a bell.
                    if (i % 2 == 0)
                    {
                        for (var j = 0; j < 7; j++)
                            k.Tube(new List<double> { 0xb06a3a, 0x9ab0c0, 0x6a9a6a }[j % 3], (0.024, 0.024, 0.09),
                                At(x - 0.75 + (j % 4) * 0.055 + (j > 3 ? 0.027 : 0), 0.945 + (j > 3 ? 0.045 : 0), 6.42), (H, 0, 0), 8);
                    }
                    else
                    {
                        k.Add(Paint(0x9ac0d0), new SphereGeometry(0.1, 14, 8, 0, Math.PI * 2, H, H).Scale(1, 0.8, 1), At(x - 0.7, 1.0, 6.5));
                        for (var j = 0; j < 12; j++)
                            k.Add(Paint(new List<double> { 0xd83a3a, 0x3aa05a, 0xe0c040, 0x9050c0 }[j % 4]), new SphereGeometry(0.02, 6, 5),
                                At(x - 0.7 + 0.06 * Math.Cos(j * 2.4), 1.0 + (j % 3) * 0.012, 6.5 + 0.06 * Math.Sin(j * 2.4)));
                    }
            });
            k.Add(Paint(BRASS), new SphereGeometry(0.05, 12, 6, 0, Math.PI * 2, 0, H), At(8.0, 0.93, 6.62));
            // ---- the wall behind: tall panelling, cabinets, clocks, and the founder
            Panelling(k, (0.06, 0, 3.06), 3.56, 2.2, 0);
            Panelling(k, (6.42, 0, 3.06), 4.56, 2.2, 0);
            Panelling(k, (12.02, 0, 3.06), 1.92, 1.05, 0);
            for (var i = 0; i < 4; i++)
            {
                double x = 0.55 + i * 0.75;
                k.Box(WALNUT, (0.74, 0.84, 0.42), At(x, 0.42, 3.3));
                foreach (var y in new List<double> { 0.2, 0.44, 0.68 })
                {
                    k.Box(PANEL, (0.64, 0.2, 0.02), At(x, y, 3.515));
                    k.Box(BRASS, (0.14, 0.025, 0.03), At(x, y + 0.02, 3.53));
                }
            }
            k.Box(MARBLE, (3.04, 0.04, 0.46), At(1.67, 0.86, 3.31));
            // A counting machine, a stack of ledgers, a printer with a jam in it.
            k.Box(0xd8d4c8, (0.44, 0.2, 0.34), At(0.55, 0.98, 3.3));
            k.Box(WHITE, (0.24, 0.16, 0.01), At(0.55, 1.13, 3.34), (0.5, 0, 0.2));
            k.Box(IRON, (0.3, 0.26, 0.28), At(1.45, 1.01, 3.3));
            k.Box(0x7fa36a, (0.16, 0.05, 0.07), At(1.45, 1.165, 3.32));
            for (var i = 0; i < 5; i++)
                k.Box(new List<double> { 0x8a2a22, GREEN, 0x1c3a6a, 0x6a4a1c, 0x3a2a4a }[i], (0.32 - (i % 2) * 0.03, 0.05, 0.24), At(2.35, 0.905 + i * 0.051, 3.3),
                    (0, 0.1 * ((i % 3) - 1), 0));
            for (var i = 0; i < 3; i++)
            {
                double x = 9.05 + i * 0.52;
                k.Box(0x6c706a, (0.5, 1.3, 0.5), At(x, 0.65, 3.35));
                for (var j = 0; j < 4; j++)
                {
                    k.Box(0x868a82, (0.44, 0.27, 0.02), At(x, 0.2 + j * 0.31, 3.605));
                    k.Box(BRASS, (0.12, 0.02, 0.03), At(x, 0.24 + j * 0.31, 3.62));
                }
            }
            k.Box(PANEL, (0.4, 0.26, 0.3), At(9.1, 1.43, 3.33));
            k.Box(WHITE, (0.34, 0.06, 0.24), At(9.1, 1.58, 3.33), (0, 0.2, 0));
            var clocks = new List<(string, double, double)> { ("HERE", 4, 47), ("ALSO HERE", 4, 47), ("CAYMAN\nISLANDS", 5, 47) };
            clocks.ForEach((a_, i) =>
                {
                    var (place, h, m) = a_;
                    double x = 7.5 + i * 0.75;
                    k.Tube(BRASS, (0.2, 0.2, 0.05), At(x, 2.62, 3.1), (H, 0, 0), 24);
                    signs.Put((x, 2.62, 3.131), (0.24, 0.24), 0, Dial(h, m), 300);
                    signs.Put((x, 2.33, 3.12), (0.5, 0.15), 0, Plate(place), 300);
            });
            foreach (var (x, w, draw) in new List<(double, double, Action<Pen, double, double>)> { (0.85, 0.7, Founder),
                (2.55, 1.2, Notice("IF THIS IS A ROBBERY", "TAKE A NUMBER", 0x8a2a22)) })
            {
                Frame(k, (x, 2.68, 3.11), (w, 0.72), 0);
                signs.Put((x, 2.68, 3.112), (w, 0.72), 0, draw, 300);
            }
            // ---- the loan desk
            var (dx, dz) = (12.3, 5.2);
            k.Box(DARKWOOD, (1.5, 0.06, 0.8), At(dx, 0.03, dz));
            foreach (var s in new List<double> { -1, 1 })
            {
                k.Box(WALNUT, (0.4, 0.68, 0.74), At(dx + s * 0.52, 0.37, dz));
                foreach (var y in new List<double> { 0.2, 0.42, 0.62 })
                    k.Box(PANEL, (0.32, 0.18, 0.02), At(dx + s * 0.52, y, dz - 0.38));
            }
            k.Box(WALNUT, (0.7, 0.5, 0.05), At(dx, 0.45, dz + 0.32));
            k.Box(PANEL, (1.36, 0.46, 0.02), At(dx, 0.42, dz + 0.385));
            k.Box(DARKWOOD, (1.6, 0.05, 0.86), At(dx, 0.735, dz));
            k.Box(GREEN, (0.7, 0.008, 0.45), At(dx, 0.764, dz - 0.1));
            k.Box(BLACK, (0.42, 0.28, 0.03), At(dx - 0.5, 1.0, dz), (0, -0.5, 0));
            k.Tube(IRON, (0.02, 0.025, 0.12), At(dx - 0.5, 0.82, dz), (0, 0, 0), 8);
            k.Tube(BRASS, (0.07, 0.08, 0.02), At(dx + 0.6, 0.77, dz), (0, 0, 0), 12);
            k.Tube(BRASS, (0.01, 0.01, 0.28), At(dx + 0.6, 0.91, dz), (0, 0, 0), 6);
            k.Add(Paint(0x2f6a4a, 0.5), new CylinderGeometry(0.06, 0.07, 0.26, 12).RotateZ(H), At(dx + 0.6, 1.06, dz));
            for (var i = 0; i < 6; i++)
                k.Box(WHITE, (0.22, 0.012, 0.3), At(dx + 0.25, 0.77 + i * 0.013, dz - 0.05), (0, (i % 3) * 0.12, 0));
            k.Box(0xc02a22, (0.13, 0.002, 0.04), At(dx + 0.25, 0.8425, dz - 0.03), (0, 0.5, 0));
            k.Tube(DARKWOOD, (0.025, 0.03, 0.09), At(dx + 0.02, 0.81, dz + 0.1), (0, 0, 0), 10);
            k.Box(BRASS, (0.46, 0.13, 0.02), At(dx, 0.83, dz + 0.36), (-0.2, 0, 0));
            signs.Put((dx, 0.834, dz + 0.374), (0.44, 0.11), 0, Plate("LOANS (NO)", DARKWOOD), 400);
            Frame(k, (12.98, 2.3, 3.11), (1.5, 0.5), 0);
            signs.Put((12.98, 2.3, 3.112), (1.5, 0.5), 0, Notice("LOANS (NO)", "ASK US HOW. WE WILL ALSO SAY NO.", GREEN));
            Plant(k, 13.45, 3.6, 1.2);
            Camera(k, lit, 10.4, 2.8, 3.1, 0.3);
            var @out = k.BakeRoom("set:bankTellers");
            @out.Add(Js.Cat<Object3D>(signs.Build().children, new List<Object3D> { lit.Build() }).ToArray());
            return @out;
        }
        /// A portrait in oils of somebody who looks like he charges for it.
        internal static void Founder(Pen x, double w, double h)
        {
            x.fillStyle = "#3a2a20";
            x.FillRect(0, 0, w, h);
            void Blob(string color, double cx, double cy, double rx, double ry)
            {
                x.fillStyle = color;
                x.BeginPath();
                x.Ellipse(cx * w, cy * h, rx * w, ry * h, 0, 0, Math.PI * 2);
                x.Fill();
            }
            Blob("#22262e", 0.5, 0.86, 0.36, 0.24);
            Blob("#e9e2d2", 0.5, 0.7, 0.1, 0.12);
            Blob("#d8a080", 0.5, 0.42, 0.18, 0.23);
            Blob("#e6e0d2", 0.32, 0.4, 0.05, 0.12);
            Blob("#e6e0d2", 0.68, 0.4, 0.05, 0.12);
            Blob("#e6e0d2", 0.5, 0.53, 0.13, 0.035);
            Blob("#1d1d20", 0.43, 0.39, 0.02, 0.018);
            Blob("#1d1d20", 0.57, 0.39, 0.02, 0.018);
            x.strokeStyle = "#d8b050";
            x.lineWidth = w * 0.012;
            x.BeginPath();
            x.Arc(0.57 * w, 0.39 * h, 0.055 * w, 0, Math.PI * 2);
            x.Stroke();
            Words(x, "OUR FOUNDER (AT LARGE)", new List<double> { w * 0.05, h * 0.88, w * 0.9, h * 0.1 }, "#f0cf7a", SERIF);
        }
        /// The back office: lockers, the board, the water cooler, and the money that is not in the safe.
        internal static Group Office()
        {
            var k = new PartKit();
            var signs = new Signs();
            for (var i = 0; i < 5; i++)
            {
                double x = 1.55 + i * 0.4;
                k.Box(0x4a6a78, (0.38, 1.7, 0.4), (x, 0.85, 2.7));
                k.Box(0x5d8292, (0.33, 1.6, 0.02), (x, 0.86, 2.49), (0, i == 3 ? 0.5 : 0, 0));
                foreach (var y in new List<double> { 1.4, 1.46, 1.52 })
                    k.Box(0x32505c, (0.18, 0.012, 0.012), (x, y, 2.478));
            }
            k.Tube(WHITE, (0.17, 0.17, 0.95), (9.4, 0.475, 0.4), (0, 0, 0), 14);
            k.Add(Paint(0x8ac0dc, 0.4), new CylinderGeometry(0.15, 0.13, 0.4, 14), (9.4, 1.16, 0.4));
            k.Box(0x8a939c, (0.6, 0.72, 0.5), (6.7, 0.36, 0.42));
            k.Box(0xd8d4c8, (0.52, 0.22, 0.42), (6.7, 0.83, 0.42));
            k.Box(WHITE, (0.22, 0.004, 0.2), (6.7, 0.88, 0.7), (0.2, 0, 0));
            for (var i = 0; i < 5; i++)
                k.Box(0xb08a58, (0.42, 0.3, 0.34), (10.0 + (i % 3) * 0.46 - (i > 2 ? -0.2 : 0), 0.15 + (i > 2 ? 0.3 : 0), 0.32), (0, (i - 2) * 0.05, 0));
            Frame(k, (5.7, 1.75, 2.9), (1.4, 0.8), Math.PI, WALNUT);
            signs.Put((5.7, 1.75, 2.898), (1.4, 0.8), Math.PI, (x, w, h) =>
                {
                    x.fillStyle = "#b98a58";
                    x.FillRect(0, 0, w, h);
                    void Note(double l, double t, double nw, double nh, string c, string s)
                    {
                        x.fillStyle = c;
                        x.FillRect(l * w, t * h, nw * w, nh * h);
                        Words(x, s, new List<double> { (l + 0.015) * w, (t + 0.04) * h, (nw - 0.03) * w, (nh - 0.08) * h }, "#1d1d20");
                    }
                    Note(0.05, 0.08, 0.38, 0.36, "#f2efe6", "EMPLOYEE OF THE MONTH\n(POSITION OPEN)");
                    Note(0.5, 0.1, 0.42, 0.3, "#f4eea0", "SAFE CODE IS NOT\nON THIS BOARD");
                    Note(0.1, 0.54, 0.34, 0.36, "#f0c0c0", "GLENN DOES NOT\nWORK HERE NOW");
                    Note(0.54, 0.5, 0.36, 0.4, "#c8e0f0", "WHOEVER ATE MY\nLUNCH: IT WAS OLD");
            });
            var @out = k.BakeRoom("set:bankOffice");
            @out.Add(signs.Build().children.ToArray());
            return @out;
        }
        /// The street side: half columns and the brass plate by the door.
        internal static Group Front()
        {
            var k = new PartKit();
            var signs = new Signs();
            foreach (var x in new List<double> { 0.45, 5.45, 8.55, 13.55 })
                Column(k, x, 12.28, 2.75, 0.17);
            k.Box(MARBLE, (13.6, 0.2, 0.42), (7, 2.8, 12.26));
            k.Box(BRASS, (13.62, 0.025, 0.44), (7, 2.7, 12.26));
            k.Box(GREEN, (1.9, 0.02, 0.9), (7, 0.02, 12.65));
            var wreath = new TorusGeometry(0.17, 0.05, 6, 16);
            foreach (var x in new List<double> { 5.45, 8.55 })
            {
                k.Add(Paint(0x2f6a3a), wreath.Clone(), (x, 1.9, 12.49));
                k.Box(0xc02a22, (0.13, 0.07, 0.03), (x, 1.74, 12.54));
            }
            k.Box(BRASS, (0.66, 0.5, 0.03), (8.02, 1.5, 12.09));
            signs.Put((8.02, 1.5, 12.108), (0.6, 0.44), 0, Plate("HOURS\n10 TO 2\nCLOSED 11 TO 1"), 400);
            var @out = k.Bake("set:bankFront");
            @out.Add(signs.Build().children.ToArray());
            return @out;
        }
        /// Which bars of a clock digit are lit: top, upper left, upper right, middle, lower left, lower right, bottom.
        internal static readonly List<string> DIGITS = new List<string> { "1110111", "0010010", "1011101", "1011011", "0111010", "1101011", "1101111", "1010010", "1111111", "1111011" };
        internal static readonly List<(double, double, bool)> BARS = new List<(double, double, bool)> { (0, 0.05, true), (-0.026, 0.026, false), (0.026, 0.026, false),
            (0, 0, true), (-0.026, -0.026, false), (0.026, -0.026, false), (0, -0.05, true) };
        /// A red clock, `m:ss`, that is only redrawn when the second changes.
        internal static BankRoomClock Clock()
        {
            var group = new Group();
            // Every bar that is lit is one box of a single draw.
            var bars = new InstancedMesh(new BoxGeometry(1, 1, 0.006), Shine(0xff3b28, 2.4), 23);
            bars.castShadow = bars.receiveShadow = false;
            bars.frustumCulled = false;
            group.Add(bars);
            var m4 = new Matrix4();
            double was = -1;
            return new BankRoomClock { group = group, show = s =>
                {
                    double n = Math.Max(0, Math.Min(599, Math.Ceiling(s)));
                    if (n == was)
                        return;
                    was = n;
                    double i = 0;
                    void Put(double x, double y, double w, double h) => bars.SetMatrixAt(i++, m4.MakeScale(w, h, 1).SetPosition(x, y, 0));
                    foreach (var y in new List<double> { -0.022, 0.022 })
                        Put(-0.04, y, 0.012, 0.012);
                    new List<double> { Math.Floor(n / 60), Math.Floor((n % 60) / 10), n % 10 }.ForEach((d, k) => BARS.ForEach((a_, b) =>
                        {
                            var (bx, by, across) = a_;
                            if (DIGITS[(int)d][(int)b].ToString() == "1")
                                Put(new List<double> { -0.105, 0.03, 0.115 }[(int)k] + bx, by, across ? 0.044 : 0.011, across ? 0.011 : 0.044);
                    }));
                    bars.count = (int)i;
                    bars.instanceMatrix.needsUpdate = true;
                } };
        }
        internal static readonly double HOLE = 0.94;
        internal static readonly double MIDDLE = 1.3;
        internal static readonly double DEEP = 0.8;
        /// The walk-in vault's front: marble, a steel ring, and through it what the fuss was about.
        internal static Group VaultWall()
        {
            var k = new PartKit();
            var face = new Shape(new List<Vector2> { new Vector2(-1.36, 0), new Vector2(1.36, 0), new Vector2(1.36, 3.02), new Vector2(-1.36, 3.02) });
            face.holes.Push(new Path().Absarc(0, MIDDLE, HOLE, 0, Math.PI * 2, true));
            k.Add(Paint(MARBLE), new ExtrudeGeometry(face, new ExtrudeOptions { depth = DEEP, bevelEnabled = false, curveSegments = 28 }), (0, 0, 0));
            foreach (var s in new List<double> { -1, 1 })
            {
                k.Box(GREEN, (0.2, 2.6, 0.05), (s * 1.24, 1.32, DEEP + 0.02));
                k.Box(BRASS, (0.24, 0.05, 0.08), (s * 1.24, 2.64, DEEP + 0.03));
                k.Box(BRASS, (0.24, 0.05, 0.08), (s * 1.24, 0.14, DEEP + 0.03));
            }
            k.Box(GREEN, (2.76, 0.12, DEEP + 0.06), (0, 0.06, DEEP / 2 + 0.02));
            k.Box(BRASS, (2.78, 0.04, DEEP + 0.08), (0, 3.02, DEEP / 2 + 0.03));
            // The ring and its bolts.
            k.Add(Paint(STEEL), new TorusGeometry(HOLE + 0.07, 0.075, 8, 44).Scale(1, 1, 0.9), (0, MIDDLE, DEEP + 0.01));
            for (var i = 0; i < 20; i++)
            {
                double a = ((double)i / 20) * Math.PI * 2;
                k.Tube(BRASS, (0.02, 0.02, 0.04), (Math.Cos(a) * (HOLE + 0.07), MIDDLE + Math.Sin(a) * (HOLE + 0.07), DEEP + 0.08), (H, 0, 0), 8);
            }
            // Inside: a steel drum, a wall of deposit boxes, one shelf.
            k.Add(Paint(0x72726f), Inward(new CylinderGeometry(HOLE, HOLE, DEEP, 40, 1, true).RotateX(H)), (0, MIDDLE, DEEP / 2));
            k.Box(0x52524f, (1.9, 1.9, 0.02), (0, MIDDLE, 0.03));
            for (var i = 0; i < 8; i++)
            {
                for (var j = 0; j < 9; j++)
                {
                    var (x, y) = (-0.77 + i * 0.22, MIDDLE - 0.8 + j * 0.2);
                    if (Js.Hypot(x, y - MIDDLE) > HOLE - 0.02)
                        continue;
                    // Two of them are open, and empty.
                    var open = (i * 5 + j * 3) % 23 == 7;
                    k.Box(open ? BLACK : 0xb0b0ad, (0.195, 0.175, 0.02), (x, y, 0.05));
                    if (open)
                        k.Box(0xb0b0ad, (0.02, 0.175, 0.17), (x - 0.1, y, 0.13), (0, 0.4, 0));
                    else
                    {
                        k.Tube(BRASS, (0.016, 0.016, 0.02), (x - 0.04, y, 0.065), (H, 0, 0), 8);
                        k.Box(IRON, (0.07, 0.03, 0.006), (x + 0.03, y + 0.04, 0.062));
                    }
                }
            }
            k.Box(0x646462, (1.55, 0.03, 0.5), (0, 0.82, 0.35));
            for (var i = 0; i < 6; i++)
                k.Tube(0xb06a3a, (0.032, 0.032, 0.13), (-0.42 + (i % 3) * 0.075, 0.87 + Math.Floor((double)i / 3) * 0.058, 0.42), (H, 0, 0), 8);
            // The sandwich, in its bag, with a name on it, and the stapler.
            k.Box(0xe9dcb8, (0.24, 0.08, 0.2), (0.05, 0.88, 0.42), (0, 0.3, 0));
            k.Box(0x7fae4a, (0.246, 0.016, 0.206), (0.05, 0.88, 0.42), (0, 0.3, 0));
            k.Box(0xf6f0a0, (0.1, 0.004, 0.08), (0.05, 0.923, 0.42), (0, 0.3, 0));
            k.Box(0xb02a22, (0.2, 0.06, 0.06), (0.42, 0.87, 0.42), (0, -0.4, 0));
            k.Box(BLACK, (0.52, 0.22, 0.05), (0, 2.52, DEEP + 0.03));
            k.Box(BRASS, (0.58, 0.28, 0.03), (0, 2.52, DEEP + 0.02));
            Frame(k, (0, 2.83, DEEP + 0.05), (2.3, 0.26), 0);
            var signs = new Signs().Put((0, 2.83, DEEP + 0.052), (2.3, 0.26), 0, Plate("TIME LOCK: 10 MINUTES. WE CAN'T OPEN IT EITHER."), 440);
            var @out = k.BakeRoom("set:bankVault");
            @out.Add(signs.Build().children.ToArray());
            var lamp = new Glow().Add(0xfff0d0, 1.5, new BoxGeometry(0.8, 0.02, 0.06), (0, MIDDLE + 0.8, 0.3));
            @out.Add(lamp.Build());
            return @out;
        }
        public static readonly Table<Func<Table<object>, SetView>> BANK_ROOM = new Table<Func<Table<object>,
            SetView>> { ["bankLobby"] = _ => Lobby(), ["bankTellers"] = _ => Tellers(), ["bankOffice"] = _ => Office(), ["bankFront"] = _ => Front(),
            // A round vault door in a marble wall, its time lock counting down over it. Stands with its back on a wall.
            // `from` is where the clock starts, in seconds, when a scene sets it to `count`; `open` spins the wheel and
            // swings the door on what is really in there.
            ["bankVault"] = p =>
            {
                double from = p["from"] is double ? (double)p["from"] : 240;
                var group = VaultWall();
                var time = Clock();
                time.group.position.Set(0, 2.52, DEEP + 0.062);
                time.group.scale.SetScalar(1.25);
                group.Add(time.group);
                // The door, built round its own middle and hung from the right.
                var d = new PartKit();
                PartKit Disc(double hex, double r, double deep, double z) => d.Tube(hex, (r, r, deep), (0, 0, z), (H, 0, 0), 44);
                Disc(STEEL, HOLE - 0.03, 0.3, -0.1);
                Disc(STEEL, HOLE + 0.03, 0.1, 0.09);
                Disc(IRON, HOLE - 0.08, 0.02, 0.145);
                Disc(0xbababa, HOLE - 0.13, 0.03, 0.15);
                Disc(IRON, 0.46, 0.02, 0.17);
                Disc(STEEL, 0.42, 0.05, 0.18);
                PartKit Ring(double r, double t, double z) => d.Add(Paint(BRASS), new TorusGeometry(r, t, 6, 40), (0, 0, z));
                Ring(HOLE - 0.13, 0.014, 0.165);
                Ring(0.46, 0.014, 0.185);
                for (var i = 0; i < 12; i++)
                {
                    double a = ((i + 0.5) / 12) * Math.PI * 2;
                    var (c, s) = (Math.Cos(a), Math.Sin(a));
                    // Rivets on its face, bars out from the middle, and the bolts that go into the wall.
                    d.Add(Paint(BRASS), new SphereGeometry(0.026, 8, 6), (c * 0.72, s * 0.72, 0.17));
                    if (i % 2 != 0)
                        d.Box(STEEL, (0.26, 0.05, 0.03), (c * 0.6, s * 0.6, 0.175), (0, 0, a));
                    d.Tube(0xd8d8d6, (0.04, 0.04, 0.16), (c * (HOLE - 0.04), s * (HOLE - 0.04), -0.14), (0, 0, a - H), 10);
                }
                d.Tube(BLACK, (0.07, 0.07, 0.05), (-0.3, 0.0, 0.215), (H, 0, 0), 16);
                d.Tube(BRASS, (0.03, 0.03, 0.07), (-0.3, 0.0, 0.225), (H, 0, 0), 10);
                foreach (var y in new List<double> { -0.36, 0.36 })
                    d.Box(IRON, (0.5, 0.13, 0.08), (HOLE - 0.12, y, 0.17));
                d.Tube(IRON, (0.055, 0.055, 1.0), (HOLE + 0.12, 0, 0.14), (0, 0, 0), 12);
                // Its back, seen once it is open: the plate, the bars that drive the bolts, and the gears between them.
                Disc(IRON, HOLE - 0.12, 0.02, -0.255);
                Disc(0xb8b8b4, HOLE - 0.2, 0.02, -0.265);
                Disc(BRASS, 0.2, 0.05, -0.29);
                Disc(IRON, 0.1, 0.05, -0.32);
                for (var i = 0; i < 6; i++)
                {
                    double a = ((double)i / 6) * Math.PI * 2;
                    var (c, s) = (Math.Cos(a), Math.Sin(a));
                    d.Box(IRON, (0.5, 0.07, 0.04), (c * 0.46, s * 0.46, -0.29), (0, 0, a));
                    d.Tube(BRASS, (0.075, 0.075, 0.03), (c * 0.3, s * 0.3, -0.32), (H, 0, 0), 14);
                    d.Box(BRASS, (0.12, 0.1, 0.05), (c * 0.62, s * 0.62, -0.3), (0, 0, a));
                }
                var leaf = d.Bake("set:bankVault:door");
                leaf.position.x = -(HOLE + 0.12);
                var w = new PartKit();
                w.Add(Paint(BRASS), new TorusGeometry(0.25, 0.022, 8, 28), (0, 0, 0));
                for (var i = 0; i < 5; i++)
                {
                    double a = ((double)i / 5) * Math.PI * 2;
                    w.Tube(BRASS, (0.016, 0.016, 0.34), (Math.Sin(a) * 0.17, Math.Cos(a) * 0.17, 0), (0, 0, -a), 7);
                    w.Add(Paint(BRASS), new SphereGeometry(0.034, 8, 6), (Math.Sin(a) * 0.35, Math.Cos(a) * 0.35, 0));
                }
                w.Tube(BRASS, (0.06, 0.07, 0.14), (0, 0, -0.04), (H, 0, 0), 14);
                var wheel = w.Bake("set:bankVault:wheel");
                wheel.position.z = 0.29;
                leaf.Add(wheel);
                var door = new Group();
                door.position.Set(HOLE + 0.12, MIDDLE, DEEP);
                door.Add(leaf);
                group.Add(door);
                return new SetView { group = group, update = (set, since, _) =>
                    {
                        var open = set == "open";
                        double spin = open ? Math.Min(1, since / 0.9) : 0;
                        wheel.rotation.z = -spin * spin * (3 - 2 * spin) * 7;
                        double u = open ? Math.Max(0, Math.Min(1, (since - 0.8) / 2.2)) : 0;
                        door.rotation.y = 2.45 * u * u * (3 - 2 * u);
                        time.show(open ? 0 : set == "count" ? Math.Max(1, from - since) : from);
                    } };
            } };
    }

    public sealed class BankRoomClock
    {
        public Group group;
        public Action<double> show;
    }

}
