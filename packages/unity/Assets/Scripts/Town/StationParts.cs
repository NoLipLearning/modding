using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.StationKit;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.TimeOfDay;

namespace PaidLeave.Town
{
    public static partial class StationParts
    {
        /// The things the police station is full of, each standing at the origin and facing +z.
        public static readonly double OAK = 0x9a683c;
        public static readonly double DARK = 0x5e3b22;
        public static readonly double TEAL = 0x2f7f86;
        public static readonly double GOLD = 0xe8b84a;
        public static readonly double PINK = 0xe05a92;
        public static readonly double STEEL = 0x8b96a2;
        public static readonly double IRON = 0x3a3f4a;
        public static readonly double BLACK = 0x1b1d24;
        public static readonly double BEIGE = 0xd8ceb6;
        public static readonly double WHITE = 0xf2efe6;
        public static readonly double NAVY = 0x27304a;
        // ---- the rooms themselves: paint on every wall, ceiling, carpet -------------------------------------
        internal static Level plan;
        internal static Level Station() => (plan ??= Loose.level("station-lobby"));
        /// The building's walls: the first five are the ones the weather is on.
        public static Interior StationWalls() => Station().interior;
        internal static string RoomAt(double x, double z) => Station().interior.rooms.Find(r => r.areas.Some(a => x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ))?.id;
        /// Bands of paint up a wall: [top, colour], from the floor. The three stripes are from when it rented films.
        internal static readonly List<(double, double)> STORE = new List<(double, double)> { (0.12, 0x3a4252), (0.98, 0x3f8c92), (1.05, 0xf0e6cc), (2.52, 0xe6dcc2),
            (2.62, TEAL), (2.72, PINK), (2.82, GOLD), (3.2, 0xe6dcc2) };
        internal static readonly Table<List<(double, double)>> PAINT = new Table<List<(double, double)>> { ["holding"] = new List<(double, double)> { (0.12, 0x4a5452), (1.3, 0x7f9c8e), (1.36, 0x4a5452), (3.2, 0xc4cfc2) }, ["evidence"] = new List<(double, double)> { (0.12, 0x3c3450), (3.2, 0x7a6a9a) }, ["chief"] = new List<(double, double)> { (0.16, DARK), (1.0, 0x8a5a34), (1.07, DARK), (3.2, 0x5f8a6a) } };
        internal static readonly List<double> CUTS_X = new List<double> { -8, 0, 10, 17, 17.6, 20, 23 };
        internal static readonly List<double> CUTS_Z = new List<double> { 0, 2.9, 3.2, 4.9, 8.5 };
        /// Paints the inside of every wall of the named rooms, with a ceiling of tiles and lamps over them.
        public static void PaintRooms(StationKitStation s, List<string> ids)
        {
            foreach (var p in SharedInterior.LevelGeometry(Station()).pieces)
            {
                if (p.kind == "furniture")
                    continue;
                var alongX = p.half.x > p.half.z;
                var (mid, half) = alongX ? new List<double> { p.center.x, p.half.x } : new List<double> { p.center.z, p.half.z };
                var cuts = Js.Cat<double>(new List<double> { mid - half }, (alongX ? CUTS_X : CUTS_Z).Filter(c => c > mid - half && c < mid + half), new List<double> { mid + half });
                foreach (var side in new List<double> { 1, -1 })
                {
                    double off = side * ((alongX ? p.half.z : p.half.x) + 0.004);
                    for (var i = 0; i + 1 < cuts.Count; i++)
                    {
                        var (a, b) = (cuts[i], cuts[i + 1]);
                        double m = (a + b) / 2;
                        var id = alongX ? RoomAt(m, p.center.z + side * 0.25) : RoomAt(p.center.x + side * 0.25, m);
                        if (!Js.Truthy(id) || !ids.Has(id) || b - a < 0.02)
                            continue;
                        double y0 = p.center.y - p.half.y;
                        double end = Math.Min(3.2, p.center.y + p.half.y);
                        foreach (var (top, hex) in PAINT[id] ?? STORE)
                        {
                            double y1 = Math.Min(end, top);
                            if (y1 - y0 < 0.001)
                                continue;
                            s.Add(hex, new PlaneGeometry(b - a, y1 - y0), alongX ? (m, (y0 + y1) / 2, p.center.z + off) : (p.center.x + off, (y0 + y1) / 2, m),
                                (0, alongX ? (side > 0 ? 0 : Math.PI) : side * H, 0));
                            y0 = y1;
                        }
                    }
                }
            }
            foreach (var r in Station().interior.rooms.Filter(q => ids.Has(q.id)))
            {
                foreach (var a in r.areas)
                {
                    var (w, d) = (a.maxX - a.minX, a.maxZ - a.minZ);
                    var (x, z) = ((a.minX + a.maxX) / 2, (a.minZ + a.maxZ) / 2);
                    s.Add(0xd9d4c6, new PlaneGeometry(w, d), (x, 3.192, z), (H, 0, 0));
                    for (double u = Math.Ceiling(a.minX / 1.2) * 1.2; u < a.maxX; u += 1.2)
                        s.Add(0xa9a598, new PlaneGeometry(0.03, d), (u, 3.188, z), (H, 0, 0));
                    for (double u = Math.Ceiling(a.minZ / 1.2) * 1.2; u < a.maxZ; u += 1.2)
                        s.Add(0xa9a598, new PlaneGeometry(w, 0.03), (x, 3.186, u), (H, 0, 0));
                }
            }
        }
        /// A ceiling lamp set into the tiles; `dead` is one nobody has changed.
        public static void Lamp(StationKitStation s, double x, double z, bool along = true, bool dead = false)
        {
            var (w, d) = along ? new List<double> { 1.2, 0.36 } : new List<double> { 0.36, 1.2 };
            s.Box(0xb9bcc0, (w + 0.08, 0.03, d + 0.08), (x, 3.155, z));
            s.Glow(dead ? 0x6a6a62 : 0xfff3d6, dead ? 0.7 : 1.15, new BoxGeometry(w, 0.02, d), (x, 3.145, z));
        }
        /// The carpet the video shop had: navy, with every shape the nineties owned. One tile is 2.4 m.
        public static Mesh Carpet(List<(double, double, double, double)> areas)
        {
            var c = new Page();
            c.width = c.height = 512;
            var x = c.GetContext();
            Fill(x, 512, 512, 0x2b3354);
            var COLORS = new List<string> { "#3fb0b0", "#d8568e", "#e0b040", "#7a68c0", "#4a5a90" };
            x.lineCap = "round";
            for (var i = 0; i < 64; i++)
            {
                var (u, v) = (Wob(i, 1) * 512, Wob(i, 2) * 512);
                x.strokeStyle = x.fillStyle = COLORS[i % 5];
                // Drawn again over each edge, so the pattern runs on from tile to tile.
                foreach (var du in new List<double> { -512, 0, 512 })
                {
                    foreach (var dv in new List<double> { -512, 0, 512 })
                    {
                        x.Save();
                        x.Translate(u + du, v + dv);
                        x.Rotate(Wob(i, 3) * 6.3);
                        x.lineWidth = 5;
                        x.BeginPath();
                        if (i % 4 == 0)
                        {
                            x.MoveTo(-22, 0);
                            for (var k = 1; k < 6; k++)
                                x.LineTo(-22 + k * 9, k % 2 != 0 ? -9 : 9);
                            x.Stroke();
                        }
                        else if (i % 4 == 1)
                        {
                            x.MoveTo(0, -11);
                            x.LineTo(11, 9);
                            x.LineTo(-11, 9);
                            x.Fill();
                        }
                        else if (i % 4 == 2)
                        {
                            x.Arc(0, 0, 10, 0, 4.4);
                            x.Stroke();
                        }
                        else
                        {
                            x.Arc(0, 0, 4, 0, 6.3);
                            x.Fill();
                        }
                        x.Restore();
                    }
                }
            }
            var map = new CanvasTexture(c);
            map.wrapS = map.wrapT = Wrap.Repeat;
            map.srgb = true;
            map.anisotropy = 4;
            var pos = new List<double>();
            var uv = new List<double>();
            foreach (var (x0, x1, z0, z1) in areas)
            {
                foreach (var (px, pz) in new List<(double, double)> { (x0, z0), (x0, z1), (x1, z1), (x0, z0), (x1, z1), (x1, z0) })
                {
                    pos.Push(px, 0.012, pz);
                    uv.Push(px / 2.4, -pz / 2.4);
                }
            }
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(pos, 3));
            g.SetAttribute("uv", new Float32BufferAttribute(uv, 2));
            g.ComputeVertexNormals();
            var m = new Mesh(g, SelfLit(ToonUnique(new ToonOpts { map = map, color = 0xffffff, raw = true }), LitLevel() >= 1 ? 0.28 : 0.5));
            m.receiveShadow = true;
            return m;
        }
        // ---- signs -------------------------------------------------------------------------------------------
        /// What sort of film stood here: the shop's own boards, never taken down.
        internal static Action<Pen, double, double> GenreArt(string text) => (x, w, h) =>
        {
            Fill(x, w, h, 0x2b2f7a);
            x.fillStyle = Css(PINK);
            x.FillRect(0, h * 0.8, w, h * 0.07);
            x.fillStyle = Css(TEAL);
            x.FillRect(0, h * 0.88, w, h * 0.06);
            x.Save();
            x.Transform(1, 0, -0.16, 1, h * 0.08, 0);
            Words(x, text, (w * 0.07 + h * 0.03, h * 0.13, w * 0.86, h * 0.64), "#0c0e2a");
            Words(x, text, (w * 0.07, h * 0.1, w * 0.86, h * 0.64), "#ffd23a");
            x.Restore();
        };
        /// A shop board on two chains, lettered both sides, with the police's own bit of paper taped to it.
        public static void Genre(StationKitStation s, string text, (double, double, double) at, double ry, string now = null, double w = 1.7, bool both = true)
        {
            s.Put(at, ry, () =>
                {
                    double h = 0.4;
                    s.Box(GOLD, (w + 0.06, h + 0.06, 0.05), (0, -h / 2 - 0.03, 0));
                    foreach (var x in new List<double> { -w * 0.4, w * 0.4 })
                        s.Rod(STEEL, 0.008, (x, h / 2, 0), (x, 3.19 - at.Item2, 0), 4);
                    s.Pic((0, 0, 0.028), (w, h), 0, GenreArt(text), 200);
                    if (both)
                        s.Pic((0, 0, -0.028), (w, h), Math.PI, GenreArt(text), 200);
                    if (!Js.Truthy(now))
                        return;
                    double pw = 0.17 * Math.Max(3, now.Length * 0.75);
                    foreach (var f in both ? new List<double> { 0, Math.PI } : new List<double> { 0 })
                        s.Put((0, 0, 0), f, () =>
                        {
                            s.Box(WHITE, (pw, 0.22, 0.006), (0.1, -h / 2 - 0.16, 0.034), (0, 0, 0.03));
                            s.Pic((0.1, -h / 2 - 0.05, 0.039), (pw * 0.96, 0.2), 0, Paper(now), 260);
                            s.Box(0xd9cf9a, (0.1, 0.05, 0.004), (0.1, -h / 2 + 0.03, 0.04), (0, 0, 0.1));
                    });
            });
        }
        /// A bit of paper stuck to a wall, a little crooked.
        public static void Note(StationKitStation s, (double, double, double) at, (double, double) size, double ry, string text, double ink = 0x22242c,
            bool hand = false, double back = 0xf6f3ea)
        {
            s.Pic(at, size, ry, Paper(text, ink, hand ? HAND : HEAVY, back), 300);
        }
        // ---- furniture and clutter ---------------------------------------------------------------------------
        /// An old monitor on a table top at height `y`: `screen` is what is on it.
        public static void Crt(StationKitStation s, (double, double, double) b_, double ry, Action<Pen, double, double> screen, double size = 1)
        {
            var (x, y, z) = b_;
            s.Put((x, y, z), ry, () =>
                {
                    double k = size;
                    s.Box(BEIGE, (0.3 * k, 0.05 * k, 0.26 * k), (0, 0, -0.04 * k));
                    s.Box(BEIGE, (0.46 * k, 0.4 * k, 0.12 * k), (0, 0.05 * k, 0.1 * k));
                    s.Box(0xc6bca4, (0.38 * k, 0.33 * k, 0.26 * k), (0, 0.07 * k, -0.08 * k));
                    s.Box(BLACK, (0.38 * k, 0.3 * k, 0.012), (0, 0.11 * k, 0.158 * k));
                    s.Pic((0, 0.26 * k, 0.168 * k), (0.35 * k, 0.27 * k), 0, screen, 320);
            });
        }
        public static void Keyboard(StationKitStation s, (double, double, double) b_, double ry)
        {
            var (x, y, z) = b_;
            s.Put((x, y, z), ry, () =>
                {
                    s.Box(0xcfc5ad, (0.44, 0.025, 0.16), (0, 0, 0));
                    for (var r = 0; r < 3; r++)
                        s.Box(WHITE, (0.4, 0.014, 0.034), (0, 0.022, -0.045 + r * 0.045));
            });
        }
        public static void Mug(StationKitStation s, (double, double, double) b_, double hex)
        {
            var (x, y, z) = b_;
            s.Tube(hex, (0.04, 0.036, 0.095), (x, y, z), (0, 0, 0), 10);
            s.Tube(0x3a2214, (0.033, 0.033, 0.004), (x, y + 0.093, z), (0, 0, 0), 10);
            s.Box(hex, (0.03, 0.05, 0.014), (x + 0.05, y + 0.022, z));
        }
        /// A stack of paper and folders, `n` thick, never square.
        public static double Stack(StationKitStation s, (double, double, double) b_, double n, double seed = 0, double lean = 0.02)
        {
            var (x, y, z) = b_;
            double top = y;
            for (var i = 0; i < n; i++)
            {
                double t = 0.018 + 0.03 * Wob(i, seed + 1);
                s.Box(Wob(i, seed + 2) < 0.62 ? 0xf1ebda : new List<double> { 0xe0be6a, 0xc98a5a, 0x8fb0c4 }[i % 3], (0.3, t, 0.22),
                    (x + (Wob(i, seed + 3) - 0.5) * lean * 2, top, z + (Wob(i, seed + 4) - 0.5) * lean * 2), (0, (Wob(i, seed + 5) - 0.5) * 0.35, 0));
                top += t;
            }
            return top;
        }
        /// A row of tapes on a shelf, `len` along x, spines to +z.
        public static void Tapes(StationKitStation s, (double, double, double) b_, double len, double seed = 0, double full = 0.85)
        {
            var (x, y, z) = b_;
            var COLORS = new List<double> { 0x23262e, 0x8e2f2f, 0x2f5f8e, 0xd8b04a, 0x3f7a52, 0xe6e0d0, 0x6a4a8a, 0x23262e };
            double u = -len / 2;
            for (var i = 0; u < len / 2 - 0.06; i++)
            {
                // Several of a kind in one box: it costs a sixth of the shapes.
                double w = 0.06 + 0.16 * Wob(i, seed);
                if (Wob(i, seed + 7) < full)
                    s.Box(COLORS[(int)Math.Floor(Wob(i, seed + 3) * 8)], (Math.Min(w, len / 2 - u) - 0.008, 0.19 + 0.03 * Wob(i, seed + 5), 0.13), (x + u + w / 2, y, z));
                u += w;
            }
        }
        /// An office chair: seat, back, stem and five toes. `coat` hangs over the back.
        public static void Chair(StationKitStation s, (double, double) b_, double ry, double hex = 0x3a4866, double? coat = null)
        {
            var (x, z) = b_;
            s.Put((x, 0, z), ry, () =>
                {
                    for (var i = 0; i < 5; i++)
                        s.Box(BLACK, (0.05, 0.05, 0.27), (Math.Sin(i * 1.257) * 0.13, 0.03, Math.Cos(i * 1.257) * 0.13), (0, i * 1.257, 0));
                    s.Tube(STEEL, (0.03, 0.03, 0.34), (0, 0.07, 0));
                    s.Box(hex, (0.47, 0.09, 0.46), (0, 0.4, 0));
                    s.Box(BLACK, (0.06, 0.3, 0.04), (0, 0.42, -0.24));
                    s.Box(hex, (0.43, 0.46, 0.08), (0, 0.6, -0.24), (-0.08, 0, 0));
                    if (Js.Truthy(coat))
                    {
                        s.Box(coat.Value, (0.5, 0.5, 0.14), (0, 0.56, -0.25), (-0.08, 0, 0));
                        foreach (var e in new List<double> { -1, 1 })
                            s.Tube(coat.Value, (0.06, 0.05, 0.42), (e * 0.28, 0.42, -0.26), (0, 0, e * 0.12), 7);
                    }
            });
        }
        /// A steel desk 1.5 by 0.75; the person sits on the +z side.
        public static void Desk(StationKitStation s)
        {
            s.Box(OAK, (1.5, 0.05, 0.75), (0, 0.72, 0));
            s.Box(0x66727e, (0.44, 0.7, 0.66), (-0.5, 0.02, 0));
            for (var i = 0; i < 3; i++)
            {
                s.Box(0x7d8a96, (0.38, 0.19, 0.015), (-0.5, 0.08 + i * 0.21, 0.335));
                s.Box(BLACK, (0.14, 0.02, 0.02), (-0.5, 0.18 + i * 0.21, 0.345));
            }
            s.Box(0x66727e, (0.05, 0.72, 0.66), (0.7, 0, 0));
            s.Box(0x66727e, (1.1, 0.4, 0.03), (0.1, 0.3, -0.33));
        }
        /// A filing cabinet, `open` how far its second drawer is out.
        public static void Cabinet(StationKitStation s, double x, double z, double hex, double open = 0)
        {
            s.Box(hex, (0.5, 1.28, 0.52), (x, 0, z));
            for (var i = 0; i < 4; i++)
            {
                double @out = i == 2 ? open : 0;
                s.Box(0x9aa6b0, (0.44, 0.27, 0.03 + @out), (x, 0.05 + i * 0.31, z + 0.265 + @out / 2));
                s.Box(BLACK, (0.13, 0.025, 0.02), (x, 0.21 + i * 0.31, z + 0.29 + @out));
                s.Box(WHITE, (0.12, 0.05, 0.01), (x, 0.26 + i * 0.31, z + 0.283 + @out));
                if (@out != 0)
                    Stack(s, (x, 0.98, z + 0.3), 3, x, 0.05);
            }
        }
        /// A flat pink box of donuts, lid up; `left` donuts in it.
        public static void Donuts(StationKitStation s, (double, double, double) at, double ry, double left)
        {
            s.Put(at, ry, () =>
                {
                    s.Box(0xf09ac0, (0.44, 0.07, 0.32), (0, 0, 0));
                    s.Box(WHITE, (0.4, 0.005, 0.28), (0, 0.07, 0));
                    s.Box(0xf09ac0, (0.44, 0.3, 0.015), (0, 0.07, -0.18), (-0.25, 0, 0));
                    for (var i = 0; i < left; i++)
                        Donut(s, (-0.13 + (i % 3) * 0.13, 0.095, i < 3 ? -0.07 : 0.07), new List<double> { 0xe05a92, 0x6a3a20, 0xf0e2c0 }[i % 3]);
            });
        }
        public static void Donut(StationKitStation s, (double, double, double) at, double icing)
        {
            s.Add(0xd09a55, new TorusGeometry(0.038, 0.022, 6, 10), at, (H, 0, 0));
            s.Add(icing, new TorusGeometry(0.038, 0.02, 6, 10), (at.Item1, at.Item2 + 0.008, at.Item3), (H, 0, 0));
        }
        /// The yellow tent with a number that stands by a thing that matters.
        public static void Marker(StationKitStation s, (double, double, double) b_, double n, double ry = 0)
        {
            var (x, y, z) = b_;
            s.Put((x, y, z), ry, () =>
                {
                    s.Box(0xf2c21a, (0.11, 0.13, 0.008), (0, 0, 0.025), (-0.35, 0, 0));
                    s.Box(0xf2c21a, (0.11, 0.13, 0.008), (0, 0, -0.025), (0.35, 0, 0));
                    s.Pic((0, 0.068, 0.032), (0.1, 0.11), 0, (c, w, h) =>
                        {
                            Fill(c, w, h, 0xf2c21a);
                            Words(c, Js.Str(n), (0, 0, w, h), "#15161a");
                        }, 400, -0.35);
            });
        }
        /// Paper balls on the floor round somewhere.
        public static void Balls(StationKitStation s, double x, double z, double n, double r, double seed = 0)
        {
            for (var i = 0; i < n; i++)
            {
                double a = i * 2.4 + seed;
                double d = r * Math.Sqrt(Wob(i, seed + 1));
                s.Add(WHITE, new IcosahedronGeometry(0.045, 0), (x + Math.Cos(a) * d, 0.05, z + Math.Sin(a) * d), (a, i, 0));
            }
        }
        public static void Plant(StationKitStation s, (double, double, double) b_, bool alive, double seed = 0)
        {
            var (x, y, z) = b_;
            s.Tube(0xb8653a, (0.13, 0.095, 0.2), (x, y, z), (0, 0, 0), 12);
            for (var i = 0; i < 9; i++)
            {
                double a = i * 2.4 + seed;
                double len = 0.34 + 0.2 * Wob(i, seed);
                var leaf = new OctahedronGeometry(0.5).Scale(0.14, len, 0.03).Translate(0, len / 2, 0);
                s.Add(alive ? (i % 2 != 0 ? 0x3f9a4a : 0x2f7a3a) : 0x8a7440, leaf, (x, y + 0.18, z), (alive ? 0.35 + 0.4 * Wob(i, 3) : 1.5 + 0.35 * Wob(i, 3), a, 0));
            }
        }
        /// A green terminal with lines of something on it.
        public static Action<Pen, double, double> Terminal(string head, double rows = 6) => (x, w, h) =>
        {
            Fill(x, w, h, 0x0c2a1e);
            Words(x, head, (w * 0.05, h * 0.06, w * 0.9, h * 0.24), "#7dffb0", PLAIN);
            x.fillStyle = "#3fbf7a";
            for (var i = 0; i < rows; i++)
                x.FillRect(w * 0.08, h * (0.38 + i * 0.09), w * (0.3 + 0.5 * Wob(i, 9)), h * 0.035);
        };
    }
}
