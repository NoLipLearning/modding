using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.Materials;
using Regex = System.Text.RegularExpressions.Regex;
using RegexOptions = System.Text.RegularExpressions.RegexOptions;

namespace PaidLeave.Town
{
    public sealed class InteriorView
    {
        public Action<double> update;
    }

    public static partial class InteriorClutter
    {
        /// A can or a mug, without the bottom it stands on: there are some 1,500 in town.
        internal static CylinderGeometry Can(double r, double h)
        {
            var g = new CylinderGeometry(r, r, h, 8);
            g.SetIndex(new List<int>(g.index.array).Sub(0, -8 * 3));
            return g;
        }
        /// Small lived-in clutter on and around the furniture (cushions, mugs, books, frames, shoes, a TV
        /// glow). Purely visual and merged by map tile (`Batch`), so it adds a handful of draw calls.
        public static InteriorView Clutter(Level level, List<Piece> pieces, Object3D root, Hung hung)
        {
            var batch = new Batch();
            var into = batch;
            var cache = new JsMap<string, MeshToonMaterial>();
            MeshToonMaterial M(double c, double r = 0.8)
            {
                var k = $"{Js.Str(c)}:{Js.Str(r)}";
                var v = cache.Get(k);
                if (v == null)
                    cache.Set(k, (v = Std(c, r)));
                return v;
            }
            void Put(Material mat, BufferGeometry geo, BatchFrame f, double x, double y, double z, double ry = 0, double rz = 0) => into.Add(mat, geo, x, y, z,
                new AddOptions { ry = ry, rz = rz, frame = f, small = Tiny(geo) });
            void Box(Material m, BatchFrame f, double w, double h, double d, double x, double y, double z, double ry = 0, double rz = 0) => Put(m, new BoxGeometry(w, h, d), f, x, y, z, ry, rz);
            void Cyl(Material m, BatchFrame f, double r, double h, double x, double y, double z) => Put(m, Can(r, h), f, x, y, z);
            T Pick<T>(List<T> a, double n) => a[(int)(Math.Floor(n * a.Count) % a.Count)];
            double Hs(double x, double z, double k = 0)
            {
                double v = V8.Sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453;
                return v - Math.Floor(v);
            }
            var tvGlow = new MeshBasicMaterial { map = ((Func<CanvasTexture>)(() =>
                {
                    var c = new Page();
                    c.width = c.height = 64;
                    var x = c.GetContext();
                    var g = x.CreateRadialGradient(32, 32, 1, 32, 32, 31);
                    g.AddColorStop(0, "rgba(120,170,255,1)");
                    g.AddColorStop(1, "rgba(120,170,255,0)");
                    x.fillStyle = g;
                    x.FillRect(0, 0, 64, 64);
                    return new CanvasTexture(c);
            }))(), transparent = true, opacity = 0.35, blending = Blending.Additive, depthWrite = false };
            var cushions = new List<double> { 0x8a3a30, 0x2f4f6a, 0xb08a3a, 0x4a6a4a };
            var mugs = new List<double> { 0xd8d2c4, 0x2f5f8a, 0xa8382a };
            var bookCols = new List<double> { 0x7a2a2a, 0x2a4a6a, 0x3a5a3a, 0xb0a070, 0x4a3a5a, 0x222222 };
            var paper = M(0xd9d4c4, 0.9);
            var steel = M(0x8a8f96, 0.35);
            var dark = M(0x141416, 0.6);
            // Which kind of place a piece stands in. The sim's level keeps only the rooms of the current site,
            // so read it off the call sites instead: scene points of a bar or store site mark its floor.
            bool Near(string kind, double x, double z) => (level.sites ?? new List<Site>()).Some(st => st.kinds.Has(kind) && Js.Entries(st.points ?? new Table<Vec3>()).Some(a_ =>
                {
                    var (name, q) = a_;
                    return !Js.Rx(@"^(playerStart|storeExit|backYard|patrolCar|callerExit|parkExit)$").Test(name) && Js.Hypot(q.x - x, q.z - z) < 5.5;
            }));
            var bottleCols = new List<double> { 0xb4620e, 0x2f7a3a, 0xcfe0e0, 0x7a2a1a, 0x2a5a8a };
            var goodsCols = new List<double> { 0xd23a2a, 0xe8b020, 0x2a7ac8, 0x3a9a4a, 0xe86a20, 0xd8d4c4, 0x8a3a9a };
            // A bottle standing at (x, y, z): body, shoulder, neck and cap, every one a chunky 8-sided piece.
            void Bottle(BatchFrame f, double x, double y, double z, double hex, double big = 1)
            {
                Put(M(hex, 0.3), new CylinderGeometry(0.032 * big, 0.034 * big, 0.15 * big, 8), f, x, y + 0.075 * big, z);
                Put(M(hex, 0.3), new CylinderGeometry(0.014 * big, 0.032 * big, 0.05 * big, 8), f, x, y + 0.175 * big, z);
                Put(M(hex, 0.3), new CylinderGeometry(0.014 * big, 0.014 * big, 0.07 * big, 8), f, x, y + 0.235 * big, z);
                Put(M(0xc9a24a, 0.4), new CylinderGeometry(0.016 * big, 0.016 * big, 0.012, 8), f, x, y + 0.275 * big, z);
            }
            var fuel = SharedInterior.FuelShop(level);
            var trades = SharedLevel.EveryRoom(level).Filter(r => Js.Rx(@" shop$", RegexOptions.IgnoreCase).Test(r.name) && !Js.Rx(@"library", RegexOptions.IgnoreCase).Test(r.name));
            bool ShopAt(double x, double z) => trades.Some(r => r.areas.Some(a => x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ));
            foreach (var p in pieces)
            {
                if (p.kind != "furniture")
                    continue;
                var kind = p.furniture;
                into = Loose.onTop?.Invoke(p, root) ?? batch;
                var isBar = Near("bar", p.center.x, p.center.z);
                var isShop = !isBar && Near("store", p.center.x, p.center.z);
                // A shop on Main Street that nobody calls from has its goods out too; only the library keeps books.
                bool atFuelShop = fuel?.Contains(p.center.x, p.center.z) == true;
                var trade = ShopAt(p.center.x, p.center.z);
                var it_1 = SharedInterior.FURNITURE[kind];
                var w = it_1.w;
                var h = it_1.h;
                var d = it_1.d;
                var f = new BatchFrame { x = p.center.x, y = p.center.y - p.half.y, z = p.center.z, ry = (p.turns ?? 0) * (Math.PI / 2) };
                double k = Hs(p.center.x, p.center.z);
                switch (kind)
                {
                    case "sofa":
                    foreach (var sx in new List<double> { -1, 1 })
                        Box(M(Pick(cushions, Hs(sx, p.center.x))), f, 0.38, 0.34, 0.12, sx * (w / 2 - 0.5), 0.6, -d / 2 + 0.3, sx * 0.2, sx * 0.12);
                    Box(M(0x59606a, 0.95), f, 0.6, 0.06, 0.4, 0.2, 0.45, 0.05, 0.3);
                    break;
                    case "armchair":
                    Box(M(Pick(cushions, k)), f, 0.34, 0.3, 0.12, 0.1, 0.58, -d / 2 + 0.3, 0.2, 0.1);
                    break;
                    case "washers":
                    {
                        // Detergent somebody left, and a folded pile somebody else is coming back for.
                        double side = Hs(p.center.x, p.center.z) > 0.5 ? 1 : -1;
                        Box(M(Pick(goodsCols, k), 0.5), f, 0.13, 0.22, 0.09, side * 0.9, h + 0.11, -0.1, 0.2);
                        Cyl(M(0xf0ece2, 0.5), f, 0.03, 0.04, side * 0.9, h + 0.24, -0.1);
                        for (var i = 0; i < 4; i++)
                            Box(M(goodsCols[(i * 2 + (side > 0 ? 1 : 0)) % goodsCols.Count], 1), f, 0.34 - i * 0.015, 0.045, 0.26, -side * 0.5, h + 0.025 + i * 0.045, 0, i * 0.06);
                        break;
                    }
                    case "coffeeTable":
                    case "table":
                    if (h < 0.6)
                    {
                        // Coffee table: mug, remote, a magazine.
                        Cyl(M(Pick(mugs, k)), f, 0.04, 0.09, 0.15, h + 0.045, 0.05);
                        Box(paper, f, 0.28, 0.012, 0.2, -0.2, h + 0.006, -0.05, 0.4);
                        Box(dark, f, 0.05, 0.015, 0.16, 0.0, h + 0.008, 0.12, 0.2);
                    }
                    else
                    {
                        Cyl(M(0xdedad0, 0.4), f, 0.11, 0.015, -0.1, h + 0.008, 0.0);
                        Cyl(M(Pick(mugs, k)), f, 0.04, 0.09, 0.2, h + 0.045, -0.1);
                        Box(dark, f, 0.3, 0.02, 0.22, -0.3, h + 0.01, 0.2, 0.2);
                    }
                    break;
                    case "counter":
                    if (atFuelShop)
                    {
                        // The clerk stands on the +Z side. Keep the middle clear
                        // and turn the little card display toward the customer.
                        Box(dark, f, .42, .09, .32, .68, h + .045, 0);
                        Box(steel, f, .07, .1, .06, .68, h + .14, 0);
                        Box(dark, f, .36, .22, .05, .68, h + .30, 0);
                        Box(M(0x82c6bf), f, .31, .17, .008, .68, h + .30, .029);
                        Box(dark, f, .14, .06, .18, .32, h + .03, -.16);
                        Box(M(0x82c6bf), f, .10, .006, .07, .32, h + .063, -.13);
                        Box(M(0x8e3027), f, .58, .055, .30, -.78, h + .0275, -.05);
                        for (int bar = 0; bar < 6; bar++)
                            Box(M(goodsCols[bar]), f, .078, .05, .24, -1.01 + bar * .092, h + .08, -.05);
                        break;
                    }
                    if (isBar)
                    {
                        // Behind the bar: a row of bottles, a beer tap with its handles, glasses, a till.
                        for (var i = 0; i < 6; i++)
                            Bottle(f, -w * 0.42 + i * 0.17, h, -d * 0.28, bottleCols[(int)Math.Floor(Hs(i, k) * bottleCols.Count)]);
                        Box(steel, f, 0.05, 0.28, 0.05, w * 0.1, h + 0.14, 0.05);
                        Box(steel, f, 0.2, 0.04, 0.05, w * 0.1, h + 0.28, 0.05);
                        foreach (var sx in new List<double> { -1, 0, 1 })
                            Box(M(0x2a2a2e, 0.5), f, 0.04, 0.12, 0.04, w * 0.1 + sx * 0.07, h + 0.34, 0.05);
                        foreach (var sx in new List<double> { 0.3, 0.42 })
                            Cyl(M(0xd8e4e8, 0.2), f, 0.032, 0.11, w * 0.1 + sx, h + 0.055, 0.1);
                        Box(M(0x2a2a2e, 0.5), f, 0.3, 0.2, 0.26, w * 0.38, h + 0.1, -0.05);
                        Box(M(0xa83020, 0.5), f, 0.34, 0.02, 0.3, w * 0.38, h + 0.21, -0.05);
                        break;
                    }
                    if (trade)
                    {
                        // A till with its screen up, a card reader and a tray of small things by it.
                        Box(dark, f, 0.38, 0.1, 0.36, w * 0.22, h + 0.05, -0.04);
                        Box(steel, f, 0.34, 0.24, 0.05, w * 0.22, h + 0.24, -0.1);
                        Box(M(0x5ec8d8, 0.4), f, 0.28, 0.17, 0.012, w * 0.22, h + 0.25, -0.13);
                        Box(M(0x2a2a2e, 0.5), f, 0.09, 0.05, 0.15, w * 0.02, h + 0.025, 0.1, 0.3);
                        Box(M(0x6a4a2a), f, 0.44, 0.07, 0.28, -w * 0.28, h + 0.035, 0);
                        for (var i = 0; i < 4; i++)
                            Box(M(goodsCols[i], 0.7), f, 0.08, 0.1, 0.2, -w * 0.28 - 0.15 + i * 0.1, h + 0.09, 0);
                        break;
                    }
                    Box(M(0x6a4a2a), f, 0.35, 0.025, 0.25, -w * 0.25, h + 0.012, 0, 0.1);
                    Box(steel, f, 0.28, 0.2, 0.18, w * 0.2, h + 0.1, -0.05);
                    Cyl(M(Pick(mugs, k)), f, 0.04, 0.09, 0, h + 0.045, 0.15);
                    Cyl(M(0x2a2a2e, 0.4), f, 0.09, 0.16, -w * 0.38, h + 0.08, -0.15);
                    Box(M(0xd0cfc8), f, 0.3, 0.012, 0.22, w * 0.05, h + 0.006, 0.12, 0.3);
                    break;
                    case "stove":
                    Cyl(M(0x2a2a2e, 0.4), f, 0.11, 0.1, -0.18, h + 0.05, 0.15);
                    break;
                    case "dresser":
                    for (var i = 0; i < 3; i++)
                    {
                        double fx = -w * 0.3 + i * 0.28;
                        Box(M(0x3a2a1c), f, 0.2, 0.26, 0.025, fx, h + 0.14, -d / 2 + 0.06, 0, 0.0);
                        Box(M(Pick(new List<double> { 0x8a9aa8, 0xb8a888, 0x6a8a6a }, Hs(i, k))), f, 0.15, 0.2, 0.01, fx, h + 0.14, -d / 2 + 0.075);
                    }
                    break;
                    case "shelf":
                    if (atFuelShop)
                    {
                        // Group facings by flavour. The price strip sits on the
                        // front edge of the board, not on the cartons.
                        for (int row = 0; row < 4; row++)
                        {
                            double shelfY = QuikFuel.StockBase(row, h);
                            Box(paper, f, w - .07, .024, .006, 0, shelfY - .015, d / 2 + .003);
                            for (int slot = 0; slot < 7; slot++)
                            {
                                double at = (slot - 3) * .13;
                                var pack = M(goodsCols[(row + slot / 3 + (int)(k * 6)) % goodsCols.Count]);
                                if (row == 1)
                                {
                                    Cyl(pack, f, .052, .18, at, shelfY + .09, 0);
                                    Cyl(steel, f, .052, .008, at, shelfY + .184, 0);
                                }
                                else
                                {
                                    double height = row == 0 ? .30 : row == 2 ? .25 : .21;
                                    Box(pack, f, .119, height, .21, at, shelfY + height / 2, 0);
                                    Box(paper, f, .082, .043, .004, at, shelfY + height * .65, .107);
                                    Box(paper, f, .082, .043, .004, at, shelfY + height * .65, -.107);
                                }
                            }
                        }
                        break;
                    }
                    if (isBar || isShop || trade)
                    {
                        // Bottles behind the bar, boxes and cans of stock in the shop.
                        for (var r = 0; r < 4; r++)
                        {
                            for (var b = 0; b < 6; b++)
                            {
                                double x = -w / 2 + 0.1 + b * ((w - 0.2) / 5);
                                double y = 0.065 + (r * (h - 0.1)) / 4;
                                double c = (isBar ? bottleCols : goodsCols)[(int)Math.Floor(Hs(r, b, k) * (isBar ? bottleCols : goodsCols).Count)];
                                if (isBar)
                                    Bottle(f, x, y, 0, c);
                                else if (Hs(b, r, 5) < 0.5)
                                    Cyl(M(c, 0.4), f, 0.04, 0.14, x, y + 0.07, 0);
                                else
                                    Box(M(c, 0.7), f, 0.12, 0.17, d * 0.6, x, y + 0.085, 0);
                            }
                        }
                        break;
                    }
                    for (var r = 0; r < 4; r++)
                    {
                        double x = -w / 2 + 0.06;
                        for (var b = 0; b < 9 && x < w / 2 - 0.1; b++)
                        {
                            double bw = 0.025 + Hs(r, b, k) * 0.03;
                            double bh = 0.16 + Hs(b, r, k) * 0.1;
                            Box(M(Pick(bookCols, Hs(b, r))), f, bw, bh, d * 0.7, x + bw / 2, 0.05 + (r * (h - 0.1)) / 4 + 0.0125 + bh / 2, 0);
                            x += bw + 0.005;
                            if (Hs(r, b, 3) < 0.12)
                                x += 0.12;
                        }
                    }
                    break;
                    case "fridge":
                    if (atFuelShop)
                    {
                        // These rows fit inside the 23 cm recess of the drinks case.
                        for (int row = 0; row < 4; row++)
                        {
                            double shelfY = QuikFuel.DrinkBase(row);
                            Box(steel, f, w - .07, .02, .23, 0, shelfY - .01, d / 2 - .115);
                            for (int slot = 0; slot < 6; slot++)
                            {
                                double at = (slot - 2.5) * .105;
                                double drink = goodsCols[(slot / 3 + row + (int)(k * 6)) % goodsCols.Count];
                                Bottle(f, at, shelfY, d / 2 - .1, drink);
                                Cyl(paper, f, .035, .065, at, shelfY + .09, d / 2 - .1);
                            }
                        }
                        break;
                    }
                    for (var i = 0; i < 4; i++)
                        Box(M(Pick(cushions, Hs(i, k))), f, 0.06, 0.06, 0.006, -0.18 + i * 0.1, 1.3 + Hs(i, 4) * 0.2, d / 2 + 0.004);
                    break;
                    case "sink":
                    Cyl(M(0xd8d8d4, 0.4), f, 0.035, 0.1, w * 0.25, h + 0.05, -0.1);
                    break;
                    case "chair":
                    // (A chair that can fly leaves it behind in the air.)
                    if (k < 0.6 && !Mayhem.On)
                        Box(M(0x3a4a3a, 0.95), f, 0.4, 0.08, 0.1, 0, 0.62, -d / 2 + 0.1);
                    break;
                    case "tv":
                    {
                        // Light spilling from the screen onto the floor in front.
                        Put(tvGlow, new PlaneGeometry(2.4, 1.8).RotateX(-Math.PI / 2), f, 0, 0.02 - f.y, d / 2 + 0.9);
                        break;
                    }
                }
            }
            into = batch;
            // Entry: shoes and a mat in the hall, picture frames on bare walls.
            // Every room, so the pictures on a shop's walls are there on patrol as on a call in it (and the
            // town need not be built again for the call).
            var rooms = SharedLevel.EveryRoom(level).Filter(r => r.own != true);
            bool InRoom(double x, double z) => rooms.Some(r => r.areas.Some(a => x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ));
            var world = new BatchFrame { x = 0, y = 0, z = 0, ry = 0 };
            foreach (var r in rooms)
            {
                if (!Js.Rx(@"hall", RegexOptions.IgnoreCase).Test(r.id))
                    continue;
                foreach (var a in r.areas)
                {
                    if (a.maxX - a.minX < 3)
                        continue;
                    double cx = a.minX + 0.9;
                    double cz = a.maxZ - 0.25;
                    Box(M(0x4a3a2a, 1), world, 0.9, 0.015, 0.55, cx, 0.012, cz - 0.1);
                    foreach (var (i, dx) in new List<double> { -0.15, 0.1 }.Entries())
                    {
                        Box(M(i != 0 ? 0x1a1a1c : 0x5a4030, 0.7), world, 0.1, 0.07, 0.26, cx + dx, 0.05, cz - 0.1, 0.2 * (i != 0 ? -1 : 1));
                        Box(M(0x1a1a1c, 0.7), world, 0.1, 0.07, 0.26, cx + dx + 0.14, 0.05, cz - 0.1, 0.1);
                    }
                }
            }
            var frameMat = M(0x2a1f16, 0.7);
            var arts = new List<double> { 0x4a6a8a, 0x8a6a4a, 0x6a8a6a, 0x9a8a5a };
            double n2 = 0;
            foreach (var w in level.interior?.walls ?? new List<Sim.Wall>())
            {
                if (Js.Truthy(w.openings?.Count))
                    continue;
                double dx = w.to.x - w.from.x;
                double dz = w.to.z - w.from.z;
                double len = Js.Hypot(dx, dz);
                if (len < 2.4)
                    continue;
                double mx = (w.from.x + w.to.x) / 2;
                double mz = (w.from.z + w.to.z) / 2;
                // Hang on the side that faces a room.
                double nx = -dz / len;
                double nz = dx / len;
                double side = InRoom(mx + nx * 0.4, mz + nz * 0.4) ? 1 : InRoom(mx - nx * 0.4, mz - nz * 0.4) ? -1 : 0;
                if (side == 0)
                    continue;
                var f = new BatchFrame { x = mx + nx * side * 0.1, y = 0, z = mz + nz * side * 0.1, ry = Math.Atan2(nx * side, nz * side) };
                Box(frameMat, f, 0.6, 0.45, 0.03, 0, 1.55, 0);
                Box(M(Pick(arts, Hs(mx, mz)), 0.9), f, 0.5, 0.35, 0.012, 0, 1.55, 0.012);
                if (len > 4)
                {
                    Box(frameMat, f, 0.3, 0.4, 0.03, 0.9, 1.5, 0);
                    Box(paper, f, 0.22, 0.32, 0.012, 0.9, 1.5, 0.012);
                }
                n2++;
            }
            // By map tile, or a book in every house in town is drawn whichever way you look.
            batch.FlushRoom(root, true, BUILT_UP, hung);
            return new InteriorView { update = t =>
                {
                    tvGlow.opacity = 0.3 + Math.Sin(t * 6) * 0.06 + Math.Sin(t * 17.3) * 0.05;
                } };
        }
    }

}
