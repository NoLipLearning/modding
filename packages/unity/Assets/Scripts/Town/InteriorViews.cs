using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.BuildingDress;
using static PaidLeave.Town.InteriorClutter;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.RoomDress;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WallShape;
using static PaidLeave.Town.WeaponModels;

namespace PaidLeave.Town
{
    using Side = PaidLeave.Three.Side;
    public static partial class InteriorViews
    {
        internal static Vector3 V(double x, double y, double z) => new Vector3(x, y, z);
        /// A canvas texture drawn by `paint` on a size×size canvas, set to repeat.
        internal static CanvasTexture CanvasTex(double size, double maxAniso, Action<Pen> paint)
        {
            var c = new Page();
            c.width = c.height = size;
            paint(c.GetContext());
            var t = new CanvasTexture(c);
            t.wrapS = t.wrapT = Wrap.Repeat;
            t.srgb = true;
            t.anisotropy = maxAniso;
            return t;
        }
        /// Floor boards: 8 planks across, staggered joints, grain noise. One tile covers 1.2 m.
        internal static CanvasTexture Planks(double maxAniso)
        {
            return CanvasTex(256, maxAniso, x =>
                {
                    for (var i = 0; i < 8; i++)
                    {
                        double l = 92 + Js.Random() * 26;
                        x.fillStyle = $"rgb({Js.Str(l)},{Js.Str(l * 0.68)},{Js.Str(l * 0.42)})";
                        x.FillRect(0, i * 32, 256, 32);
                        for (var g = 0; g < 40; g++)
                        {
                            x.fillStyle = $"rgba(30,18,8,{Js.Str(Js.Random() * 0.12)})";
                            x.FillRect(Js.Random() * 256, i * 32 + Js.Random() * 32, 30 + Js.Random() * 60, 1);
                        }
                        x.fillStyle = "rgba(20,12,6,.7)";
                        x.FillRect(0, i * 32, 256, 1.5);
                        x.FillRect(((i * 97) % 200) + 20, i * 32, 1.5, 32);
                    }
            });
        }
        /// Square tiles with grout. One tile covers 0.3 m.
        internal static CanvasTexture Tiles(double maxAniso)
        {
            return CanvasTex(128, maxAniso, x =>
                {
                    x.fillStyle = "#c9c6bf";
                    x.FillRect(0, 0, 128, 128);
                    for (var i = 0; i < 300; i++)
                    {
                        x.fillStyle = $"rgba(0,0,0,{Js.Str(Js.Random() * 0.05)})";
                        x.FillRect(Js.Random() * 128, Js.Random() * 128, 3, 3);
                    }
                    x.fillStyle = "#7b776f";
                    x.FillRect(0, 0, 128, 3);
                    x.FillRect(0, 0, 3, 128);
            });
        }
        internal static CylinderGeometry Cyl(double rt, double rb2, double h, double seg = 8) => new CylinderGeometry(rt, rb2, h, seg);
        /// Each furniture kind is chunky shaped boxes inside its footprint (local space: X across, Z depth,
        /// back at -Z), merged per material into the shared batch: cushions, drawers, handles, legs.
        internal static void Furn(Piece p, Batch batch, bool fuelShop = false)
        {
            var kind = p.furniture;
            var spec = SharedInterior.FURNITURE[kind];
            var f = new BatchFrame { x = p.center.x, y = p.center.y - p.half.y, z = p.center.z, ry = (p.turns ?? 0) * (Math.PI / 2) };
            double col = Js.Paint(p.color)?.GetHex() ?? spec.color;
            double Shade(double k) => new Color(col).MultiplyScalar(k).GetHex();
            var m = Toon(col);
            var dark = Toon(Shade(0.62));
            var light = Toon(new Color(col).Lerp(new Color(0xffffff), 0.22).GetHex());
            var wood = Toon(0x4a3524);
            var steel = Toon(0x9aa0aa);
            var black = Toon(0x15171c);
            var w = spec.w;
            var h = spec.h;
            var d = spec.d;
            // A chunky rounded box centred at (x, y, z).
            void Box(Material mat, double bw, double bh, double bd, double x, double y, double z, double ry = 0)
            {
                if (Js.Min(bw, bh, bd) <= 0.05)
                    batch.Box(mat, bw, bh, bd, x, y, z, f, ry, Js.Max(bw, bh, bd) < TINY);
                else
                    batch.Add(mat, Rb(bw, bh, bd, Js.Min(0.03, bw / 3, bh / 3, bd / 3)), x, y, z, new AddOptions { frame = f, ry = ry });
            }
            void Legs(Material mat, double lw, double lh, double inset)
            {
                foreach (var sx in new List<double> { -1, 1 })
                {
                    foreach (var sz in new List<double> { -1, 1 })
                        batch.Add(mat, Cyl(lw, lw * 0.8, lh, 6), sx * (w / 2 - inset), lh / 2, sz * (d / 2 - inset), new AddOptions { frame = f, small = lh < TINY });
                }
            }
            switch (kind)
            {
                case "sofa":
                case "armchair":
                {
                    double arm = kind == "sofa" ? 0.2 : 0.16;
                    Legs(black, 0.035, 0.1, 0.08);
                    Box(dark, w, 0.2, d, 0, 0.2, 0);
                    double seats = kind == "sofa" ? 2 : 1;
                    double sw = (w - arm * 2) / seats;
                    for (var i = 0; i < seats; i++)
                    {
                        Box(m, sw - 0.02, 0.17, d - 0.3, -(w - arm * 2) / 2 + sw * (i + 0.5), 0.38, 0.12);
                        Box(light, sw - 0.06, 0.4, 0.16, -(w - arm * 2) / 2 + sw * (i + 0.5), 0.6, -d / 2 + 0.3, 0);
                    }
                    Box(dark, w, h - 0.12, 0.2, 0, 0.12 + (h - 0.12) / 2, -d / 2 + 0.1);
                    foreach (var sx in new List<double> { -1, 1 })
                        Box(m, arm, 0.52, d, sx * (w / 2 - arm / 2), 0.38, 0);
                    break;
                }
                case "coffeeTable":
                case "table":
                {
                    if (h < 0.6)
                    {
                        Box(wood, w, 0.05, d, 0, h - 0.025, 0);
                        Box(dark, w - 0.1, 0.03, d - 0.1, 0, 0.16, 0);
                        Legs(dark, 0.035, h - 0.05, 0.06);
                    }
                    else
                    {
                        Box(m, w, 0.06, d, 0, h - 0.03, 0);
                        Box(dark, w - 0.12, 0.08, d - 0.12, 0, h - 0.1, 0);
                        Legs(dark, 0.045, h - 0.06, 0.07);
                    }
                    break;
                }
                case "dresser":
                case "counter":
                case "stove":
                case "sink":
                {
                    MeshToonMaterial top = kind == "counter" ? Toon(0x3b3a38) : kind == "dresser" ? dark : Toon(0xcfd0d4);
                    Box(dark, w - 0.04, 0.09, d - 0.06, 0, 0.045, 0);
                    Box(m, w, h - 0.14, d, 0, 0.09 + (h - 0.14) / 2, 0);
                    Box(top, w + 0.04, 0.05, d + 0.04, 0, h - 0.025, 0);
                    if (kind == "stove")
                    {
                        Box(black, w - 0.12, 0.5, 0.03, 0, 0.45, d / 2 + 0.005);
                        Box(steel, w - 0.2, 0.025, 0.04, 0, 0.74, d / 2 + 0.04);
                        foreach (var sx in new List<double> { -1, -0.33, 0.33, 1 })
                            batch.Add(black, Cyl(0.022, 0.022, 0.03, 6), sx * (w / 2 - 0.12), h - 0.1, d / 2 + 0.02, new AddOptions { frame = f, rx = Math.PI / 2 });
                        foreach (var sx in new List<double> { -1, 1 })
                        {
                            foreach (var sz in new List<double> { -1, 1 })
                                batch.Add(black, Cyl(0.1, 0.1, 0.012, 10), sx * 0.18, h + 0.006, sz * 0.14, new AddOptions { frame = f });
                        }
                    }
                    else if (kind == "sink")
                    {
                        Box(black, w * 0.6, 0.04, d * 0.6, 0, h + 0.0, 0.02);
                        batch.Add(steel, Cyl(0.015, 0.015, 0.2, 6), 0, h + 0.1, -d / 2 + 0.07, new AddOptions { frame = f });
                        batch.Add(steel, Cyl(0.012, 0.012, 0.12, 6), 0, h + 0.2, -d / 2 + 0.12, new AddOptions { frame = f, rx = Math.PI / 2 });
                        foreach (var sx in new List<double> { -1, 1 })
                            Box(light, w / 2 - 0.06, h - 0.22, 0.03, sx * (w / 4), 0.45, d / 2 + 0.01);
                    }
                    else
                    {
                        double n = kind == "dresser" ? 3 : Math.Max(2, Js.Round(w / 0.6));
                        for (var i = 0; i < n; i++)
                        {
                            double x = -w / 2 + (w * (i + 0.5)) / n;
                            Box(light, w / n - 0.05, kind == "dresser" ? 0.22 : h - 0.28, 0.03, x, kind == "dresser" ? 0.18 + (i % 2) * 0.0 : 0.5, d / 2 + 0.01);
                            Box(steel, 0.1, 0.02, 0.025, x, kind == "dresser" ? 0.22 : 0.74, d / 2 + 0.035);
                        }
                        if (kind == "dresser")
                        {
                            for (var r = 0; r < 2; r++)
                            {
                                for (var i = 0; i < 3; i++)
                                    Box(light, w / 3 - 0.06, 0.2, 0.03, -w / 2 + (w * (i + 0.5)) / 3, 0.2 + r * 0.26 + 0.1 * 0, d / 2 + 0.012);
                            }
                        }
                    }
                    break;
                }
                case "washers":
                {
                    // One rounded cabinet with seams between the four; the small parts are plain, there are dozens of machines.
                    double mw = w / 4;
                    void Part(Material mat, double bw, double bh, double bd, double x, double y, double z) => batch.Box(mat, bw, bh, bd, x, y, z, f, 0, true);
                    Box(m, w - 0.02, h - 0.06, d, 0, 0.06 + (h - 0.06) / 2, 0);
                    Box(dark, w - 0.06, 0.06, d - 0.08, 0, 0.03, 0);
                    // control strip across the top of the front
                    batch.Box(Toon(0x2f6f9f), w - 0.06, 0.13, 0.02, 0, h - 0.12, d / 2 + 0.004, f);
                    for (var i = 0; i < 4; i++)
                    {
                        double x = -w / 2 + mw * (i + 0.5);
                        if (i != 0)
                            Part(dark, 0.02, h - 0.08, d + 0.012, x - mw / 2, 0.06 + (h - 0.08) / 2, 0);
                        // a dial and a coin slot
                        Part(steel, 0.07, 0.07, 0.03, x - 0.18, h - 0.12, d / 2 + 0.02);
                        Part(steel, 0.12, 0.08, 0.03, x + 0.16, h - 0.12, d / 2 + 0.015);
                        // round door: steel ring, dark glass
                        void Disc(Material mat, double r, double z) => batch.Add(mat, new CircleGeometry(r, 16), x, 0.46, d / 2 + z, new AddOptions { frame = f });
                        Disc(steel, 0.23, 0.012);
                        Disc(Toon(0x1b2a36), 0.17, 0.02);
                        Part(black, 0.035, 0.1, 0.03, x + 0.2, 0.46, d / 2 + 0.025);
                    }
                    break;
                }
                case "chair":
                {
                    Legs(wood, 0.022, 0.45, 0.04);
                    Box(m, w, 0.05, d, 0, 0.47, 0);
                    Box(m, w - 0.04, 0.05, 0.04, 0, 0.88, -d / 2 + 0.03);
                    foreach (var sx in new List<double> { -1, 0, 1 })
                        Box(m, 0.04, 0.4, 0.03, sx * (w / 2 - 0.05), 0.67, -d / 2 + 0.03);
                    break;
                }
                case "bed":
                {
                    Box(wood, w + 0.04, 0.22, d + 0.04, 0, 0.19, 0);
                    Box(light, w - 0.06, 0.18, d - 0.12, 0, 0.4, 0.04);
                    Box(m, w - 0.02, 0.1, d * 0.62, 0, 0.5, d * 0.17);
                    Box(dark, w - 0.02, 0.05, 0.16, 0, 0.55, -d * 0.14);
                    Box(wood, w + 0.08, 0.95, 0.09, 0, 0.47, -d / 2 - 0.02);
                    foreach (var sx in new List<double> { -1, 1 })
                        Box(wood, 0.1, 0.98, 0.1, sx * (w / 2 + 0.04), 0.49, -d / 2 - 0.02);
                    foreach (var sx in new List<double> { -1, 1 })
                        Box(Toon(0xe8e6e0), w * 0.38, 0.12, 0.4, sx * w * 0.22, 0.58, -d / 2 + 0.3);
                    break;
                }
                case "tv":
                {
                    Box(black, w, h - 0.12, d, 0, 0.12 + (h - 0.12) / 2, 0);
                    Box(black, 0.5, 0.03, d * 3, 0, 0.015, 0);
                    Box(black, 0.08, 0.1, d, 0, 0.07, 0);
                    var screen = ToonUnique(new ToonOpts { color = 0x050608, emissive = 0x2a4a6a, emissiveIntensity = 0.6 });
                    batch.Add(screen, new PlaneGeometry(w - 0.08, h - 0.2), 0, 0.12 + (h - 0.12) / 2, d / 2 + 0.003, new AddOptions { frame = f });
                    break;
                }
                case "shelf":
                {
                    Box(wood, 0.03, h, d, -w / 2 + 0.015, h / 2, 0);
                    Box(wood, 0.03, h, d, w / 2 - 0.015, h / 2, 0);
                    // The island shelves are stocked from both sides.
                    if (!fuelShop) Box(dark, w, h, 0.03, 0, h / 2, -d / 2 + 0.015);
                    for (var k = 0; k < 5; k++)
                        Box(m, w, 0.03, d, 0, QuikFuel.Board(k, h), 0);
                    Box(m, w + 0.04, 0.04, d + 0.04, 0, h - 0.02, 0);
                    break;
                }
                case "fridge":
                {
                    if (fuelShop)
                    {
                        // A dark cabinet recessed into the fridge footprint. Its
                        // stock stands on the bright shelves in InteriorClutter.
                        Box(black, w, h, d - .23, 0, h / 2, -.115);
                        foreach (int side in new[] { -1, 1 })
                            Box(steel, .035, h, .23, side * (w / 2 - .0175), h / 2, d / 2 - .115);
                        Box(black, w - .07, .13, .23, 0, .065, d / 2 - .115);
                        Box(Toon(0x197485), w - .07, .18, .23, 0, h - .09, d / 2 - .115);
                        Box(light, w - .14, .04, .01, 0, h - .09, d / 2 + .005);
                        break;
                    }
                    Box(m, w, h - 0.06, d, 0, 0.03 + (h - 0.06) / 2, 0);
                    Box(dark, w - 0.06, 0.03, 0.02, 0, h * 0.64, d / 2 + 0.005);
                    foreach (var y in new List<double> { h * 0.78, h * 0.5 })
                        Box(steel, 0.035, 0.28, 0.04, w / 2 - 0.1, y, d / 2 + 0.03);
                    Box(black, w - 0.08, 0.06, d - 0.1, 0, 0.03, 0);
                    break;
                }
                case "toilet":
                {
                    Box(light, w * 0.9, 0.26, 0.2, 0, 0.62, -d / 2 + 0.12);
                    batch.Add(light, Cyl(0.17, 0.12, 0.4, 8).Scale(1, 1, 1.35), 0, 0.2, 0.05, new AddOptions { frame = f });
                    batch.Add(m, Cyl(0.19, 0.19, 0.05, 8).Scale(1, 1, 1.3), 0, 0.42, 0.06, new AddOptions { frame = f });
                    Box(steel, 0.05, 0.03, 0.04, 0.12, 0.77, -d / 2 + 0.12);
                    break;
                }
                case "bathtub":
                {
                    Box(m, w, h, d, 0, h / 2, 0);
                    Box(Toon(0x6a7a8a), w - 0.2, 0.06, d - 0.2, 0, h + 0.002, 0);
                    Box(light, w + 0.03, 0.05, d + 0.03, 0, h - 0.02, 0);
                    batch.Add(steel, Cyl(0.018, 0.018, 0.14, 6), -w / 2 + 0.1, h + 0.08, 0, new AddOptions { frame = f });
                    break;
                }
                default:
                    Box(m, w, h, d, 0, h / 2, 0);
                    break;
            }
        }
        /// Builds the interior kit (walls, floors, ceilings, glass, furniture) under `root`.
        /// Wall blocks are the same boxes the sim collides with and shoots against.
        public static InteriorView BuildInterior(Level level, Object3D root, double maxAniso)
        {
            var inside = level.interior;
            if (inside == null)
                return new InteriorView { update = _ =>
                {
                } };
            var tex = new Table<Texture> { ["wood"] = Planks(maxAniso), ["tile"] = Tiles(maxAniso), ["carpet"] = NoiseTex(92, 84, 76, 26, 128, 0, maxAniso),
                ["concrete"] = NoiseTex(120, 120, 116, 22, 256, 6, maxAniso), ["plaster"] = NoiseTex(214, 208, 196, 10, 128, 0, maxAniso) };
            var repeat = new Table<double> { ["wood"] = 1.2, ["tile"] = 0.3, ["carpet"] = 1, ["concrete"] = 3 };
            var geo = SharedInterior.LevelGeometry(level);
            var plaster = ToonUnique(new ToonOpts { map = tex["plaster"], color = 0xd9d2c4, roughness = 0.95 });
            var byColor = new JsMap<string, MeshToonMaterial>();
            var shop = SharedInterior.FuelShop(level);
            var furnishings = new Batch();
            // Walls are merged by colour (a town of walk-in buildings is hundreds of wall blocks), with the
            // plaster texture laid in metres so it repeats the same on a short wall as on a long one.
            var wallBatch = new Batch();
            foreach (var p in geo.pieces)
            {
                if (p.kind == "furniture")
                    Furn(p, Loose.piece?.Invoke(p, root) ?? furnishings, shop?.Contains(p.center.x, p.center.z) == true);
            }
            var blocks = geo.pieces.Filter(p => p.kind != "furniture");
            var shapes = WallShapes(blocks);
            foreach (var (i, p) in blocks.Entries())
            {
                var mat = plaster;
                if (p.color != null)
                {
                    var key = Js.Str(p.color);
                    mat = byColor.Get(key) ?? ToonUnique(new ToonOpts { map = tex["plaster"], color = Js.Paint(p.color), roughness = 0.95 });
                    byColor.Set(key, mat);
                }
                wallBatch.Add(mat, shapes[(int)i], 0, 0, 0);
            }
            var wallGroup = new Group();
            wallBatch.Flush(wallGroup, true, BUILT_UP);
            root.Add(wallGroup);
            // The sun's shadow gives 15 cm of slack and a wall is 12 cm thick, so daylight came through every wall in
            // stripes. For the shadow alone each wall is a hand thicker.
            // (The side facing the sun draws the shadow, so the room's own side always lies behind it.)
            wallGroup.Traverse(o =>
                {
                    if (o is Mesh m)
                        (m.shadowFat, m.name) = (0.08, Hung.Wall);
            });
            var glass = ToonUnique(new ToonOpts { color = 0x0b1420, raw = true, roughness = 0.05, metalness = 0.4, transparent = true, opacity = 0.35, depthWrite = false });
            var panes = geo.glass.Map(g => new BoxGeometry(g.half.x * 2, g.half.y * 2, g.half.z * 2).Translate(g.center.x, g.center.y, g.center.z));
            if (panes.Count != 0)
                MakeMesh(BufferGeometry.Merge(panes), glass, V(0, 0, 0), root, false).name = Hung.Name;
            foreach (var g in panes)
                g.Dispose();
            // Floors merged by kind and colour, textured in world metres; every ceiling is one mesh.
            PlaneGeometry FloorGeo(IAabb a, double y, bool up, double rep)
            {
                var g = new PlaneGeometry(a.maxX - a.minX, a.maxZ - a.minZ);
                g.RotateX(up ? -Math.PI / 2 : Math.PI / 2);
                g.Translate((a.minX + a.maxX) / 2, y, (a.minZ + a.maxZ) / 2);
                var pos = g.attributes["position"];
                var uv = g.attributes["uv"];
                for (var i = 0; i < pos.count; i++)
                    uv.SetXY(i, pos.GetX(i) / rep, -pos.GetZ(i) / rep);
                return g;
            }
            var floorPiles = new JsMap<string, InteriorViewThing>();
            var ceilings = new List<BufferGeometry>();
            var shades = new List<BufferGeometry>();
            foreach (var f in inside.floors)
            {
                var key = $"{f.kind}:{(Js.Str(f.color ?? ""))}";
                var pile = floorPiles.Get(key);
                if (pile == null)
                {
                    pile = new InteriorViewThing { mat = ToonUnique(new ToonOpts { map = tex[f.kind], roughness = f.kind == "tile" ? 0.35 : 0.85,
                        color = Js.Paint(f.color) }), geos = new List<BufferGeometry>() };
                    floorPiles.Set(key, pile);
                }
                pile.geos.Push(FloorGeo(f.area, 0.004, true, repeat[f.kind]));
                if (!inside.ceiling)
                    continue;
                double top = CeilingOver(inside, f.area);
                ceilings.Push(FloorGeo(f.area, top, false, 1));
                var minX = f.area.minX;
                var maxX = f.area.maxX;
                var minZ = f.area.minZ;
                var maxZ = f.area.maxZ;
                var over = new Aabb { minX = minX - 0.3, maxX = maxX + 0.3, minZ = minZ - 0.3, maxZ = maxZ + 0.3 };
                shades.Push(FloorGeo(over, top + 0.25, false, 1));
            }
            foreach (var each_ in floorPiles.Values())
            {
                var mat = each_.mat;
                var geos = each_.geos;
                var floor = MakeMesh(BufferGeometry.Merge(geos), mat, V(0, 0, 0), root, false);
                floor.receiveShadow = true;
                foreach (var g in geos)
                    g.Dispose();
            }
            if (ceilings.Count != 0)
            {
                MakeMesh(BufferGeometry.Merge(ceilings), Std(0xe4e0d8, 0.95), V(0, 0, 0), root, false).name = Hung.Wall;
                // An unseen sheet over the ceiling and the wall tops keeps the sun out: without it daylight fell through
                // every roof, and (level with the ceiling) left a bright strip along the top of the walls.
                var unseen = new MeshBasicMaterial { colorWrite = false, depthWrite = false, side = Side.Double };
                MakeMesh(BufferGeometry.Merge(shades), unseen, V(0, 0, 0), root, true).name = "sun-shade";
                foreach (var g in Js.Cat<BufferGeometry>(ceilings, shades))
                    g.Dispose();
            }
            // What stands in the rooms holds up what stands on it, also what Loose.cs took out to be knocked over.
            var hung = new Hung();
            foreach (var p in geo.pieces)
                if (p.kind == "furniture") hung.Stands(p.center.x, p.center.y, p.center.z, p.half.x, p.half.y, p.half.z);
            furnishings.FlushRoom(root, true, BUILT_UP, hung);
            DressOutside(inside, root);
            DressRooms(level, root, hung);
            return Clutter(level, geo.pieces, root, hung);
        }
    }

    public sealed class InteriorViewThing
    {
        public Material mat;
        public List<BufferGeometry> geos;
    }

}
