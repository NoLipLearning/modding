using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using Shape = PaidLeave.Three.Shape;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.TicketPlace;

namespace PaidLeave.Town
{
    public static partial class FuelPlace
    {
        internal static readonly double H = Math.PI / 2;
        internal static readonly double TEAL = 0x1d6a6c;
        internal static readonly double MUSTARD = 0xb8862a;
        internal static readonly double CREAM = 0xb9b2a0;
        internal static readonly double DARK = 0x1c1e22;
        internal static readonly double STEEL = 0x8c9198;
        internal static double Num(object v, double @or) => ((v is double) ? ((double)v) : @or);
        internal static string Str(object v, string @or) => ((v is string) ? ((string)v) : @or);
        internal static void Sign(Group g, string text, double w, double h, (double, double, double) at, double ry, string ink, string board)
        {
            var m = new Mesh(new PlaneGeometry(w, h), SignMat(text, ink, board, w, h));
            m.position.Set(at.Item1, at.Item2, at.Item3);
            m.rotation.y = ry;
            g.Add(m);
        }
        /// One side of a pump: screen, buttons, price, and the nozzle on its hose. `s` is the side (+1 faces +x).
        internal static void PumpFace(PartKit k, double s, bool hung)
        {
            double x = s * 0.46;
            double z = -1.1;
            k.Box(DARK, (0.05, 1.25, 0.74), (x, 1.28, z));
            k.Box(0x5f6a6c, (0.03, 0.24, 0.4), (x + s * 0.03, 1.66, z - 0.1));
            k.Box(0xc9c4b4, (0.03, 0.12, 0.3), (x + s * 0.03, 1.44, z - 0.1));
            for (var i = 0; i < 3; i++)
                k.Box(new List<double> { 0x9a8a22, 0x2a6a46, 0x8a3a2a }[i], (0.03, 0.12, 0.12), (x + s * 0.03, 1.22, z - 0.26 + i * 0.16));
            k.Box(0x2c6a3c, (0.09, 0.1, 0.1), (x + s * 0.06, 1.0, z + 0.26));
            if (hung)
            {
                k.Box(0x1f7a3a, (0.12, 0.24, 0.07), (x + s * 0.12, 1.08, z + 0.26), (0, 0, s * 0.3));
                k.Box(STEEL, (0.04, 0.2, 0.04), (x + s * 0.16, 0.9, z + 0.26), (0, 0, s * 0.5));
            }
            var hose = new CatmullRomCurve3(new List<Vector3> { new Vector3(x + s * 0.12, 1.14, 0.26), new Vector3(x + s * 0.3, 0.6, 0.34),
                new Vector3(x + s * 0.22, 0.34, 0.46), new Vector3(x + s * 0.12, 0.9, 0.52), new Vector3(x, 2.3, 0.44) });
            k.Add(Paint(DARK, 0.05), new TubeGeometry(hose, 16, 0.025, 6), (0, 0, z));
        }
        public static readonly Table<Func<Table<object>, SetView>> FUEL_PIECES = new Table<Func<Table<object>, SetView>> {
            // The roof over the pumps: `w` across x, `d` deep, its underside at 4.6 m. `text` on its near edge.
            ["fuelCanopy"] = p =>
            {
                double w = Num(p["w"], 42);
                double d = Num(p["d"], 14);
                var k = new PartKit();
                k.Box(0x9c988c, (w, 0.12, d), (0, 4.66, 0));
                k.Box(CREAM, (w + 0.2, 0.3, d + 0.2), (0, 5.62, 0));
                k.Box(MUSTARD, (w + 0.26, 0.16, d + 0.26), (0, 4.72, 0));
                k.Box(TEAL, (w + 0.2, 0.72, d + 0.2), (0, 5.14, 0));
                // The panels and lamps underneath.
                for (double x = -w / 2 + 2; x < w / 2; x += 4)
                {
                    k.Box(0x6d6a62, (0.05, 0.02, d - 0.4), (x, 4.59, 0));
                    foreach (var z in new List<double> { -d / 4, d / 4 })
                        k.Box(0xe8e4d4, (0.7, 0.05, 0.7), (x + 2 > w / 2 ? x : x + 2, 4.58, z));
                }
                var g = k.Bake("set:fuelCanopy");
                var text = Str(p["text"], "LAST CHANCE FUEL");
                Sign(g, text, 7, 0.66, (-w / 2 + 6, 5.14, -d / 2 - 0.12), Math.PI, "#e8dcb8", "#1d6a6c");
                Sign(g, text, 7, 0.66, (w / 2 - 6, 5.14, d / 2 + 0.12), 0, "#e8dcb8", "#1d6a6c");
                return g;
            },
            // One raised island: curb, pump, the canopy's column, a bin, and the round guard at its near end (-z).
            ["fuelIsland"] = p =>
            {
                var k = new PartKit();
                double len = Num(p["len"], 10);
                k.Box(MUSTARD, (1.36, 0.14, len), (0, 0.07, 0));
                k.Box(0x9c988c, (1.1, 0.02, len - 0.26), (0, 0.15, 0));
                // The pump: a tall housing with a cap, a face on each side.
                k.Box(0x8d9092, (0.86, 2.7, 1.0), (0, 1.45, -1.1));
                k.Box(CREAM, (1.24, 0.24, 1.3), (0, 2.9, -1.1));
                foreach (var s in new List<double> { -1, 1 })
                    PumpFace(k, s, !(Equals(p["out"], true) && s < 0));
                // The column that holds the roof up.
                k.Box(0x6a5a4c, (0.8, 2.5, 0.8), (0, 1.35, 1.5));
                k.Box(TEAL, (0.32, 4.6, 0.32), (0, 2.3, 1.5));
                // A rubbish bin with the squeegee bucket on it.
                k.Box(DARK, (0.6, 0.95, 0.6), (0, 0.62, -2.6));
                k.Box(0x2c2f34, (0.66, 0.1, 0.66), (0, 1.12, -2.6));
                // The guard: half a drum of concrete, painted.
                double z = -len / 2 - 1;
                k.Add(Paint(TEAL), new CylinderGeometry(0.85, 0.85, 0.95, 20, 1, false, H, Math.PI), (0, 0.47, z + 0.3));
                k.Box(TEAL, (1.7, 0.95, 0.05), (0, 0.47, z + 0.3));
                k.Add(Paint(0xa8a294), new CylinderGeometry(0.9, 0.9, 0.07, 20, 1, false, H, Math.PI), (0, 0.97, z + 0.3));
                var g = k.Bake("set:fuelIsland");
                var n = Str(p["text"], "7");
                foreach (var s in new List<double> { -1, 1 })
                    Sign(g, n, 0.5, 0.36, (s * 0.44, 2.36, -1.1), s * H, "#e8dcb8", "#1c1e22");
                return g;
            },
            // The nozzle lying where it fell, its hose running back to the pump (which stands at +x).
            ["nozzleDown"] = _ =>
            {
                var k = new PartKit();
                var hose = new CatmullRomCurve3(new List<Vector3> { new Vector3(0.05, 0.05, 0), new Vector3(0.3, 0.03, 0.2), new Vector3(0.62, 0.05, 0.05),
                    new Vector3(0.95, 0.5, 0.3), new Vector3(1.02, 1.3, 0.4) });
                k.Add(Paint(DARK, 0.05), new TubeGeometry(hose, 18, 0.025, 6), (0, 0, 0));
                k.Box(0x1f7a3a, (0.24, 0.08, 0.11), (-0.05, 0.06, 0), (0, 0.4, 0));
                k.Tube(STEEL, (0.018, 0.018, 0.24), (-0.25, 0.06, 0.06), (0, 0.4, H), 8);
                return k.Build("set:nozzleDown");
            },
            // What was in his pockets: a phone, a wallet, keys.
            ["phoneAndWallet"] = _ => new PartKit().Box(0x14161a, (0.08, 0.014, 0.16), (0, 0.01, 0), (0, 0.5, 0)).Box(0x3a4a5a, (0.066, 0.003, 0.14), (0, 0.0185, 0), (0, 0.5, 0)).Box(0x4a2e1c, (0.12, 0.03, 0.1), (0.3, 0.016, 0.12), (0, -0.4, 0)).Box(STEEL, (0.05, 0.01, 0.03), (0.12, 0.008, 0.26), (0, 1, 0)).Build("set:phoneAndWallet"),
            // A speedboat on its trailer, bow toward +z.
            ["boatTrailer"] = _ =>
            {
                var k = new PartKit();
                var hull = new CylinderGeometry(1.15, 0.45, 5.4, 14, 1, false, 0, Math.PI).RotateZ(H).RotateY(H);
                k.Add(Paint(0x24304c), hull.RotateX(Math.PI).Translate(0, 0, 0), (0, 1.5, 0));
                k.Box(0x24304c, (2.2, 0.75, 4.6), (0, 1.35, -0.4));
                k.Box(CREAM, (2.26, 0.14, 4.7), (0, 1.78, -0.4));
                k.Add(Paint(0x24304c), new ConeGeometry(1.1, 2.1, 4).RotateY(H / 2).RotateX(H).Scale(1, 0.55, 1), (0, 1.42, 2.9));
                k.Box(0x5a5e66, (1.7, 0.1, 3), (0, 1.88, -0.7));
                k.Box(0x9aa4ac, (1.6, 0.5, 0.05), (0, 2.12, 0.9), (-0.6, 0, 0));
                foreach (var x in new List<double> { -0.8, 0.8 })
                {
                    foreach (var z in new List<double> { -1.6, 0.4 })
                        k.Tube(STEEL, (0.025, 0.025, 1.1), (x, 2.4, z), (0, 0, 0), 6);
                }
                k.Box(0x2a3a5a, (1.9, 0.06, 2.3), (0, 2.96, -0.6));
                k.Box(DARK, (0.45, 0.9, 0.5), (0, 1.6, -3));
                foreach (var x in new List<double> { -0.6, 0.6 })
                    k.Box(0x6a6e74, (0.1, 0.12, 6), (x, 0.66, -0.1));
                k.Box(0x6a6e74, (0.12, 0.12, 2), (0, 0.6, 3.7));
                foreach (var x in new List<double> { -1.15, 1.15 })
                {
                    foreach (var z in new List<double> { -1.2, -0.4 })
                        k.Tube(DARK, (0.34, 0.34, 0.24), (x, 0.34, z), (0, 0, H), 16);
                }
                return k.Bake("set:boatTrailer");
            },
            // The shop across the lot, its front toward +z: `w` wide.
            ["fuelStore"] = p =>
            {
                double w = Num(p["w"], 26);
                var k = new PartKit();
                k.Box(0x9a835e, (w, 5, 12), (0, 2.5, -6));
                k.Box(0x7c6748, (w + 0.4, 0.5, 12.4), (0, 5, -6));
                k.Box(0x8a7452, (8, 6.4, 1.4), (0, 3.2, 0.2));
                k.Box(TEAL, (w + 0.1, 0.5, 0.2), (0, 3.6, 0.08));
                for (var i = 0; i < 6; i++)
                {
                    double x = -w / 2 + 2 + (i * (w - 4)) / 5;
                    if (Math.Abs(x) > 4.4)
                        k.Box(0x2c3a44, (2.9, 2.2, 0.1), (x, 1.6, 0.04));
                }
                k.Box(0x2c3a44, (3.4, 2.6, 0.1), (0, 1.4, 0.94));
                k.Box(STEEL, (0.08, 2.6, 0.12), (0, 1.4, 0.98));
                foreach (var x in new List<double> { -6, 6.5 })
                    k.Box(0xa8b4b8, (1.5, 1.9, 0.8), (x, 0.95, 0.6));
                var g = k.Bake("set:fuelStore");
                Sign(g, "LAST CHANCE\nBAIT  ICE  JERKY", 6.4, 2, (0, 4.9, 0.92), 0, "#e8dcb8", "#1d6a6c");
                return g;
            },
            // A block wall along x, `len` long.
            ["blockWall"] = p =>
            {
                double len = Num(p["len"], 30);
                var k = new PartKit();
                k.Box(0x6e5442, (len, 1.8, 0.25), (0, 0.9, 0));
                k.Box(0x5a4434, (len, 0.12, 0.34), (0, 1.84, 0));
                for (double x = -len / 2; x <= len / 2; x += 6)
                    k.Box(0x5a4434, (0.45, 2.05, 0.45), (x, 1.02, 0));
                return k.Bake("set:blockWall");
            },
            // Bare hills on the horizon along x, `len` long.
            ["desertHills"] = p =>
            {
                double len = Num(p["len"], 300);
                var k = new PartKit();
                double n = 14;
                foreach (var (row, hex) in new List<(double, double)> { (0, 0x8b8494), (1, 0x93826f) })
                {
                    var s = new Shape();
                    s.MoveTo(-len / 2, 0);
                    for (var i = 0; i <= n; i++)
                    {
                        double v = V8.Sin(i * 12.9 + row * 47) * 43758.5;
                        s.LineTo(-len / 2 + (i * len) / n, (row != 0 ? 3 : 8) + (v - Math.Floor(v)) * (row != 0 ? 5 : 13));
                    }
                    s.LineTo(len / 2, 0);
                    s.ClosePath();
                    k.Add(Paint(hex, 0.3), new ShapeGeometry(s), (0, 0, row * 12));
                }
                return k.Build("set:desertHills", false);
            },
            // The back of a pickup let down: the gate lying flat and what is in the bed. Set it at the truck's back edge, which faces -z.
            ["tailgateDown"] = _ =>
            {
                var k = new PartKit();
                k.Box(0x9a9ea4, (1.6, 0.06, 0.56), (0, 0.84, -0.3));
                k.Box(0x2a2c30, (1.5, 0.02, 0.5), (0, 0.875, -0.3));
                k.Box(0x17181b, (1.56, 0.46, 0.02), (0, 1.08, -0.015));
                // A compressor, a toolbox, a coil of air line.
                k.Tube(0x8a3a2a, (0.17, 0.17, 0.62), (-0.36, 1.07, -0.03), (0, 0, H), 14);
                k.Box(0x3a4a5a, (0.5, 0.26, 0.06), (0.42, 1.01, -0.04));
                k.Box(STEEL, (0.2, 0.03, 0.05), (0.42, 1.16, -0.06));
                k.Add(Paint(MUSTARD), new TorusGeometry(0.13, 0.025, 6, 16), (0.05, 1.03, -0.05));
                return k.Bake("set:tailgateDown");
            } };
    }
}
