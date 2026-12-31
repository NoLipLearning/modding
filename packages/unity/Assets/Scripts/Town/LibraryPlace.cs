using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.TicketPlace;

namespace PaidLeave.Town
{
    using Side = PaidLeave.Three.Side;
    public static partial class LibraryPlace
    {
        /// The town library of "Third Time Today": the lobby he lies down in, the room of books behind its glass
        /// doors, the office behind the desk's hatch, and the street outside the windows. Everything beyond the
        /// lobby is only looked at: the level's walls stop people at the glass. Stood at the lobby's middle, with
        /// the front doors on +z.
        internal static readonly double W = 8;
        internal static readonly double D = 7;
        internal static readonly double H = 2.9;
        /// Under a ceiling: colours carry some light of their own.
        internal static MeshToonMaterial Lit(double hex, double k = 0.28) => Toon(hex, new ToonOpts { raw = false, emissive = hex, emissiveIntensity = k });
        internal static double Jit(double i, double k)
        {
            double v = V8.Sin(i * 73.3 + k * 219.1) * 43758.5453;
            return v - Math.Floor(v);
        }
        internal static readonly double STEEL = 0x3d5f50;
        internal static readonly double WOOD = 0x9a6c3c;
        internal static readonly (double, double, double, double, double, double, double) SPINES = (0x8a3a30, 0x3a5a7a, 0xb08a3a, 0x4a6a48, 0x6a4a6a, 0xc8bfa4, 0x2f3a4a);
        /// Every plain colour with some light of its own becomes one mesh: colour and light sit in its corners.
        internal static MeshToonMaterial glowMat;
        internal static Material Glowing()
        {
            if (glowMat != null)
                return glowMat;
            var m = ToonUnique(new ToonOpts { color = 0xffffff, raw = true });
            m.vertexColors = true;
            // Lit by the colours it has at its corners under the name `glow`.
            m.self = new double[] { 0, 0, 0, 0, 1 };
            return (glowMat = m);
        }
        internal static Group OneGlow(Group g)
        {
            var lights = g.children.Map(o => o as Mesh).Filter(o =>
                {
                    var m = o?.material as MeshToonMaterial;
                    return Js.Truthy(m?.emissive?.GetHex()) && m.map == null && !m.transparent && !m.vertexColors;
            });
            var geos = lights.Map(o =>
                {
                    var it_1 = o.material as MeshToonMaterial;
                    var color = it_1.color;
                    var emissive = it_1.emissive;
                    var k = it_1.emissiveIntensity;
                    double n = o.geometry.attributes["position"].count;
                    void Put(string name, double r, double gr, double b)
                    {
                        var a = new float[(int)(n * 3)];
                        for (var i = 0; i < n; i++)
                            a.Set(new List<double> { r, gr, b }, i * 3);
                        o.geometry.SetAttribute(name, new BufferAttribute(a, 3));
                    }
                    Put("color", color.r, color.g, color.b);
                    Put("glow", emissive.r * k, emissive.g * k, emissive.b * k);
                    return o.geometry;
            });
            var mesh = new Mesh(BufferGeometry.Merge(geos), Glowing());
            mesh.castShadow = mesh.receiveShadow = true;
            g.Remove(lights.ToArray());
            foreach (var geo in geos)
                geo.Dispose();
            g.Add(mesh);
            return g;
        }
        /// One face of a thing nobody can see the rest of: `w` by `h`, facing +z (or turned).
        internal static void Face(Batch b, Material mat, double w, double h, double x, double y, double z, AddOptions o = null)
        {
            o ??= new AddOptions();
            b.Add(mat, new PlaneGeometry(w, h), x, y, z, o);
        }
        internal static readonly AddOptions UP = new AddOptions { rx = -Math.PI / 2 };
        internal static readonly AddOptions DOWN = new AddOptions { rx = Math.PI / 2 };
        internal static Material glassMat;
        /// Clear glass with a little sky on it.
        internal static Material Glass() => (glassMat ??= ToonUnique(new ToonOpts { color = 0xcfe2e8, raw = true, transparent = true, opacity = 0.13, depthWrite = false }));
        internal static Material shineMat;
        /// The slanted streaks that say there is glass there.
        internal static Material Shine() => (shineMat ??= ToonUnique(new ToonOpts { color = 0xffffff, raw = true, transparent = true, opacity = 0.2,
            depthWrite = false, side = Side.Double }));
        /// Glazing `w` wide and `h` high, its foot at `y`, in a wall along x (or along z with `side`): a steel
        /// frame, `n` lights, a pane in each and streaks across some of them.
        internal static void Glazed(Batch b, double x, double y, double z, double w, double h, double n, bool side = false, double? rail = null)
        {
            var steel = Toon(STEEL);
            void Put(Material mat, double len, double high, double deep, double along, double up)
            {
                if (side)
                    b.Box(mat, deep, high, len, x, y + up, z + along);
                else
                    b.Box(mat, len, high, deep, x + along, y + up, z);
            }
            for (var i = 0; i <= n; i++)
                Put(steel, 0.09, h, 0.13, -w / 2 + (i * w) / n, h / 2);
            Put(steel, w + 0.09, 0.1, 0.13, 0, 0.05);
            Put(steel, w + 0.09, 0.1, 0.13, 0, h - 0.05);
            if (Js.Truthy(rail))
                Put(steel, w, 0.07, 0.11, 0, rail.Value);
            Put(Glass(), w, h, 0.012, 0, h / 2);
            for (var i = 0; i < n; i++)
            {
                double c = -w / 2 + ((i + 0.5) * w) / n;
                double lw = w / n;
                foreach (var (off, wide) in new List<(double, double)> { (-0.12, 0.09), (0.08, 0.035) })
                {
                    double tilt = 0.35;
                    double len = Math.Min(h * 0.62, (lw * 0.5) / Math.Sin(tilt));
                    var streak = new PlaneGeometry(wide, len);
                    double at = c + off * lw;
                    if (side)
                        b.Add(Shine(), streak, x - 0.02, y + h * 0.58, z + at, new AddOptions { ry = Math.PI / 2, rz = tilt });
                    else
                        b.Add(Shine(), streak, x + at, y + h * 0.58, z - 0.02, new AddOptions { rz = tilt });
                }
            }
        }
        /// A case of books `w` long along x, facing +z (or along z, facing +x, with `side`), its shelves full. They are
        /// only ever seen from the front, so that is all there is of a book. `fat`: fewer, thicker ones for the far rows.
        internal static void Bookcase(Batch b, double x, double z, double w, double seed, BookcaseOptions undefined_ = null)
        {
            var it_2 = (undefined_ ?? new BookcaseOptions());
            var side = it_2.side ?? false;
            var h = it_2.h ?? 1.95;
            var fat = it_2.fat ?? 1;
            var wood = Lit(0x7d5632, 0.2);
            double ry = side ? Math.PI / 2 : 0;
            // `along` the case and `out` of its front.
            (double, double, double) At(double along, double up, double @out) => side ? ((x + @out, up, z - along)) : ((x + along, up, z + @out));
            void Post(double len, double high, double deep, double along, double up) => b.Box(wood, side ? deep : len, high, side ? len : deep, At(along, up, 0).Item1,
                At(along, up, 0).Item2, At(along, up, 0).Item3);
            foreach (var s in new List<double> { -1, 1 })
                Post(0.05, h, 0.42, (s * w) / 2, h / 2);
            Face(b, wood, w, h, At(0, h / 2, 0.02).Item1, At(0, h / 2, 0.02).Item2, At(0, h / 2, 0.02).Item3, new AddOptions { ry = ry });
            double rows = Js.Round(h / 0.4);
            double Foot(double r) => 0.06 + (r * (h - 0.08)) / rows;
            for (var r = 0; r <= rows; r++)
            {
                Face(b, wood, w, 0.04, At(0, Foot(r), 0.21).Item1, At(0, Foot(r), 0.21).Item2, At(0, Foot(r), 0.21).Item3, new AddOptions { ry = ry });
                var top = new PlaneGeometry(w, 0.21).RotateX(-Math.PI / 2);
                b.Add(wood, top, At(0, Foot(r) + 0.02, 0.105).Item1, At(0, Foot(r) + 0.02, 0.105).Item2, At(0, Foot(r) + 0.02, 0.105).Item3, new AddOptions { ry = ry });
            }
            for (var r = 0; r < rows; r++)
            {
                double from = -w / 2 + 0.05;
                for (var i = 0; from < w / 2 - 0.12 * fat; i++)
                {
                    double k = seed * 97 + r * 31 + i + 500;
                    double thick = (0.07 + Jit(k, 1) * 0.12) * fat;
                    double tall = 0.2 + Jit(k, 2) * 0.1;
                    var spine = Lit(Js.Of(SPINES, (int)Math.Floor(Jit(k, 4) * 7)), 0.24);
                    // A gap here and there, where one is out on loan.
                    if (Jit(k, 3) > 0.1)
                        Face(b, spine, thick - 0.012, tall, At(from + thick / 2, Foot(r) + 0.03 + tall / 2, 0.2).Item1,
                            At(from + thick / 2, Foot(r) + 0.03 + tall / 2, 0.2).Item2, At(from + thick / 2, Foot(r) + 0.03 + tall / 2, 0.2).Item3, new AddOptions { ry = ry });
                    from += thick;
                }
            }
        }
        internal static void Board(Batch b, string t, string ink, string paper, double w, double h, double x, double y, double z,
            double ry) => b.Add(SignMat(t, ink, paper, w, h), new PlaneGeometry(w, h), x, y, z, new AddOptions { ry = ry });
        /// The room of books behind the glass doors at the back.
        internal static void Stacks(Batch b)
        {
            var (z0, z1) = (-D / 2 - 0.2, (double)(-13));
            double mid = (z0 + z1) / 2;
            double len = z0 - z1;
            var wall = Lit(0xd6cdb8);
            b.Box(Lit(0x5f6a62, 0.2), 14, 0.03, len, 0, 0.01, mid);
            b.Box(Lit(0xd9d6cc, 0.5), 14, 0.1, len, 0, H + 0.05, mid);
            foreach (var s in new List<double> { -1, 1 })
                b.Box(wall, 0.2, H, len, s * 7, H / 2, mid);
            b.Box(wall, 14, H, 0.2, 0, H / 2, z1);
            foreach (var x in new List<double> { -3.6, 0, 3.6 })
            {
                foreach (var z in new List<double> { -5.6, -8.6, -11.4 })
                    b.Box(Lit(0xffffff, 1), 1.3, 0.04, 0.5, x, H - 0.01, z);
            }
            // The way down the middle, and rows of cases on both sides of it.
            for (var i = 0; i < 4; i++)
            {
                foreach (var s in new List<double> { -1, 1 })
                    Bookcase(b, s * 3.6 - 0.6, -6.6 - i * 1.7, 3.8, i * 2 + (s > 0 ? 1 : 0), new BookcaseOptions { fat = i != 0 ? 3.4 : 1.6 });
            }
            Bookcase(b, 0, z1 + 0.35, 3.4, 11, new BookcaseOptions { h = 2.3, fat = 1.8 });
            // A reading table with a lamp on it.
            var wood = Lit(WOOD, 0.2);
            b.Box(wood, 1.7, 0.07, 0.9, 2.6, 0.74, -4.9);
            foreach (var (x, z) in new List<(double, double)> { (1.85, -4.55), (3.35, -4.55), (1.85, -5.25), (3.35, -5.25) })
                b.Box(wood, 0.07, 0.72, 0.07, x, 0.36, z);
            b.Box(Lit(0x2f6a4a, 0.5), 0.42, 0.12, 0.2, 2.6, 1.14, -4.9);
            b.Box(Toon(0xa88a3c), 0.04, 0.32, 0.04, 2.6, 0.93, -4.9);
            b.Box(Lit(0xf0ead6), 0.44, 0.03, 0.3, 2.1, 0.79, -4.85, null, 0.2);
        }
        /// The office behind the hatch: shelves of returns, a screen, a lamp, a calendar.
        internal static void Office(Batch b, double hz)
        {
            double x0 = -W / 2 - 0.2;
            var (w, d) = (2.9, 5.0);
            double x = x0 - w / 2;
            var wall = Lit(0xb9c0b0);
            b.Box(Lit(0x5d5a55, 0.2), w, 0.03, d, x, 0.01, hz);
            b.Box(Lit(0xd9d6cc, 0.5), w, 0.1, d, x, H + 0.05, hz);
            b.Box(Lit(0xffffff, 1), 0.6, 0.04, 1.2, x, H - 0.01, hz);
            b.Box(wall, 0.2, H, d, x0 - w, H / 2, hz);
            foreach (var s in new List<double> { -1, 1 })
                b.Box(wall, w, H, 0.2, x, H / 2, hz + (s * d) / 2);
            Bookcase(b, x0 - w + 0.35, hz - 0.9, 2.6, 21, new BookcaseOptions { side = true, h = 2.2, fat = 1.3 });
            // A filing cabinet with a kettle on it, and a door that says so.
            b.Box(Lit(0x7c8a84, 0.2), 0.6, 1.3, 0.55, x0 - w + 0.42, 0.65, hz + 0.85);
            foreach (var y in new List<double> { 0.3, 0.7, 1.1 })
                b.Box(Toon(0x3b4440), 0.02, 0.03, 0.2, x0 - w + 0.73, y, hz + 0.85);
            b.Add(Toon(0xc8ccd0), new CylinderGeometry(0.09, 0.12, 0.22, 10), x0 - w + 0.42, 1.41, hz + 0.85);
            b.Box(Lit(0x6d4a30, 0.2), 0.06, 2.05, 0.9, x0 - w + 0.13, 1.03, hz + 1.8);
            Board(b, "STAFF", "#efe9dc", "#3d5f50", 0.44, 0.16, x0 - w + 0.17, 1.6, hz + 1.8, Math.PI / 2);
            // On the counter: the screen's back, a stack of returns, the bell.
            b.Box(Toon(0x2a2e33), 0.05, 0.3, 0.44, x0 - 0.02, 1.32, hz + 0.72);
            b.Box(Toon(0x2a2e33), 0.14, 0.08, 0.14, x0 - 0.02, 1.13, hz + 0.72);
            for (var i = 0; i < 4; i++)
                b.Box(Lit(Js.Of(SPINES, (i * 3) % 7), 0.2), 0.2, 0.045, 0.28, x0 + 0.24, 1.115 + i * 0.047, hz - 0.82, null, i * 0.13);
            b.Add(Toon(0xc9a24a), new SphereGeometry(0.055, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), x0 + 0.38, 1.09, hz + 0.3);
        }
        public static Group LibraryLobby()
        {
            var b = new Batch();
            var wall = Lit(0xcbc3b2);
            var skirt = Lit(0x6f5a44, 0.2);
            var wood = Lit(WOOD, 0.18);
            double z = D / 2;
            double x1 = W / 2;
            // Carpet tiles, two greys by turns, and a ceiling of panels.
            b.Box(Lit(0x75726c, 0.2), W, 0.03, D, 0, 0.015, 0);
            for (var i = 0; i < 8; i++)
            {
                for (var k = 0; k < 7; k++)
                {
                    if ((i + k) % 2 != 0)
                        Face(b, Lit(0x6c6963, 0.2), 1, 1, -3.5 + i, 0.032, -3 + k, UP);
                }
            }
            b.Box(Lit(0xd9d6cc, 0.5), W, 0.1, D, 0, H + 0.05, 0);
            for (var i = 1; i < 8; i++)
                Face(b, Lit(0xb9b6ac, 0.45), 0.025, D, -4 + i, H - 0.01, 0, DOWN);
            for (var k = 0; k < 6; k++)
                Face(b, Lit(0xb9b6ac, 0.45), W, 0.025, 0, H - 0.01, -2.5 + k, DOWN);
            foreach (var x in new List<double> { -1.5, 1.5 })
            {
                foreach (var c in new List<double> { -2, 1 })
                    b.Box(Lit(0xffffff, 1), 0.95, 0.03, 0.95, x, H - 0.012, c);
            }
            // The back: glass doors to the books, between two stretches of wall.
            var (g0, g1) = (-1.8, 0.5);
            b.Box(wall, g0 + x1, H, 0.2, (g0 - x1) / 2, H / 2, -z - 0.1);
            b.Box(wall, x1 - g1, H, 0.2, (g1 + x1) / 2, H / 2, -z - 0.1);
            b.Box(wall, g1 - g0, H - 2.25, 0.2, (g0 + g1) / 2, (H + 2.25) / 2, -z - 0.1);
            Glazed(b, (g0 + g1) / 2, 0, -z - 0.06, g1 - g0, 2.25, 2, false, 1);
            foreach (var s in new List<double> { -1, 1 })
                b.Box(Toon(0xb8bcc0), 0.05, 0.4, 0.07, (g0 + g1) / 2 + s * 0.12, 1.1, -z + 0.04);
            Board(b, "READING ROOM", "#efe9dc", "#3d5f50", 1.5, 0.24, (g0 + g1) / 2, 2.5, -z + 0.01, 0);
            Stacks(b);
            // The desk's side, with the hatch in it.
            double hz = -0.4;
            b.Box(wall, 0.2, 1.05, D, -x1 - 0.1, 0.525, 0);
            b.Box(wall, 0.2, H - 2.05, D, -x1 - 0.1, (H + 2.05) / 2, 0);
            b.Box(wall, 0.2, 1, z + hz - 1.1, -x1 - 0.1, 1.55, (-z + hz - 1.1) / 2);
            b.Box(wall, 0.2, 1, z - hz - 1.1, -x1 - 0.1, 1.55, (z + hz + 1.1) / 2);
            foreach (var s in new List<double> { -1, 1 })
                b.Box(wood, 0.3, 1.1, 0.1, -x1 - 0.05, 1.55, hz + s * 1.1);
            b.Box(wood, 0.3, 0.1, 2.3, -x1 - 0.05, 2.08, hz);
            b.Box(wood, 0.55, 0.08, 2.3, -x1 + 0.05, 1.05, hz);
            // Panels under the counter.
            for (var i = 0; i < 3; i++)
                b.Box(wood, 0.03, 0.75, 0.66, -x1 + 0.015, 0.55, hz - 0.75 + i * 0.75);
            Office(b, hz);
            // The street side: two glass leaves and a side light each side of them.
            b.Box(wall, 1.6, H, 0.2, -x1 + 0.8, H / 2, z + 0.1);
            b.Box(wall, 1.6, H, 0.2, x1 - 0.8, H / 2, z + 0.1);
            b.Box(wall, W, H - 2.3, 0.2, 0, (H + 2.3) / 2, z + 0.1);
            Glazed(b, 0, 0, z + 0.06, 4.8, 2.3, 4, false, 1);
            foreach (var s in new List<double> { -1, 1 })
                b.Box(Toon(0xb8bcc0), 0.7, 0.05, 0.06, s * 0.6, 1.0, z - 0.03);
            Board(b, "WAY OUT", "#ffffff", "#3d5f50", 0.8, 0.2, 0, 2.5, z - 0.01, Math.PI);
            // The long window on the right, over a low wall.
            var (w0, w1, sill, top) = (-0.9, 3.2, 0.95, 2.4);
            b.Box(wall, 0.2, H, w0 + z, x1 + 0.1, H / 2, (w0 - z) / 2);
            b.Box(wall, 0.2, H, z - w1, x1 + 0.1, H / 2, (z + w1) / 2);
            b.Box(wall, 0.2, sill, w1 - w0, x1 + 0.1, sill / 2, (w0 + w1) / 2);
            b.Box(wall, 0.2, H - top, w1 - w0, x1 + 0.1, (H + top) / 2, (w0 + w1) / 2);
            Glazed(b, x1 + 0.08, sill, (w0 + w1) / 2, w1 - w0, top - sill, 3, true);
            b.Box(wood, 0.3, 0.05, w1 - w0 + 0.2, x1 - 0.03, sill, (w0 + w1) / 2);
            // A heater under it.
            b.Box(Lit(0xd8d6cc, 0.2), 0.12, 0.5, 1.5, x1 - 0.08, 0.42, 2.45);
            for (var i = 0; i < 9; i++)
                b.Box(Toon(0x9c9a92), 0.02, 0.42, 0.03, x1 - 0.145, 0.42, 1.8 + i * 0.16);
            // Skirting where there is wall.
            b.Box(skirt, g0 + x1, 0.12, 0.03, (g0 - x1) / 2, 0.08, -z + 0.015);
            b.Box(skirt, x1 - g1, 0.12, 0.03, (g1 + x1) / 2, 0.08, -z + 0.015);
            foreach (var s in new List<double> { -1, 1 })
            {
                b.Box(skirt, 0.03, 0.12, D, s * (x1 - 0.015), 0.08, 0);
                b.Box(skirt, 1.6, 0.12, 0.03, s * (x1 - 0.8), 0.08, z - 0.015);
            }
            Board(b, "HARLOW COUNTY\nPUBLIC LIBRARY", "#24483a", "#ece7d8", 2.2, 0.7, 2.25, 2.2, -z + 0.01, 0);
            Board(b, "QUIET PLEASE\nPEOPLE ARE\nLOOKING THINGS UP", "#1f2a3a", "#e6d9a8", 0.9, 0.7, -2.75, 1.95, -z + 0.01, 0);
            Board(b, "NO SHOES\nNO SHIRT\nNO SLEEPING", "#5a1f1a", "#efe9dc", 0.7, 0.9, x1 - 0.01, 1.7, -2.9, -Math.PI / 2);
            Board(b, "ASK HERE", "#ffffff", "#3d5f50", 0.9, 0.24, -x1 + 0.02, 2.32, hz, Math.PI / 2);
            Board(b, "OPEN\nMON TO SAT\n9 TO 5", "#24483a", "#ece7d8", 0.7, 0.8, -3.2, 1.6, z - 0.01, Math.PI);
            // The notice board, with papers pinned on it.
            b.Box(wood, 0.05, 1.0, 1.3, x1 - 0.03, 1.6, -1.75);
            b.Box(Lit(0xb08a5a, 0.2), 0.055, 0.88, 1.18, x1 - 0.03, 1.6, -1.75);
            for (var i = 0; i < 7; i++)
                b.Box(Lit(new List<double> { 0xe8e2cc, 0xd8c070, 0xb8ccd4, 0xd89a8a }[i % 4]), 0.02, 0.26 + Jit(i, 5) * 0.06, 0.2, x1 - 0.06, 1.38 + (i % 2) * 0.42,
                    -2.2 + Math.Floor((double)i / 2) * 0.3);
            // A clock over the way out.
            var clock = new CylinderGeometry(0.17, 0.17, 0.04, 14);
            b.Add(Toon(0x2a2e33), clock, 3.2, 2.3, z - 0.02, new AddOptions { rx = Math.PI / 2 });
            b.Add(Lit(0xf4f1e6, 0.5), new CylinderGeometry(0.145, 0.145, 0.05, 14), 3.2, 2.3, z - 0.025, new AddOptions { rx = Math.PI / 2 });
            b.Box(Toon(0x1c1f22), 0.012, 0.11, 0.012, 3.2, 2.35, z - 0.055);
            b.Add(Toon(0x1c1f22), new BoxGeometry(0.012, 0.09, 0.012), 3.24, 2.28, z - 0.055, new AddOptions { rz = 1 });
            // A wet mat in front of the doors, and a plant that has given up.
            b.Box(Toon(0x3b3a38), 2.4, 0.02, 1.1, 0, 0.042, z - 0.75);
            b.Add(Toon(0x7a4a38), new CylinderGeometry(0.22, 0.17, 0.4, 10), -3.4, 0.22, 2.9);
            for (var i = 0; i < 9; i++)
                b.Add(Toon(i % 3 != 0 ? 0x5c6b3c : 0x8a7a44), new ConeGeometry(0.05, 0.75, 4), -3.4 + Math.Cos(i) * 0.12, 0.72, 2.9 + Math.Sin(i) * 0.12,
                    new AddOptions { rz = Math.Cos(i) * -0.45, rx = Math.Sin(i) * 0.45 });
            // The late box, chairs with a low table of magazines, and a rack of leaflets.
            b.Box(Toon(0x4a6f8a), 0.7, 1.1, 0.6, x1 - 0.45, 0.55, 1.2);
            b.Box(Toon(0x1f2a33), 0.05, 0.12, 0.42, x1 - 0.81, 0.92, 1.2);
            Board(b, "LATE BOOKS", "#ffffff", "#35546b", 0.5, 0.16, x1 - 0.815, 0.68, 1.2, -Math.PI / 2);
            for (var i = 0; i < 3; i++)
            {
                double cx = 1.2 + i * 0.62;
                b.Box(Toon(0x54697a), 0.52, 0.09, 0.5, cx, 0.44, -z + 0.45);
                b.Box(Toon(0x54697a), 0.52, 0.45, 0.07, cx, 0.78, -z + 0.2);
                foreach (var s in new List<double> { -1, 1 })
                {
                    foreach (var d in new List<double> { 0.25, 0.65 })
                        b.Box(Toon(0x8f9498), 0.035, 0.4, 0.035, cx + s * 0.22, 0.2, -z + d);
                }
            }
            b.Box(wood, 0.95, 1.45, 0.16, -2.75, 0.73, -z + 0.1);
            for (var r = 0; r < 3; r++)
            {
                b.Box(wood, 0.95, 0.05, 0.3, -2.75, 0.32 + r * 0.42, -z + 0.2);
                for (var i = 0; i < 4; i++)
                    b.Box(Lit(new List<double> { 0xe8e2cc, 0x9ab8c4, 0xd8a070, 0x9ab08a, 0xc88a8a }[(r * 2 + i) % 5]), 0.17, 0.26, 0.03, -3.1 + i * 0.23, 0.48 + r * 0.42, -z + 0.25);
            }
            return OneGlow(Done(b, "libraryLobby"));
        }
        /// Main Street, as it is seen through the glass: a paved forecourt, the road, and the shops across it.
        public static Group LibraryStreet()
        {
            var b = new Batch();
            var paving = Toon(0xa9a79f);
            var joint = Toon(0x8b8982);
            double z0 = D / 2 + 0.2;
            b.Box(paving, 46, 0.03, 6, 0, 0.005, z0 + 3);
            for (int x = -22; x <= 22; x += 2)
                b.Box(joint, 0.03, 0.032, 6, x, 0.006, z0 + 3);
            for (var k = 1; k < 3; k++)
                b.Box(joint, 46, 0.032, 0.03, 0, 0.006, z0 + k * 2);
            b.Box(Toon(0xc4c1b6), 60, 0.05, 0.25, 0, 0.02, z0 + 6.1);
            b.Box(Toon(0x4d4f52), 70, 0.02, 7.6, 0, 0.004, z0 + 10);
            for (int x = -33; x < 34; x += 3)
                b.Box(Toon(0xd8c25a), 1.4, 0.024, 0.12, x, 0.006, z0 + 10);
            b.Box(Toon(0xc4c1b6), 60, 0.05, 0.25, 0, 0.02, z0 + 13.9);
            b.Box(paving, 60, 0.04, 2.6, 0, 0.01, z0 + 15.3);
            var shops = new List<(double, double, double, string, string, string)> { (8.5, 5.2, 0x8a5a48, "FARMERS SAVINGS BANK", "#ece7d8", "#2d3b4a"),
                (6.5, 4.2, 0xb9ab8c, "LAUNDRY", "#24405a", "#dfe8ea"), (7.5, 5.6, 0x6f7d78, "HARDWARE & FEED", "#f0e6c8", "#5a2d24"),
                (6, 4.4, 0x9c7a5a, "DINER", "#fff4dc", "#8a2f2a"), (8, 5, 0x7a5f56, "SHOES REPAIRED", "#ece7d8", "#38443a") };
            double x2 = -18.5;
            double fz = z0 + 16.6;
            foreach (var (w, h, brick, name, ink, paper) in shops)
            {
                double c = x2 + w / 2;
                b.Box(Toon(brick), w - 0.1, h, 5, c, h / 2, fz + 2.5);
                b.Box(Toon(0xd8d2c0), w, 0.3, 5.2, c, h, fz + 2.4);
                // The shop window, a door, the sign over them and the windows upstairs.
                b.Box(Toon(0xe4dfd0), w * 0.6 + 0.2, 1.9, 0.1, c - w * 0.12, 1.4, fz - 0.02);
                b.Box(Toon(0x33434c), w * 0.6, 1.7, 0.12, c - w * 0.12, 1.4, fz - 0.03);
                b.Box(Toon(0xf0dca0, new ToonOpts { raw = true }), w * 0.5, 0.5, 0.13, c - w * 0.12, 1.75, fz - 0.03);
                b.Box(Toon(0x4a3a30), 1, 2.1, 0.12, c + w * 0.34, 1.05, fz - 0.03);
                b.Box(Toon(0x8fa4ac), 0.7, 1.1, 0.14, c + w * 0.34, 1.4, fz - 0.03);
                Board(b, name, ink, paper, w * 0.8, 0.55, c, 2.75, fz - 0.06, Math.PI);
                if (h > 4.5)
                {
                    foreach (var s in new List<double> { -1, 0, 1 })
                    {
                        b.Box(Toon(0xe4dfd0), 1.1, 1.2, 0.1, c + s * w * 0.29, 3.95, fz - 0.02);
                        b.Box(Toon(0x33434c), 0.92, 1.02, 0.12, c + s * w * 0.29, 3.95, fz - 0.03);
                    }
                }
                x2 += w;
            }
            // Out front: street lamps, a bench, a bin and somewhere to leave a bike.
            foreach (var s in new List<double> { -1, 1 })
            {
                b.Box(Toon(0x2f3a36), 0.12, 4.2, 0.12, s * 7.5, 2.1, z0 + 5.4);
                b.Box(Toon(0x2f3a36), 0.1, 0.1, 1.2, s * 7.5, 4.2, z0 + 5.9);
                b.Box(Toon(0xf4eccc, new ToonOpts { raw = true }), 0.26, 0.1, 0.5, s * 7.5, 4.12, z0 + 6.3);
            }
            for (var i = 0; i < 3; i++)
                b.Box(Toon(0x8a6238), 1.8, 0.05, 0.13, -4.4, 0.46, z0 + 2.6 + i * 0.16);
            for (var i = 0; i < 2; i++)
                b.Box(Toon(0x8a6238), 1.8, 0.13, 0.05, -4.4, 0.68 + i * 0.18, z0 + 2.48);
            foreach (var s in new List<double> { -1, 1 })
                b.Box(Toon(0x2f3a36), 0.07, 0.86, 0.5, -4.4 + s * 0.8, 0.43, z0 + 2.72);
            b.Add(Toon(0x3d5f50), new CylinderGeometry(0.27, 0.24, 0.85, 12), -2.9, 0.43, z0 + 2.8);
            for (var i = 0; i < 4; i++)
                b.Add(Toon(0x9aa0a4), new TorusGeometry(0.32, 0.03, 6, 14, Math.PI), 4 + i * 0.6, 0.4, z0 + 2.2, new AddOptions { ry = Math.PI / 2 });
            return Done(b, "libraryStreet");
        }
    }

    public sealed class BookcaseOptions
    {
        public bool? side;
        public double? h;
        public double? fat;
    }

}
