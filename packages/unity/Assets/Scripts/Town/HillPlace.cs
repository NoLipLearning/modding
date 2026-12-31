using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.LibraryPlace;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.Terrain;
using static PaidLeave.Town.TicketPlace;

namespace PaidLeave.Town
{
    public static partial class HillPlace
    {
        internal static double Num(object v, double @or) => ((v is double) ? ((double)v) : @or);
        internal static double Jit(double i, double k)
        {
            double v = V8.Sin(i * 73.3 + k * 219.1) * 43758.5453;
            return v - Math.Floor(v);
        }
        /// Finished, with whatever was sunk into the ground (roots, the feet of stones) cut off flat just under it.
        internal static Group Done(Batch b, string name)
        {
            var g = TicketPlace.Done(b, name);
            g.Traverse(o =>
                {
                    var at = (o as Mesh)?.geometry?.attributes["position"];
                    if (at != null)
                    {
                        for (var i = 0; i < at.count; i++)
                        {
                            if (at.GetY(i) < -0.02)
                                at.SetY(i, -0.02);
                        }
                    }
            });
            return g;
        }
        internal static readonly (double, double, double, double, double) LEAVES = (0xb08a3c, 0x96553a, 0xc2a04a, 0x7d4434, 0x8f7038);
        /// What lies on the ground has gone redder and browner.
        internal static readonly (double, double, double, double, double) FALLEN = (0x7c4d42, 0x8c6350, 0x684238, 0xa38a5c, 0x5e463a);
        internal static readonly (double, double) PINE = (0x3c4a38, 0x44543c);
        internal static readonly (double, double, double) BARK = (0x4b4742, 0x5a554e, 0x423e3a);
        internal static readonly (double, double, double) ROCK = (0x77786f, 0x686a63, 0x858479);
        internal static readonly (double, double) MOSS = (0x5c6b38, 0x4c5c30);
        internal static readonly double CONCRETE = 0x9b9a92;
        internal static readonly double GREY_BOARD = 0x8c8a86;
        internal static readonly double GREEN_ROOF = 0x3f6250;
        internal static readonly double WHITE = 0xe9e7df;
        internal static readonly double GLASS = 0x26333c;
        /// One tree in October: thin and crooked, with what leaves are left; one in five is a pine, and many are bare.
        internal static void Autumn(Batch b, double x, double y, double z, double h, double seed)
        {
            var bark = Toon(Js.Of(BARK, (int)(seed % 3)));
            double r = 0.05 + h * 0.009;
            if (seed % 5 == 2)
            {
                b.Add(bark, new CylinderGeometry(r * 0.5, r, h, 6, 1, true), x, y + h / 2 - 0.1, z);
                for (var i = 0; i < 5; i++)
                {
                    double k = (double)i / 5;
                    b.Add(Toon(Js.Of(PINE, (int)((seed + i) % 2))), new ConeGeometry(h * 0.19 * (1.1 - k), h * 0.24, 7), x, y + h * (0.24 + k * 0.72), z, new AddOptions { ry = seed + i });
                }
                return;
            }
            double lean = (Jit(seed, 1) - 0.5) * 0.12;
            double TopAt(double u) => -lean * h * (u - 0.5);
            b.Add(bark, new CylinderGeometry(r * 0.35, r, h, 6, 1, true), x, y + h / 2 - 0.1, z, new AddOptions { rz = lean });
            var bare = seed % 3 == 1;
            for (var i = 0; i < 7; i++)
            {
                double a = seed * 2.1 + i * 2.4;
                double u = 0.4 + i * 0.085;
                double len = h * (0.3 - i * 0.025);
                var (cx, cz) = (Math.Cos(a), Math.Sin(a));
                b.Add(bark, new CylinderGeometry(r * 0.08, r * 0.3, len, 3, 1, true), x + TopAt(u) + cx * len * 0.36, y + h * u + len * 0.33, z + cz * len * 0.36,
                    new AddOptions { ry = -a, rz = -0.82 });
                if (bare)
                    continue;
                // A handful of leaves out at the end of each arm.
                double s = h * (0.065 + Jit(seed, 10 + i) * 0.045);
                b.Add(Toon(Js.Of(LEAVES, (int)((seed + ((i >> 1))) % 5))), new IcosahedronGeometry(s, 0).Scale(1.35, 0.75, 1.35), x + TopAt(u) + cx * len * 0.72,
                    y + h * u + len * 0.68, z + cz * len * 0.72, new AddOptions { ry = a, rx = a });
            }
        }
        /// A low yellow bush, the sort that stands at the edge of a wood.
        internal static void Brush(Batch b, double x, double y, double z, double seed)
        {
            for (var i = 0; i < 4; i++)
            {
                double s = 0.28 + Jit(seed, 20 + i) * 0.3;
                b.Add(Toon(Js.Of(LEAVES, (seed + i) % 3 != 0 ? 2 : 0)), new IcosahedronGeometry(s, 0).Scale(1.2, 0.8, 1.2), x + (Jit(seed, 24 + i) - 0.5) * 1.3,
                    y + s * 0.8 + i * 0.22, z + (Jit(seed, 28 + i) - 0.5) * 1.3, new AddOptions { ry = i + seed });
            }
        }
        /// Autumn woods `w` by `d`; `x` and `z` are where it stands, so that the trees follow the hill.
        internal static Group FallWood(Table<object> p)
        {
            var b = new Batch();
            double w = Num(p["w"], 20);
            double d = Num(p["d"], 10);
            double seed = Num(p["seed"], 1);
            double n = Js.Round((w * d) / Num(p["every"], 7));
            for (var i = 0; i < n; i++)
            {
                double x = (Jit(i + seed * 50, 2) - 0.5) * w;
                double z = (Jit(i + seed * 50, 3) - 0.5) * d;
                double y = GroundY(Num(p["x"], 0) + x, Num(p["z"], 0) + z);
                if (i % 4 == 3)
                    Brush(b, x, y, z, i + seed * 7);
                else
                    Autumn(b, x, y, z, 8 + Jit(i + seed * 50, 4) * 7, i + seed * 7);
            }
            return Done(b, "fallWood");
        }
        internal static Group FallTree(Table<object> p)
        {
            var b = new Batch();
            Autumn(b, 0, 0, 0, Num(p["h"], 8), Num(p["seed"], 2));
            return Done(b, "fallTree");
        }
        /// Fallen leaves over `w` by `d`, lying on the hill (`x`, `z`: where the piece stands).
        internal static Group LeafLitter(Table<object> p)
        {
            var b = new Batch();
            double w = Num(p["w"], 10);
            double d = Num(p["d"], 10);
            double seed = Num(p["seed"], 1);
            double n = Math.Min(3600, Js.Round(w * d * Num(p["thick"], 5)));
            // On flat ground: the brown of what fell before (`floor`).
            if (Js.Truthy(p["floor"]))
            {
                b.Add(Flat(0x574a42, 0), Patch(w * 1.15, d * 1.15, seed, 0.12), 0, 0.002, 0);
                b.Add(Flat(0x604c43, 0), Patch(w * 0.8, d * 0.7, seed + 1, 0.3), 0, 0.003, 0);
            }
            var (ox, oz) = (Num(p["x"], 0), Num(p["z"], 0));
            double e = 0.2;
            for (var i = 0; i < n; i++)
            {
                double x = (Jit(i + seed * 91, 5) - 0.5) * w;
                double z = (Jit(i + seed * 91, 6) - 0.5) * d;
                double s = 0.04 + Jit(i, 7) * 0.05;
                double y = GroundY(ox + x, oz + z);
                b.Add(Toon(Js.Of(FALLEN, i % 5)), TriGeo(V(-s, 0, -s * 0.6), V(s, 0, -s * 0.3), V(0, 0, s), V(0, 1, 0)), x, y + 0.015 + (i % 5) * 0.003, z,
                    new AddOptions { ry = i, rx = Js.Or(Math.Atan2(GroundY(ox + x, oz + z - e) - GroundY(ox + x, oz + z + e), 2 * e) * -Math.Cos(i), 0) });
            }
            return Ground(Done(b, "leafLitter"));
        }
        /// A heap of field stones along x: `len` long, `h` high, moss on the tops.
        internal static Group BoulderWall(Table<object> p)
        {
            var b = new Batch();
            double len = Num(p["len"], 8);
            double h = Num(p["h"], 2.4);
            double seed = Num(p["seed"], 1);
            double i = seed * 40;
            for (double y = 0; y < h - 0.2; y += 0.62)
            {
                for (double x = -len / 2 + 0.3; x < len / 2; x += 0.72 + Jit(i, 1) * 0.4)
                {
                    i++;
                    double s = 0.46 + Jit(i, 2) * 0.24;
                    double z = 0.75 - (y / h) * 1.5 + (Jit(i, 3) - 0.5) * 0.25;
                    var stone = new DodecahedronGeometry(s, 0).Scale(1.15, 0.82, 1);
                    b.Add(Toon(Js.Of(ROCK, (int)(i % 3))), stone, x, y + s * 0.55, z, new AddOptions { ry = i, rx = i * 0.7 });
                    if (Jit(i, 4) > 0.45)
                        b.Add(Toon(Js.Of(MOSS, (int)(i % 2))), new DodecahedronGeometry(s * 0.8, 0).Scale(1.15, 0.5, 1), x, y + s * 0.92, z - 0.05, new AddOptions { ry = i * 2 });
                }
            }
            return Done(b, "boulderWall");
        }
        /// One row of low boulders along x.
        internal static Group Boulders(Table<object> p)
        {
            var b = new Batch();
            double n = Num(p["n"], 6);
            for (var i = 0; i < n; i++)
            {
                double k = i + Num(p["seed"], 1) * 9;
                double s = 0.38 + Jit(k, 2) * 0.3;
                double x = (i - (n - 1) / 2) * 1.05;
                b.Add(Toon(Js.Of(ROCK, (int)(k % 3))), new DodecahedronGeometry(s, 0).Scale(1.2, 0.85, 1), x, s * 0.45, Jit(k, 3) * 0.4, new AddOptions { ry = k });
                if (k % 2 != 0)
                    b.Add(Toon(MOSS.Item1), new DodecahedronGeometry(s * 0.7, 0).Scale(1.2, 0.5, 1), x, s * 0.9, Jit(k, 3) * 0.4, new AddOptions { ry = k });
            }
            return Done(b, "boulders");
        }
        /// Upright boards on a wall: thin dark lines, from `a` to `c` along x or z, between two heights.
        internal static void Boards(Batch b, double a, double c, double y0, double y1, double at, string along)
        {
            var line = Toon(0x6c6a67);
            for (double k = a + 0.24; k < c - 0.05; k += 0.24)
            {
                if (along == "x")
                    b.Box(line, 0.018, y1 - y0, 0.012, k, (y0 + y1) / 2, at);
                else
                    b.Box(line, 0.012, y1 - y0, 0.018, at, (y0 + y1) / 2, k);
            }
        }
        /// A window in a wall facing +z or -z (`s`), or +x / -x with `side`.
        internal static void Pane(Batch b, double x, double y, double z, double w, double h, double s, bool side = false)
        {
            var f = Toon(WHITE);
            var g = Toon(GLASS);
            if (side)
            {
                b.Box(f, 0.08, h + 0.16, w + 0.16, x + s * 0.02, y, z);
                b.Box(g, 0.1, h, w, x + s * 0.03, y, z);
                b.Box(f, 0.12, 0.05, w, x + s * 0.03, y, z);
            }
            else
            {
                b.Box(f, w + 0.16, h + 0.16, 0.08, x, y, z + s * 0.02);
                b.Box(g, w, h, 0.1, x, y, z + s * 0.03);
                b.Box(f, w, 0.05, 0.12, x, y, z + s * 0.03);
            }
        }
        /// The house in the hill: 12 wide (x), 8 deep (z). The upper floor is entered from the top (+z, `top`
        /// metres up). The back (-z) shows the whole basement: a big window at x 2.8 with nothing left in it and
        /// the room behind, a second window, and a door with a B on it.
        internal static Group HillHouse(Table<object> p)
        {
            var b = new Batch();
            double top = Num(p["top"], 2.4);
            double W = 12;
            double D = 8;
            double eave = top + 2.8;
            double ridge = eave + 2.3;
            var wall = Toon(GREY_BOARD);
            var @base = Toon(CONCRETE);
            var trim = Toon(WHITE);
            double back = -D / 2;
            // Upper floor.
            b.Box(wall, W, eave - top + 0.1, D, 0, (eave + top) / 2, 0);
            Boards(b, -W / 2, W / 2, top, eave, back - 0.005, "x");
            Boards(b, -W / 2, W / 2, top, eave, -back + 0.005, "x");
            Boards(b, -D / 2, D / 2, top, eave, W / 2 + 0.005, "z");
            Boards(b, -D / 2, D / 2, top, eave, -W / 2 - 0.005, "z");
            // At the back the boards go down to a foot of concrete, round the window.
            foreach (var (x0, x1, lo, hi) in new List<(double, double, double, double)> { (-W / 2, 1.85, 0.3, top), (3.75, W / 2, 0.3, top), (1.85, 3.75, 1.98, top),
                (1.85, 3.75, 0.3, 0.6) })
            {
                b.Box(wall, x1 - x0, hi - lo + 0.02, 0.05, (x0 + x1) / 2, (lo + hi) / 2, back - 0.01);
                Boards(b, x0, x1, lo, hi, back - 0.04, "x");
            }
            // Basement: concrete, with the room cut out of it (x 0.6 to 4.6, z -4 to -0.6).
            double T = 0.2;
            b.Box(@base, 6.6 - T, top, D, -W / 2 + (6.6 - T) / 2, top / 2, 0);
            b.Box(@base, 1.4, top, D, W / 2 - 0.7, top / 2, 0);
            b.Box(@base, 4.2, top, D / 2 + 0.6, 2.5, top / 2, D / 4 - 0.3 + 0.0);
            // The wall round the broken window: sill 0.62, opening 1.9 by 1.35.
            double wx = 2.8;
            b.Box(@base, 4.2, 0.62, T, 2.5, 0.31, back + T / 2);
            b.Box(@base, 4.2, top - 1.97, T, 2.5, (top + 1.97) / 2, back + T / 2);
            b.Box(@base, wx - 0.95 - 0.4, 1.4, T, (wx - 0.95 + 0.4) / 2, 1.3, back + T / 2);
            b.Box(@base, 4.6 - wx - 0.95, 1.4, T, (4.6 + wx + 0.95) / 2, 1.3, back + T / 2);
            foreach (var s in new List<double> { -1, 1 })
                b.Box(trim, 0.09, 1.45, 0.26, wx + s * 0.95, 1.3, back + 0.08);
            b.Box(trim, 2.0, 0.09, 0.3, wx, 0.62, back + 0.06);
            b.Box(trim, 2.0, 0.09, 0.26, wx, 1.98, back + 0.08);
            // What is left of the glass: teeth round the frame.
            var shard = Toon(0xb9d2da);
            for (var i = 0; i < 13; i++)
            {
                double u = Jit(i, 21);
                double l = 0.1 + Jit(i, 22) * 0.26;
                var up = i % 3 != 0;
                double x = wx - 0.88 + ((double)i / 12) * 1.76;
                b.Add(shard, TriGeo(V(-0.09, 0, 0), V(0.1, 0, 0), V((u - 0.5) * 0.1, up ? l : -l, 0), V(0, 0, -1)), x, up ? 0.66 : 1.94, back + 0.06);
                b.Add(shard, TriGeo(V(0.1, 0, 0), V(-0.09, 0, 0), V((u - 0.5) * 0.1, up ? l : -l, 0), V(0, 0, 1)), x, up ? 0.66 : 1.94, back + 0.061);
            }
            // Inside: a floor, yellow walls, a mattress, a tipped table with three legs, a hole in the plaster.
            var plaster = Toon(0xa79a72);
            b.Box(Toon(0x5b4a3a), 4.2, 0.03, 3.3, 2.5, 0.015, back + 1.85);
            b.Box(plaster, 4.2, top, 0.04, 2.5, top / 2, -0.72);
            b.Box(plaster, 0.04, top, 3.2, 0.43, top / 2, back + 1.8);
            b.Box(plaster, 0.04, top, 3.2, 4.57, top / 2, back + 1.8);
            b.Box(Toon(0x8f8a7c), 4.2, 0.04, 3.4, 2.5, top - 0.02, back + 1.9);
            b.Add(Toon(0x3a342a), new CircleGeometry(0.24, 7), 1.5, 1.35, -0.75, new AddOptions { ry = Math.PI });
            b.Box(Toon(0xb9b4a6), 0.95, 0.2, 1.9, 1.0, 0.12, back + 2.1);
            b.Box(Toon(0x4a5a78), 0.9, 0.1, 1.1, 1.02, 0.26, back + 2.3, null, 0.2);
            b.Add(Toon(0x7a5230), new BoxGeometry(1.1, 0.05, 0.7), 3.9, 0.53, back + 2.5, new AddOptions { rz = 1.15, ry = 0.5 });
            foreach (var (x, z) in new List<(double, double)> { (3.55, 2.2), (3.7, 2.9), (4.1, 2.6) })
                b.Box(Toon(0x6a4526), 0.05, 0.6, 0.05, x, 0.4, back + z);
            // Second window, the door marked B, a lamp over it.
            Pane(b, -0.9, 1.3, back, 1.0, 1.1, -1);
            b.Box(trim, 1.06, 2.12, 0.08, -3.2, 1.06, back - 0.02);
            b.Box(Toon(0x6d7f86), 0.92, 2.02, 0.1, -3.2, 1.01, back - 0.03);
            for (var r = 0; r < 3; r++)
            {
                foreach (var s in new List<double> { -1, 1 })
                    b.Box(Toon(GLASS), 0.34, 0.36, 0.12, -3.2 + s * 0.2, 0.95 + r * 0.42, back - 0.03);
            }
            b.Add(SignMat("B", "#1b1b1b", "#e9e7df", 0.2, 0.26), new PlaneGeometry(0.2, 0.26), -2.45, 1.6, back - 0.03, new AddOptions { ry = Math.PI });
            b.Add(Toon(0xd8d4c4), new SphereGeometry(0.09, 8, 6), -3.2, 2.24, back - 0.1);
            // Upstairs.
            foreach (var x in new List<double> { -4, -0.6, 2.8 })
                Pane(b, x, top + 1.45, back, 1.1, 1.2, -1);
            foreach (var x in new List<double> { -4.2, 3.6 })
                Pane(b, x, top + 1.45, -back, 1.2, 1.2, 1);
            foreach (var z in new List<double> { -1.8, 1.9 })
                Pane(b, W / 2, top + 1.5, z, 0.9, 1.1, 1, true);
            b.Box(trim, 1.1, 2.15, 0.08, 0, top + 1.07, -back + 0.02);
            b.Box(Toon(0x3f5a4b), 0.95, 2.05, 0.1, 0, top + 1.02, -back + 0.03);
            foreach (var x in new List<double> { -W / 2, W / 2 })
            {
                foreach (var z in new List<double> { -D / 2, D / 2 })
                    b.Box(trim, 0.16, eave - top, 0.16, x, (eave + top) / 2, z);
            }
            // The roof: ridge along x, green.
            var roof = Shingle(GREEN_ROOF);
            double o = 0.5;
            double hx = W / 2 + o;
            double hz = D / 2 + o;
            double slope = (ridge - eave) / (D / 2);
            double y0 = eave - slope * o;
            foreach (var s in new List<double> { -1, 1 })
            {
                b.Add(roof, QuadGeo(V(-hx, y0 + 0.16, s * hz), V(hx, y0 + 0.16, s * hz), V(hx, ridge + 0.16, 0), V(-hx, ridge + 0.16, 0), V(0, 1, s * slope)), 0, 0, 0);
                b.Add(trim, QuadGeo(V(-hx, y0, s * hz), V(hx, y0, s * hz), V(hx, ridge, 0), V(-hx, ridge, 0), V(0, -1, -s * slope)), 0, 0, 0);
                b.Box(trim, hx * 2, 0.2, 0.06, 0, y0 + 0.07, s * hz);
                // Gable ends, and the boards along them.
                b.Add(wall, TriGeo(V((s * W) / 2, eave, -D / 2), V((s * W) / 2, eave, D / 2), V((s * W) / 2, ridge, 0), V(s, 0, 0)), 0, 0, 0);
                foreach (var t in new List<double> { -1, 1 })
                    b.Add(trim, new BoxGeometry(0.06, 0.22, Js.Hypot(hz, ridge - y0)), s * hx, (y0 + ridge) / 2 + 0.07, (t * hz) / 2, new AddOptions { rx = t * Math.Atan(slope) });
            }
            b.Box(Toon(0x7d4a3a), 0.7, 1.6, 0.7, -3.4, ridge + 0.1, 0.8);
            // The way in at the top: a small deck with a rail, two white plastic chairs and what never got thrown out.
            b.Box(Toon(0x7c6f5e), 3.6, 0.14, 1.6, 0.4, top + 0.07, D / 2 + 0.8);
            foreach (var x in new List<double> { -1.35, 0.3, 2.15 })
                b.Box(trim, 0.08, 1, 0.08, x, top + 0.6, D / 2 + 1.55);
            b.Box(trim, 1.9, 0.07, 0.08, 1.2, top + 1.08, D / 2 + 1.55);
            b.Box(trim, 1.9, 0.05, 0.05, 1.2, top + 0.62, D / 2 + 1.55);
            foreach (var x in new List<double> { 3.6, 4.5 })
            {
                b.Box(trim, 0.5, 0.05, 0.5, x, top + 0.42, D / 2 + 0.6);
                b.Box(trim, 0.5, 0.55, 0.05, x, top + 0.7, D / 2 + 0.36);
                foreach (var (lx, lz) in new List<(double, double)> { (-0.2, -0.2), (0.2, -0.2), (-0.2, 0.2), (0.2, 0.2) })
                    b.Box(trim, 0.05, 0.42, 0.05, x + lx, top + 0.21, D / 2 + 0.6 + lz);
            }
            b.Box(Toon(0x8a6a48), 0.7, 0.5, 0.5, -2.6, top + 0.25, D / 2 + 0.5, null, 0.3);
            b.Box(Toon(0x54708a), 0.6, 0.4, 0.45, -2.5, top + 0.7, D / 2 + 0.5, null, -0.2);
            return Done(b, "hillHouse");
        }
        /// What lies about the lower yard, along the back wall at z -4 (it stands at the house's own middle).
        internal static Group YardJunk()
        {
            var b = new Batch();
            var black = Toon(0x26262a);
            foreach (var (x, z, r) in new List<(double, double, double)> { (1.25, -4.5, 0.1), (0.55, -4.45, -0.15) })
            {
                b.Box(black, 0.56, 0.95, 0.56, x, 0.49, z, null, r);
                b.Box(Toon(0x37373c), 0.62, 0.07, 0.62, x, 0.98, z, null, r);
            }
            // White bags on and round the bins.
            var bag = Toon(0xd9d8d4);
            foreach (var (x, y, z, s) in new List<(double, double, double, double)> { (1.2, 1.16, -4.5, 0.26), (0.55, 1.12, -4.45, 0.22), (0.0, 0.24, -4.6, 0.3),
                (0.75, 0.2, -5.15, 0.25), (-1.6, 0.16, -5.5, 0.2) })
            {
                b.Add(bag, new IcosahedronGeometry(s, 1).Scale(1.15, 0.8, 1), x, y, z, new AddOptions { ry = x * 5 });
                b.Add(bag, new ConeGeometry(s * 0.25, s * 0.5, 5), x, y + s * 0.85, z);
            }
            // Window screens: one leant on the bins, two lying where they were thrown.
            var rim = Toon(0xc9ccca);
            var mesh = Toon(0x4c5052);
            b.Add(rim, new BoxGeometry(0.85, 1.05, 0.03), 1.35, 0.5, -5.0, new AddOptions { rx = 0.28 });
            b.Add(mesh, new BoxGeometry(0.75, 0.95, 0.035), 1.35, 0.5, -5.0, new AddOptions { rx = 0.28 });
            foreach (var (x, z, r) in new List<(double, double, double)> { (-0.4, -6.7, 0.3), (4.7, -7.5, 1.0) })
            {
                b.Box(rim, 0.95, 0.03, 1.2, x, 0.035, z, null, r);
                b.Box(mesh, 0.85, 0.035, 1.1, x, 0.037, z, null, r);
            }
            // A bike against the second window.
            var tyre = Toon(0x242426);
            double bx = -0.95;
            foreach (var x in new List<double> { -0.5, 0.5 })
                b.Add(tyre, new TorusGeometry(0.31, 0.026, 6, 18), bx + x, 0.33, -4.42, new AddOptions { rx = -0.16 });
            var frame = Toon(0x6e3a36);
            b.Add(frame, new BoxGeometry(0.62, 0.035, 0.035), bx + 0.05, 0.68, -4.36);
            b.Add(frame, new BoxGeometry(0.035, 0.5, 0.035), bx - 0.2, 0.54, -4.38, new AddOptions { rz = 0.25 });
            b.Add(frame, new BoxGeometry(0.66, 0.035, 0.035), bx + 0.12, 0.5, -4.39, new AddOptions { rz = 0.65 });
            b.Add(frame, new BoxGeometry(0.035, 0.62, 0.035), bx + 0.42, 0.6, -4.38, new AddOptions { rz = 0.25 });
            b.Box(tyre, 0.24, 0.05, 0.12, bx - 0.27, 0.84, -4.35);
            b.Box(tyre, 0.05, 0.05, 0.46, bx + 0.36, 0.92, -4.4);
            // A green mat at the door, an old iron fire ring, a flat stone, a green chair.
            b.Box(Toon(0x4f5f50), 1.5, 0.05, 1.0, -3.2, 0.03, -4.7, null, 0.08);
            b.Add(Toon(0x4a322a), new TorusGeometry(0.4, 0.09, 6, 14), 0.9, 0.1, -7.2, new AddOptions { rx = Math.PI / 2 });
            foreach (var r in new List<double> { 0, Math.PI / 2 })
                b.Box(Toon(0x4a322a), 0.75, 0.05, 0.05, 0.9, 0.12, -7.2, null, r + 0.3);
            b.Add(Toon(0x9a8f7e), new CylinderGeometry(0.28, 0.3, 0.05, 10), 0.6, 0.03, -6.0);
            var green = Toon(0x4a6a52);
            b.Box(green, 0.55, 0.04, 0.5, -2.2, 0.42, -8.6, null, 0.7);
            b.Add(green, new BoxGeometry(0.55, 0.6, 0.04), -2.02, 0.74, -8.4, new AddOptions { ry = 0.7, rx = 0.2 });
            foreach (var s in new List<double> { -1, 1 })
                b.Add(Toon(0x9aa0a4), new BoxGeometry(0.03, 0.62, 0.03), -2.2 + s * 0.2, 0.22, -8.6 - s * 0.16, new AddOptions { rx = 0.6 * s });
            return Done(b, "yardJunk");
        }
        /// Window glass on the leaves under the sill.
        internal static Group WindowGlass()
        {
            var b = new Batch();
            for (var i = 0; i < 70; i++)
            {
                double s = 0.03 + Jit(i, 31) * 0.09;
                b.Add(Toon(i % 3 != 0 ? 0xaecbd4 : 0xdcebee), TriGeo(V(-s, 0, 0), V(s, 0, s * 0.4), V(0, 0, s * 1.4), V(0, 1, 0)), (Jit(i, 32) - 0.5) * 2.6,
                    0.03 + (i % 4) * 0.004, Math.Pow(Jit(i, 33), 1.6) * 1.9, new AddOptions { ry = i });
            }
            return Ground(Done(b, "windowGlass"));
        }
        /// The clinic from its drive: a long brick wall, a canopy over sliding doors, a red sign.
        internal static Group ClinicFront(Table<object> p)
        {
            var b = new Batch();
            double W = Num(p["w"], 44);
            var brick = Toon(0x7d584a);
            var course = Toon(0x6b4a40);
            b.Box(brick, W, 4.6, 8, 0, 2.3, -4);
            for (double y = 0.3; y < 4.4; y += 0.3)
                b.Box(course, W, 0.025, 0.012, 0, y, 0.004);
            b.Box(Toon(0xd8d4c8), W + 0.4, 0.4, 8.4, 0, 4.8, -4);
            for (double x = -W / 2 + 3; x < W / 2 - 2; x += 4.4)
            {
                if (Math.Abs(x) < 4.5)
                    continue;
                b.Box(Toon(WHITE), 1.9, 1.5, 0.08, x, 2.1, 0.02);
                b.Box(Toon(GLASS), 1.75, 1.35, 0.1, x, 2.1, 0.03);
                // Brick piers between them.
                b.Box(brick, 0.7, 4.6, 0.5, x + 2.2, 2.3, 0.2);
            }
            // Doors, lit from inside.
            b.Box(Toon(0xaebfc4), 4.4, 2.7, 0.1, 0, 1.35, 0.03);
            b.Box(Toon(0xf2efdc, new ToonOpts { raw = true }), 4.1, 2.45, 0.12, 0, 1.25, 0.035);
            foreach (var x in new List<double> { -2.05, -1, 0, 1, 2.05 })
                b.Box(Toon(0x5c666b), 0.09, 2.5, 0.16, x, 1.25, 0.04);
            b.Box(Toon(WHITE), 8, 0.5, 5.4, 0, 3.35, 2.6);
            foreach (var x in new List<double> { -3.6, 3.6 })
                b.Box(Toon(0xc4c0b4), 0.35, 3.1, 0.35, x, 1.55, 4.8);
            var sign = SignMat("EMERGENCY", "#ffffff", "#b3261e", 4.6, 0.62);
            b.Add(sign, new PlaneGeometry(4.6, 0.62), 0, 3.35, 5.32);
            b.Add(SignMat("WALK-IN CLINIC\nWALKING OUT IS ALSO FREE", "#23405a", "#ece9de", 3, 0.7), new PlaneGeometry(3, 0.7), -7, 3.85, 0.05);
            // The pavement along it, and the kerb: painted on the ground, since bare feet sank into a slab.
            b.Add(Flat(0xa9a79f, 1), new PlaneGeometry(W, 3), 0, 0.004, 1.5, new AddOptions { rx = -Math.PI / 2 });
            b.Add(Flat(0x86847c, 2), new PlaneGeometry(W, 0.14), 0, 0.006, 2.93, new AddOptions { rx = -Math.PI / 2 });
            return Done(b, "clinicFront");
        }
        /// A stop sign on a weighted stand, as hospitals put by a drive.
        internal static Group StopStand()
        {
            var b = new Batch();
            b.Box(Toon(0x2c2e33), 0.55, 0.1, 0.55, 0, 0.05, 0);
            b.Add(Toon(0x9aa0a4), new CylinderGeometry(0.03, 0.03, 1.7, 6), 0, 0.9, 0);
            b.Add(Toon(WHITE), new CylinderGeometry(0.36, 0.36, 0.02, 8), 0, 1.75, 0.03, new AddOptions { rx = Math.PI / 2, ry = 0 });
            b.Add(Toon(0xb3261e), new CylinderGeometry(0.33, 0.33, 0.025, 8), 0, 1.75, 0.035, new AddOptions { rx = Math.PI / 2 });
            b.Add(SignMat("STOP", "#ffffff", "#b3261e", 0.5, 0.2), new PlaneGeometry(0.46, 0.18), 0, 1.75, 0.06);
            return Done(b, "stopStand");
        }
        /// An ambulance standing with its lights going; it faces +z.
        internal static SetView Ambulance()
        {
            var group = new Group();
            group.name = "set:ambulance";
            var it_1 = Loose.ambulance(group, true);
            var lightMats = it_1.lightMats;
            var openBack = it_1.openBack;
            // Its back where the scene has always had it, doors open, a step let down for him to sit on.
            double off = 0.46;
            foreach (var o in group.children)
                o.position.z += off;
            openBack?.Invoke(2.1, null);
            var b = new Batch();
            double back = -2.44;
            b.Box(Toon(0x8f959a), 1.5, 0.08, 0.36, 0, 0.42, back - 0.16);
            group.Add(Done(b, "ambulanceBack"));
            return new SetView { group = group, update = (_set, _since, t) =>
                {
                    if (lightMats == null)
                        return;
                    var on = (t * 2.2) % 1 < 0.5;
                    lightMats.red.emissiveIntensity = on ? 5 : 0;
                    lightMats.blue.emissiveIntensity = on ? 0 : 4;
                } };
        }
        internal static Group Gurney()
        {
            var g = new Group();
            g.name = "set:gurney";
            Loose.gurney(g);
            return g;
        }
        /// The leg of a table, dropped.
        internal static Group TableLegDown()
        {
            var b = new Batch();
            b.Add(Toon(0x6a4526), new CylinderGeometry(0.035, 0.022, 0.62, 7), 0, 0.04, 0, new AddOptions { rz = Math.PI / 2 });
            b.Add(Toon(0x9c7448), new ConeGeometry(0.035, 0.1, 5), 0.35, 0.04, 0, new AddOptions { rz = -Math.PI / 2 });
            return Done(b, "tableLegDown");
        }
        /// A two-lane road through leaves, along z.
        internal static Group WoodsRoad(Table<object> p)
        {
            var b = new Batch();
            double len = Num(p["len"], 80);
            double w = Num(p["w"], 7);
            Material M(double hex, double lift) => Flat(hex, lift);
            b.Add(M(0x5d5e61, 1), new PlaneGeometry(w, len), 0, 0.004, 0, new AddOptions { rx = -Math.PI / 2 });
            foreach (var s in new List<double> { -1, 1 })
            {
                b.Add(M(0xd8d6cc, 3), new PlaneGeometry(0.12, len), s * (w / 2 - 0.35), 0.008, 0, new AddOptions { rx = -Math.PI / 2 });
                b.Add(M(0xc9a12a, 3), new PlaneGeometry(0.1, len), s * 0.12, 0.008, 0, new AddOptions { rx = -Math.PI / 2 });
            }
            for (var i = 0; i < len / 6; i++)
                b.Add(M(0x4c4d50, 2), Patch(1.6, 2.6, i, 0.4), (Jit(i, 51) - 0.5) * (w - 2), 0.006, (Jit(i, 52) - 0.5) * len);
            return Ground(Done(b, "woodsRoad"));
        }
        /// Worn, flat ground: a drive of dirt and small stones.
        internal static Group DirtDrive(Table<object> p)
        {
            var b = new Batch();
            var (w, d) = (Num(p["w"], 10), Num(p["d"], 10));
            b.Add(Flat(0x857b69, 1), Patch(w, d, 3, 0.22), 0, 0.004, 0);
            b.Add(Flat(0x948a76, 2), Patch(w * 0.7, d * 0.75, 5, 0.3), 0.3, 0.006, 0.2);
            for (var i = 0; i < 9; i++)
                b.Add(Flat(0x776d5c, 3), Patch(1.1, 1.7, i, 0.4), (Jit(i, 61) - 0.5) * w * 0.7, 0.008, (Jit(i, 62) - 0.5) * d * 0.7);
            return Ground(Done(b, "dirtDrive"));
        }
        public static readonly Table<Func<Table<object>, SetView>> HILL_PIECES = new Table<Func<Table<object>,
            SetView>> { ["fallWood"] = a => FallWood(a), ["fallTree"] = a => FallTree(a), ["leafLitter"] = a => LeafLitter(a), ["boulderWall"] = a => BoulderWall(a),
            ["boulders"] = a => Boulders(a), ["hillHouse"] = a => HillHouse(a), ["yardJunk"] = _ => YardJunk(), ["windowGlass"] = _ => WindowGlass(),
            ["libraryLobby"] = _ => LibraryLobby(), ["libraryStreet"] = _ => LibraryStreet(), ["clinicFront"] = a => ClinicFront(a), ["stopStand"] = _ => StopStand(),
            ["ambulance"] = _ => Ambulance(), ["gurney"] = _ => Gurney(), ["tableLegDown"] = _ => TableLegDown(), ["woodsRoad"] = a => WoodsRoad(a),
            ["dirtDrive"] = a => DirtDrive(a) };
    }
}
