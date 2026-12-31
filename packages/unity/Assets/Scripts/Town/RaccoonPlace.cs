using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.TicketPlace;

namespace PaidLeave.Town
{
    public static partial class RaccoonPlace
    {
        internal static Vector3 V(double x, double y, double z) => new Vector3(x, y, z);
        internal static double Num(object v, double @or) => ((v is double) ? ((double)v) : @or);
        internal static double Jit(double i, double k)
        {
            double v = V8.Sin(i * 91.7 + k * 283.3) * 43758.5453;
            return v - Math.Floor(v);
        }
        internal static readonly (double, double, double) BARK = (0x5b4636, 0x4d3b2e, 0x6a5342);
        internal static readonly (double, double, double) GREEN = (0x2f4f2a, 0x3a5e2e, 0x28452a);
        /// How thick a fir's trunk is at the foot, by its height (its solid and its bullet box use this).
        public static double FirTrunk(double h) => 0.16 + h * 0.014;
        /// One tall fir: a bare trunk a long way up, then the skirts. A `low` one has skirts nearly to the ground.
        public static void Fir(Batch b, double x, double z, double h, double seed, bool low = false)
        {
            double r = FirTrunk(h);
            var bark = Toon(Js.Of(BARK, (int)Math.Floor(Jit(seed, 1) * 3)));
            b.Add(bark, new CylinderGeometry(r * 0.35, r, h, 7), x, h / 2, z, new AddOptions { ry = seed });
            b.Add(bark, new CylinderGeometry(r, r * 1.6, 0.5, 7), x, 0.25, z, new AddOptions { ry = seed });
            double from = low ? h * 0.12 : h * 0.38;
            double n = low ? 6 : 5;
            for (var i = 0; i < n; i++)
            {
                double k = i / n;
                double w = (low ? 2.3 : 2.9) * (1 - k * 0.72) * (0.85 + Jit(seed, 5 + i) * 0.3);
                double y = from + (h - from) * k;
                b.Add(Toon(Js.Of(GREEN, (int)((i + Math.Floor(seed)) % 3))), new ConeGeometry(w, (h - from) * 0.36, 8), x, y + 0.9, z,
                    new AddOptions { ry = i + seed, rx = (Jit(seed, 20 + i) - 0.5) * 0.14, rz = (Jit(seed, 30 + i) - 0.5) * 0.14 });
            }
        }
        /// A belt of forest along x, `len` long and `d` deep.
        internal static Group FirWood(Table<object> p)
        {
            var b = new Batch();
            double len = Num(p["len"], 18);
            double d = Num(p["d"], 12);
            double seed = Num(p["seed"], 1);
            double n = Js.Round((len * d) / 9);
            for (var i = 0; i < n; i++)
                Fir(b, (Jit(i + seed * 50, 2) - 0.5) * len, (Jit(i + seed * 50, 3) - 0.5) * d, 9 + Jit(i + seed * 50, 4) * 10, i + seed * 7, i % 3 == 0);
            return Done(b, "firWood");
        }
        internal static Group FirTree(Table<object> p)
        {
            var b = new Batch();
            Fir(b, 0, 0, Num(p["h"], 16), Num(p["seed"], 3));
            return Done(b, "firTree");
        }
        /// The old giant with a burl on it as big as a car door.
        internal static Group BurlTree()
        {
            var b = new Batch();
            var bark = Toon(0x5e4836);
            var knot = Toon(0x6d543f);
            b.Add(bark, new CylinderGeometry(0.42, 0.72, 15, 11), 0, 7.5, 0);
            b.Add(bark, new CylinderGeometry(0.7, 1.25, 0.8, 11), 0, 0.4, 0);
            for (var i = 0; i < 6; i++)
            {
                double a = i * 1.05 + 0.3;
                b.Add(bark, new ConeGeometry(0.26, 1.5, 6), Math.Cos(a) * 1.05, 0.37, Math.Sin(a) * 1.05, new AddOptions { ry = -a, rz = -1.35 });
            }
            void Lump(double x, double y, double z, double r, MeshToonMaterial m = null)
            {
                m ??= knot;
                b.Add(m, new IcosahedronGeometry(r, 1), x, y, z, new AddOptions { ry = x * 9 });
            }
            Lump(0.35, 2.1, 0.5, 0.62);
            Lump(-0.15, 2.65, 0.6, 0.46, bark);
            Lump(0.62, 1.5, 0.35, 0.4, bark);
            Lump(0.12, 1.45, 0.72, 0.34);
            Lump(-0.5, 1.95, 0.4, 0.3);
            for (var i = 0; i < 5; i++)
                b.Add(Toon(Js.Of(GREEN, i % 3)), new ConeGeometry(4 - i * 0.65, 3.4, 9), 0, 8.4 + i * 1.7, 0, new AddOptions { ry = i });
            return Done(b, "burlTree");
        }
        internal static void Fern(Batch b, double x, double z, double s, double seed)
        {
            for (var i = 0; i < 9; i++)
            {
                double a = ((double)i / 9) * Math.PI * 2 + seed;
                double l = s * (0.7 + Jit(i + seed * 9, 8) * 0.5);
                b.Add(Toon(i % 2 != 0 ? 0x4f7a2e : 0x3e6627), new ConeGeometry(0.11 * s, l, 3), x + Math.Sin(a) * l * 0.36, l * 0.32 + 0.08 * s,
                    z + Math.Cos(a) * l * 0.36, new AddOptions { ry = a, rx = 0.95 });
            }
        }
        /// Sword ferns scattered over `w` by `d`.
        internal static Group Ferns(Table<object> p)
        {
            var b = new Batch();
            double w = Num(p["w"], 6);
            double d = Num(p["d"], 2);
            double seed = Num(p["seed"], 1);
            double n = Num(p["n"], Math.Max(3, Js.Round(w * d * 0.8)));
            for (var i = 0; i < n; i++)
                Fern(b, (Jit(i + seed * 31, 1) - 0.5) * w, (Jit(i + seed * 31, 2) - 0.5) * d, 0.7 + Jit(i, 6) * 0.6, i + seed);
            return Done(b, "ferns");
        }
        /// The dark shingled shed: walls and roof both.
        internal static Group ShingleShed(Table<object> p)
        {
            var b = new Batch();
            double w = Num(p["w"], 5);
            double d = Num(p["d"], 6);
            double h = 2.5;
            double top = h + w * 0.32;
            var wall = Shingle(0x4a4038);
            b.Mbox(wall, w, h, d, 0, h / 2, 0);
            Gable(b, Shingle(0x3a3a38), w, d, h, top, 0.35);
            foreach (var s in new List<double> { -1, 1 })
                b.Add(wall, TriGeo(V(-w / 2, h, (s * d) / 2), V(w / 2, h, (s * d) / 2), V(0, top, (s * d) / 2), V(0, 0, s)), 0, 0, 0);
            var trim = Toon(0x8d8574);
            b.Box(Toon(0x5d4a38), 1.5, 2, 0.08, 0, 1, d / 2 + 0.04);
            foreach (var x in new List<double> { -0.8, 0.8 })
                b.Box(trim, 0.1, 2.1, 0.1, x, 1.05, d / 2 + 0.06);
            b.Box(trim, 1.7, 0.1, 0.1, 0, 2.08, d / 2 + 0.06);
            b.Box(Toon(0x20262a), 0.08, 0.7, 0.9, -w / 2 - 0.02, 1.5, 0.4);
            // Firewood along the side, and a rake nobody has used since the raccoons came.
            for (var r = 0; r < 4; r++)
            {
                for (var i = 0; i < 9 - (r % 2); i++)
                    b.Add(Toon(i % 2 != 0 ? 0x8b6b48 : 0x75583a), new CylinderGeometry(0.12, 0.12, 0.45, 7), -w / 2 - 0.3, 0.13 + r * 0.22,
                        -d / 2 + 0.4 + i * 0.25 + (r % 2) * 0.12, new AddOptions { rz = Math.PI / 2 });
            }
            return Done(b, "shingleShed");
        }
        /// The back and sides of the house: 11 wide, 14 deep, siding gone green. The deck is on its -z end.
        internal static Group WoodsHouse()
        {
            var b = new Batch();
            double w = 11;
            double d = 14;
            double h = 3.4;
            double top = 6.4;
            var wall = Toon(0x6f7466);
            var trim = Toon(0xc9c3b2);
            var pane = Toon(0x223038);
            b.Mbox(wall, w, h, d, 0, h / 2, 0);
            Gable(b, Shingle(0x4b4f48), w, d, h, top, 0.5);
            foreach (var s in new List<double> { -1, 1 })
                b.Add(wall, TriGeo(V(-w / 2, h, (s * d) / 2), V(w / 2, h, (s * d) / 2), V(0, top, (s * d) / 2), V(0, 0, s)), 0, 0, 0);
            for (var i = 1; i < 11; i++)
            {
                b.Box(Toon(0x636858), 0.03, 0.03, d, w / 2 + 0.01, i * 0.31, 0);
                b.Box(Toon(0x636858), w, 0.03, 0.03, 0, i * 0.31, -d / 2 - 0.01);
            }
            void Win(double x, double y, double z, bool side, double ww = 1.3)
            {
                (double, double, double) S(double a, double y1, double t) => side ? (t, y1, a) : (a, y1, t);
                b.Box(trim, S(ww + 0.2, 1.3, 0.1).Item1, S(ww + 0.2, 1.3, 0.1).Item2, S(ww + 0.2, 1.3, 0.1).Item3, x, y, z);
                b.Box(pane, S(ww, 1.1, 0.14).Item1, S(ww, 1.1, 0.14).Item2, S(ww, 1.1, 0.14).Item3, x, y, z);
                b.Box(trim, S(0.06, 1.1, 0.18).Item1, S(0.06, 1.1, 0.18).Item2, S(0.06, 1.1, 0.18).Item3, x, y, z);
            }
            foreach (var z in new List<double> { -4, 0, 4.4 })
                Win(w / 2, 1.8, z, true);
            Win(-3.2, 2.2, -d / 2, false);
            Win(3.2, 1.8, d / 2, false);
            // The door she can't get out of, and the glass one onto the deck.
            b.Box(trim, 1.2, 2.3, 0.1, -1, 1.15, d / 2);
            b.Box(Toon(0x7a3324), 1, 2.15, 0.16, -1, 1.08, d / 2);
            b.Box(trim, 2.2, 2.3, 0.1, 1.4, 2.15, -d / 2);
            b.Box(pane, 2, 2.1, 0.14, 1.4, 2.15, -d / 2);
            // Scratches: a season of small hands.
            for (var i = 0; i < 14; i++)
                b.Box(Toon(0xb7ad97), 0.015, 0.22, 0.02, -1.4 + Jit(i, 71) * 0.8, 0.35 + Jit(i, 72) * 0.4, d / 2 + 0.09);
            var brick = Toon(0x7b4a3a);
            b.Box(brick, 0.9, 7.4, 0.9, -w / 2 + 0.2, 3.7, 1.5);
            return Done(b, "woodsHouse");
        }
        /// The deck: 9 by 4, a metre off the ground, with a rail to throw kibble over.
        internal static Group BackDeck(Table<object> p)
        {
            var b = new Batch();
            double w = Num(p["w"], 9);
            double d = Num(p["d"], 4);
            double y = 1.05;
            var wood = Toon(0x7d6a52);
            var old = Toon(0x6a5945);
            for (var i = 0; i < 16; i++)
                b.Box(i % 3 != 0 ? wood : old, w, 0.06, d / 16 - 0.02, 0, y, -d / 2 + (i + 0.5) * (d / 16));
            b.Box(old, w, 0.22, 0.06, 0, y - 0.14, -d / 2);
            foreach (var s in new List<double> { -1, 1 })
                b.Box(old, 0.06, 0.22, d, (s * w) / 2, y - 0.14, 0);
            for (var i = 0; i <= 6; i++)
                b.Box(old, 0.12, y + 1, 0.12, -w / 2 + (w * i) / 6, (y + 1) / 2, -d / 2 + 0.06);
            b.Box(wood, w + 0.1, 0.07, 0.16, 0, y + 1, -d / 2 + 0.06);
            foreach (var s in new List<double> { -1, 1 })
                b.Box(wood, 0.16, 0.07, d, (s * w) / 2, y + 1, 0);
            for (var i = 0; i < w * 6; i++)
                b.Box(wood, 0.035, 0.85, 0.035, -w / 2 + 0.1 + (double)i / 6, y + 0.52, -d / 2 + 0.06);
            // Lattice under it, with gaps in it the width of a raccoon.
            for (var i = 0; i < w * 3; i++)
            {
                if (i % 8 != 5)
                    b.Box(old, 0.04, 0.85, 0.03, -w / 2 + 0.15 + (double)i / 3, 0.45, -d / 2 + 0.02);
            }
            // What they leave on it.
            for (var i = 0; i < 16; i++)
                b.Add(Toon(0x2f2218), new SphereGeometry(0.045, 6, 4), (Jit(i, 81) - 0.5) * w * 0.9, y + 0.05, (Jit(i, 82) - 0.5) * d * 0.8);
            // A bag of kibble leaning on the rail, open.
            b.Box(Toon(0xb8372c), 0.42, 0.62, 0.24, w / 2 - 0.6, y + 0.34, -d / 2 + 0.35);
            b.Box(Toon(0xf0e4c4), 0.3, 0.22, 0.25, w / 2 - 0.6, y + 0.38, -d / 2 + 0.35);
            return Done(b, "backDeck");
        }
        internal static Group MossLog(Table<object> p)
        {
            var b = new Batch();
            double len = Num(p["len"], 3);
            b.Add(Toon(0x5c4a3a), new CylinderGeometry(0.26, 0.3, len, 9), 0, 0.27, 0, new AddOptions { rz = Math.PI / 2 });
            foreach (var s in new List<double> { -1, 1 })
                b.Add(Toon(0xa58a64), new CylinderGeometry(0.24, 0.24, 0.03, 9), (s * len) / 2, 0.27, 0, new AddOptions { rz = Math.PI / 2 });
            for (var i = 0; i < 5; i++)
                b.Add(Toon(0x60802f), new IcosahedronGeometry(0.16 + Jit(i, 91) * 0.1, 1), (Jit(i, 92) - 0.5) * len * 0.8, 0.46, 0);
            return Done(b, "mossLog");
        }
        /// Forest floor: fallen needles, or moss when `moss` is set, with worn sweeps in it.
        /// How high a layer of the woods' floor is drawn. The polygon offset puts them in order; the height only has
        /// to clear the gravel (6 mm), because everybody stands at zero and what is above that hides their feet.
        internal static double FloorY(double lift) => 0.004 + 0.0007 * lift;
        internal static Group WoodsFloor(Table<object> p)
        {
            var b = new Batch();
            double w = Num(p["w"], 40);
            double d = Num(p["d"], 40);
            double lift = Num(p["lift"], 1);
            double seed = Num(p["seed"], 1);
            var moss = Js.Truthy(p["moss"]);
            double @base = moss ? 0x56663c : 0x544c3a;
            var tones = (moss ? new List<double> { 0x5f6e40, 0x4a5a36, 0x6a6646 } : new List<double> { 0x5d533f, 0x4c5038, 0x645a48 }).Map((h, i) => Flat(h, lift + 1 + i));
            b.Add(Flat(@base, lift), Js.Truthy(p["rag"]) ? (BufferGeometry)Patch(w, d, seed, 0.16, 40) : new PlaneGeometry(w, d).RotateX(-Math.PI / 2), 0, FloorY(lift), 0);
            double n = Math.Min(70, Js.Round((w * d) / 26));
            for (var i = 0; i < n; i++)
            {
                double s = 1.4 + Jit(i + seed * 17, 63) * 3.4;
                double k = Js.Truthy(p["rag"]) ? 0.62 : 0.9;
                b.Add(tones[i % 3], Patch(s, s * 1.4, i + seed * 20, 0.45, 12), (Jit(i + seed * 17, 64) - 0.5) * w * k, FloorY(lift) + 0.001, (Jit(i + seed * 17, 65) - 0.5) * d * k);
            }
            return Ground(Done(b, "woodsFloor"));
        }
        /// Leaves, needles and kibble on the ground.
        internal static Group Kibble(Table<object> p)
        {
            var b = new Batch();
            double r = Num(p["r"], 1.2);
            for (var i = 0; i < Num(p["n"], 60); i++)
            {
                double a = i * 2.4;
                double k = Math.Sqrt(Jit(i, 14)) * r;
                b.Add(Toon(i % 2 != 0 ? 0xa5672e : 0x8a5222), new BoxGeometry(0.03, 0.02, 0.03), Math.Cos(a) * k, 0.02, Math.Sin(a) * k, new AddOptions { ry = i });
            }
            return Done(b, "kibble");
        }
        public static readonly Table<Func<Table<object>, SetView>> RACCOON_PIECES = new Table<Func<Table<object>,
            SetView>> { ["firWood"] = a => FirWood(a), ["firTree"] = a => FirTree(a), ["burlTree"] = _ => BurlTree(), ["ferns"] = a => Ferns(a),
            ["shingleShed"] = a => ShingleShed(a), ["woodsHouse"] = _ => WoodsHouse(), ["backDeck"] = a => BackDeck(a), ["mossLog"] = a => MossLog(a),
            ["woodsFloor"] = a => WoodsFloor(a), ["kibble"] = a => Kibble(a) };
    }
}
