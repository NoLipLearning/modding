using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.CivicKit;
using static PaidLeave.Town.PumpKit;
using static PaidLeave.Town.ShopDress;
using static PaidLeave.Town.SignKit;
using static PaidLeave.Town.StillCars;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.TimeOfDay;
using static PaidLeave.Town.TrailerKit;
using static PaidLeave.Town.WorldTex;
using Regex = System.Text.RegularExpressions.Regex;
using RegexOptions = System.Text.RegularExpressions.RegexOptions;

namespace PaidLeave.Town
{
    using Side = PaidLeave.Three.Side;
    public sealed class ShopView
    {
        /// Blinks the mast light and flickers neon that is meant to flicker. `t` is seconds.
        public Action<double> update;
    }

    public static partial class ShopKit
    {
        /// Turn for a frame whose local +x points out of the `facing` side.
        internal static readonly Table<double> OUT = new Table<double> { ["e"] = 0, ["n"] = -Math.PI / 2, ["w"] = Math.PI, ["s"] = Math.PI / 2 };
        /// Shopfront buildings (the `buildings` list: a dressed box with a lit sign) and one-off set pieces
        /// (`landmarks`). Drawn only; a building's collision comes from the level when it is decorated.
        public static ShopView BuildShops(Level level, Object3D root, Batch into = null)
        {
            // Drawn into the caller's batch when given (it flushes), else into our own.
            var b = into ?? new Batch();
            var rand = SharedDecor.SeededRng($"{level.id}:shops");
            var extra = new List<Object3D>();
            var flickers = new List<MeshBasicMaterial>();
            var blinks = new List<MeshToonMaterial>();
            var ticks = new List<Action<double, double>>();
            var extras = new Extras { add = o =>
                {
                    extra.Push(o);
                }, tick = fn =>
                {
                    ticks.Push(fn);
                } };
            var dark = Toon(0x1a1b22);
            var footing = Toon(0x3a3634);
            var roofTop = Toon(0x4a4846);
            var steel = Toon(0x8f949c);
            var glassDark = ToonUnique(new ToonOpts { color = 0x1c2630, raw = true });
            var glassLit = ToonUnique(new ToonOpts { color = 0x2a2418, emissive = 0xffd49a, emissiveIntensity = 1.3, raw = true });
            var blinds = ToonUnique(new ToonOpts { map = StripeTexture(0xd8d4c8, 0xb8b4a8, 16), color = 0xffffff, emissive = 0xffe2b0, emissiveIntensity = 0.35 });
            var boards = Toon(0x8a6c4a);
            var bulb = ToonUnique(new ToonOpts { color = 0xffe0a0, emissive = 0xffc870, emissiveIntensity = 2.4, raw = true });
            var flagGeo = new BufferGeometry().SetFromPoints(new List<Vector3> { new Vector3(0, 0.18, -0.2), new Vector3(0, 0.18, 0.2), new Vector3(0, -0.22, 0) });
            flagGeo.ComputeVertexNormals();
            var tyreGeo = new TorusGeometry(0.34, 0.13, 6, 14);
            var wavers = new List<Object3D>();
            var rollup = ToonUnique(new ToonOpts { map = StripeTexture(0xd8742a, 0xb85a1e, 10), color = 0xffffff, raw = true });
            var tvGlass = ToonUnique(new ToonOpts { color = 0x101a30, emissive = 0x6a9aff, emissiveIntensity = 1.4, raw = true });
            var tape = Toon(0xf2d020);
            // A lit board (letters on dark), thin along local x, facing out of the frame.
            void Board(string text, double glow, double w, double h, BatchFrame f, double x, double y, double z, bool flicker = false)
            {
                // The board itself merges with everything else; only the lettered face is its own mesh.
                b.Box(dark, 0.14, h, w, x, y, z, f);
                var face = new MeshBasicMaterial { map = SignTexture(text, glow, w / h), fog = true };
                if (flicker)
                    flickers.Push(face);
                var m = new Mesh(new PlaneGeometry(w, h), face);
                double c = Math.Cos(f.ry);
                double s = Math.Sin(f.ry);
                double fx = x + 0.075;
                m.position.Set(f.x + fx * c + z * s, f.y + y, f.z - fx * s + z * c);
                m.rotation.y = f.ry + Math.PI / 2;
                extra.Push(m);
            }
            // Letters painted on a wall or a window: a see-through plane just off the wall, lit like paint.
            void Paint(string text, double color, double w, double h, BatchFrame f, double y, double z)
            {
                var mat = new MeshLambertMaterial { map = PaintTexture(text, color, w / h), transparent = true, depthWrite = false };
                var m = new Mesh(new PlaneGeometry(w, h), mat);
                double c = Math.Cos(f.ry);
                double s = Math.Sin(f.ry);
                double x = 0.11;
                m.position.Set(f.x + x * c + z * s, f.y + y, f.z - x * s + z * c);
                m.rotation.y = f.ry + Math.PI / 2;
                extra.Push(m);
            }
            // Local z on a wall's frame for a world position `p` along that wall (x for n/s walls, z for e/w).
            double Along(BatchFrame f, double p, bool onX) => onX ? Math.Sin(f.ry) * (p - f.x) : Math.Cos(f.ry) * (p - f.z);
            foreach (var bd in level.buildings ?? new List<Building>())
                Building(bd);
            foreach (var lm in level.landmarks ?? new List<LevelLandmarks>())
                Landmark(lm);
            void Building(Building bd)
            {
                var a = bd.area;
                var f0 = bd.facing;
                var alongX = f0 == "n" || f0 == "s";
                double W = alongX ? a.maxX - a.minX : a.maxZ - a.minZ;
                double D = alongX ? a.maxZ - a.minZ : a.maxX - a.minX;
                double cx = (a.minX + a.maxX) / 2;
                double cz = (a.minZ + a.maxZ) / 2;
                var front = new Table<XZ> { ["n"] = new XZ { x = cx, z = a.maxZ }, ["s"] = new XZ { x = cx, z = a.minZ }, ["e"] = new XZ { x = a.maxX, z = cz },
                    ["w"] = new XZ { x = a.minX, z = cz } }[f0];
                var f = new BatchFrame { x = front.x, y = 0, z = front.z, ry = OUT[f0] };
                double h = bd.h;
                var wall = Toon(bd.wall);
                var trim = Toon(bd.trim ?? 0x3a2e2a);
                // Body, footing, a band under the roofline, and the parapet. A hollow shop's body is its
                // interior's walls (painted the same colour), so it has no solid block and no painted door.
                // A motel row with open rooms is built in runs of closed rooms, so the open ones are empty.
                if (bd.hollow != true)
                {
                    foreach (var part in SharedDecor.SolidParts(bd))
                    {
                        double lo = Along(f, alongX ? part.minX : part.minZ, alongX);
                        double hi = Along(f, alongX ? part.maxX : part.maxZ, alongX);
                        double pw = Math.Abs(hi - lo);
                        double pz = (lo + hi) / 2;
                        b.Mbox(wall, D, h, pw, -D / 2, h / 2, pz, f);
                        b.Box(footing, D + 0.08, 0.45, pw + 0.08, -D / 2, 0.22, pz, f);
                    }
                }
                // Never lower than the ceiling inside (3.2 m), or a low building's rooms get a red one under their own.
                double slab = bd.shell == true ? Math.Max(0.1, Math.Min(0.3, h - 3.21)) : 0.3;
                b.Box(trim, D + 0.16, slab, W + 0.16, -D / 2, h - slab / 2, 0, f);
                var par = bd.parapet ?? "flat";
                double ph = 0.8;
                b.Box(trim, 0.22, ph, W + 0.16, 0.0, h + ph / 2, 0, f);
                b.Box(trim, 0.22, ph, W + 0.16, -D, h + ph / 2, 0, f);
                foreach (var z in new List<double> { -W / 2, W / 2 })
                    b.Box(trim, D, ph, 0.22, -D / 2, h + ph / 2, z, f);
                if (par == "stepped")
                    b.Box(trim, 0.24, 1.2, W * 0.4, 0.0, h + ph + 0.6, 0, f);
                if (par == "false")
                    b.Box(wall, 0.3, 1.8, W + 0.16, 0.05, h + ph + 0.9, 0, f);
                b.Box(roofTop, D - 0.3, 0.06, W - 0.3, -D / 2, h + 0.03, 0, f);
                // Rooftop units.
                for (var i = 0; i < Math.Max(1, Math.Floor(W / 10)); i++)
                    b.Box(Toon(0x9a9a96), 1.4, 0.9, 1.8, -D * (0.35 + rand() * 0.3), h + 0.45, (rand() - 0.5) * (W - 3), f);
                double door = bd.door == null ? 0 : Along(f, bd.door.Value, alongX);
                // A placed building (the station, the donut shop) is dressed by `dressOutside`, from its rooms.
                var placed = bd.hollow == true && bd.shell != true;
                if (CivicFront(b, f, W, h, bd.sign, bd.sub, trim, bd.signGlow ?? 0xffd060, glassLit, (a, b, c, d, e, f, g, h) => Board(a, b, c, d, e, f, g, h), door))
                {
                    if (!placed)
                        DressShop(b, level, bd, null);
                    return;
                }
                var busy = new List<(double, double, double, double)>();
                var cream = Toon(0xf2efe6);
                // Windows: big shop windows on the ground floor, smaller ones above.
                double floors = bd.floors ?? 1;
                double fh = h / floors;
                MeshToonMaterial winMat = bd.windows == "dark" ? glassDark : bd.windows == "blinds" ? blinds : bd.windows == "boarded" ? boards : glassLit;
                // A walk-in slice (`cut`) has its interior's own door and windows, so none are painted there.
                List<double> cutL = bd.cut != null ? bd.cut.Map(c => Along(f, c, alongX)) : null;
                bool InCut(double z) => cutL != null && z > Math.Min(cutL[0], cutL[1]) - 0.2 && z < Math.Max(cutL[0], cutL[1]) + 0.2;
                if (Js.Truthy(bd.rooms))
                    Rooms(bd, f, W, h, trim);
                for (int fl = Js.Truthy(bd.rooms) ? 1 : 0; fl < floors; fl++)
                {
                    var ground = fl == 0;
                    double ww = ground ? 2.6 : 1.3;
                    double wh = ground ? 1.9 : 1.2;
                    // Upstairs windows sit clear of the sign below them and the roof band above.
                    double wy = fl * fh + (ground ? 0.7 + wh / 2 : Math.Max(fh * 0.55, Math.Min(2.1, fh - 1.1)));
                    double step = ground ? 3.2 : 2.2;
                    double n = Math.Max(1, Math.Floor((W - 1.2) / step));
                    for (var i = 0; i < n; i++)
                    {
                        double z = -((n - 1) * step) / 2 + i * step;
                        // A narrow shop with one window: put it beside the door rather than losing it.
                        if (ground && n == 1 && door != 0)
                            z = door > 0 ? door - 2.0 : door + 2.0;
                        if (ground && Math.Abs(z - door) < (n == 1 ? 1.9 : 2.6))
                            continue;
                        if (ground && (InCut(z) || bd.windows == "own"))
                            continue;
                        // A lit board hung upstairs (IN / OUT) takes the place of the window behind it.
                        var under = (bd.notes ?? new List<BuildingNotes>()).Some(o => (o.side ?? f0) == f0 && Math.Abs(Along(f, o.at,
                            alongX) - z) < (o.w + ww) / 2 && Math.Abs(o.y - wy) < (o.h + wh) / 2);
                        if (!ground && under)
                            continue;
                        // A walk-in shop (`openUp`) has a real window here: glass you can see through, from its walls.
                        if (ground && bd.shell == true && bd.cut == null && bd.windows != "boarded")
                        {
                            WindowFrame(b, f, z, wy, ww, wh, cream, null, false);
                            busy.Push((z - ww / 2, z + ww / 2, wy - wh / 2, wy + wh / 2));
                            continue;
                        }
                        MeshToonMaterial lit = winMat == glassLit && !ground ? (rand() < 0.3 ? glassLit : glassDark) : winMat;
                        WindowFrame(b, f, z, wy, ww, wh, cream, lit, !ground);
                        busy.Push((z - ww / 2, z + ww / 2, wy - wh / 2, wy + wh / 2));
                    }
                }
                if (bd.band != null)
                {
                    var tex = StripeTexture(bd.band[0], bd.band[1], Math.Max(8, Js.Round(W / 0.9))).Clone();
                    tex.needsUpdate = true;
                    tex.center.Set(0.5, 0.5);
                    tex.rotation = 0.5;
                    b.Box(ToonUnique(new ToonOpts { map = tex, color = 0xffffff, raw = true }), 0.06, 0.4, W, 0.03, h - 0.55, 0, f);
                }
                // Door, with an awning over the front if it has one.
                if (!Js.Truthy(bd.rooms) && bd.hollow != true && !InCut(door))
                    b.Box(glassDark, 0.08, 2.3, 1.2, 0.04, 1.15, door, f);
                if (!Js.Truthy(bd.rooms))
                    b.Box(trim, 0.14, 0.14, 1.5, 0.07, 2.37, door, f);
                if (bd.awning != null)
                {
                    var (c1, c2) = bd.awning;
                    var can = ToonUnique(new ToonOpts { map = StripeTexture(c1, c2, 14), color = 0xffffff, raw = true });
                    double @long = Math.Min(W - 0.6, 12);
                    // Over the door, but never past the end of the wall.
                    double room = (W - 0.2 - @long) / 2;
                    b.Add(can, new BoxGeometry(1.3, 0.08, @long), 0.6, 2.75, Math.Max(-room, Math.Min(room, door)), new AddOptions { frame = f, rz = -0.32 });
                }
                // The sign above, with an optional second line. On a placed building it stands on the parapet, in
                // front of the cornice its rooms bring, which used to cut straight through the letters.
                if (Js.Truthy(bd.sign))
                {
                    double sw = Math.Min(W * 0.8, 9);
                    double sx = placed ? 0.4 : 0.12;
                    // With a second line, high enough that the awning does not hide it.
                    double low = bd.awning != null && Js.Truthy(bd.sub) ? 4.0 : 0;
                    double sy = placed ? h + 0.42 : Math.Max(low, Math.Min(h - 0.55, fh + 0.2 + 0.6));
                    Board(bd.sign, bd.signGlow ?? 0xffd060, sw, 1, f, sx, sy, 0);
                    if (Js.Truthy(bd.sub))
                        Board(bd.sub, bd.signGlow ?? 0xffd060, sw * 0.9, 0.42, f, sx, sy - 0.78, 0);
                    busy.Push((-sw / 2, sw / 2, sy - (Js.Truthy(bd.sub) ? 1 : 0.5), sy + 0.5));
                }
                if (!placed)
                {
                    if (!Js.Truthy(bd.rooms))
                        busy.Push((door - 0.8, door + 0.8, 0, 2.5));
                    if (bd.awning != null)
                        busy.Push((door - 6, door + 6, 2.2, 3.1));
                    DressShop(b, level, bd, Js.Truthy(bd.rooms) ? null : busy);
                }
                foreach (var n in bd.notes ?? new List<BuildingNotes>())
                {
                    var side = n.side ?? "front";
                    var c = side == "front" ? f0 : side;
                    // The wall's own frame: the middle of that wall, local +x out of it.
                    var wc = new Table<XZ> { ["n"] = new XZ { x = cx, z = a.maxZ }, ["s"] = new XZ { x = cx, z = a.minZ }, ["e"] = new XZ { x = a.maxX, z = cz },
                        ["w"] = new XZ { x = a.minX, z = cz } }[c];
                    var wf = new BatchFrame { x = wc.x, y = 0, z = wc.z, ry = OUT[c] };
                    double z = Along(wf, n.at, c == "n" || c == "s");
                    if (n.paint != null)
                        Paint(n.text, n.paint.Value, n.w, n.h, wf, n.y, z);
                    else
                        Board(n.text, n.glow ?? 0xf0e8d0, n.w, n.h, wf, 0.1, n.y, z, n.flicker == true);
                }
            }
            // A row of rooms along the front: motel doors with a window and a number, or storage roll-ups.
            void Rooms(Building bd, BatchFrame f, double W, double h, Material trim)
            {
                double n = bd.rooms.Value;
                double rw = W / n;
                for (var i = 0; i < n; i++)
                {
                    double zc = -W / 2 + (i + 0.5) * rw;
                    if (bd.rollups == true && bd.shell == true)
                    {
                        // Rolled up: the door is a drum under the lintel, and the unit stands open.
                        double top = Math.Min(2.4, h - 0.4);
                        b.Box(rollup, 0.3, 0.3, rw - 0.6, 0.16, top + 0.16, zc, f);
                        b.Box(trim, 0.14, 0.12, rw - 0.4, 0.07, top + 0.06, zc, f);
                        continue;
                    }
                    if (bd.rollups == true)
                    {
                        b.Box(rollup, 0.1, Math.Min(2.4, h - 0.4), rw - 0.6, 0.05, Math.Min(2.4, h - 0.4) / 2, zc, f);
                        b.Box(trim, 0.14, 0.12, rw - 0.4, 0.07, Math.Min(2.4, h - 0.4) + 0.06, zc, f);
                        continue;
                    }
                    double dz = zc - rw * 0.2;
                    double wz = zc + rw * 0.22;
                    // An open room has a real door and window, from its placed interior; it keeps its number.
                    if (bd.open?.Has(i + 1) == true)
                    {
                        Paint(Js.Str(i + 1), 0xf0e0b0, 0.36, 0.3, f, 2.4, dz);
                        if (bd.taped == i + 1)
                        {
                            foreach (var r in new List<double> { 0.5, -0.5 })
                                b.Add(tape, new BoxGeometry(0.03, 0.12, 1.3), 0.11, 1.2, dz, new AddOptions { frame = f, rx = r });
                        }
                        continue;
                    }
                    b.Box(Toon(0x6a4a3a), 0.08, 2.1, 0.95, 0.04, 1.05, dz, f);
                    b.Box(trim, 0.12, 0.1, 1.15, 0.06, 2.15, dz, f);
                    b.Box(bd.tv == i + 1 ? tvGlass : rand() < 0.4 ? glassLit : glassDark, 0.08, 1.0, 1.3, 0.04, 1.55, wz, f);
                    Paint(Js.Str(i + 1), 0xf0e0b0, 0.36, 0.3, f, 2.4, dz);
                    if (bd.taped == i + 1)
                    {
                        foreach (var r in new List<double> { 0.5, -0.5 })
                            b.Add(tape, new BoxGeometry(0.03, 0.12, 1.3), 0.11, 1.2, dz, new AddOptions { frame = f, rx = r });
                    }
                }
                if (bd.walkway == true)
                {
                    // A covered walkway: a flat roof on posts along the doors.
                    b.Box(trim, 2.4, 0.16, W, 1.2, h - 0.35, 0, f);
                    for (var i = 0; i <= n; i++)
                        b.Box(steel, 0.12, h - 0.43, 0.12, 2.2, (h - 0.43) / 2, -W / 2 + i * rw, f);
                }
            }
            void Landmark(LevelLandmarks lm)
            {
                var at = lm.at ?? new XZ { x = 0, z = 0 };
                var f = new BatchFrame { x = at.x, y = 0, z = at.z, ry = lm.rotY ?? 0 };
                switch (lm.kind)
                {
                    case "mast":
                    {
                        // A lattice tower in red and white bands with a blinking light on top, and its hut.
                        double h = lm.h ?? 25;
                        var red = Toon(0xc8352a);
                        var white = Toon(0xf0ece4);
                        double seg = 2.5;
                        for (var i = 0; i * seg < h; i++)
                        {
                            double y0 = i * seg;
                            double w0 = 1.6 * (1 - y0 / h) + 0.35;
                            double w1 = 1.6 * (1 - (y0 + seg) / h) + 0.35;
                            MeshToonMaterial m = Math.Floor((double)i / 2) % 2 != 0 ? red : white;
                            foreach (var (sx, sz) in new List<(double, double)> { (1, 1), (1, -1), (-1, 1), (-1, -1) })
                                b.Add(m, new CylinderGeometry(0.06, 0.06, seg, 5), (sx * (w0 + w1)) / 2, y0 + seg / 2, (sz * (w0 + w1)) / 2, new AddOptions { frame = f });
                            foreach (var r in new List<double> { 0, Math.PI / 2, Math.PI, -Math.PI / 2 })
                                b.Add(m, new BoxGeometry(0.05, 0.05, w0 * 2.6), 0, y0 + seg / 2, 0,
                                    new AddOptions { frame = Js.With(f.Copy(), it => { it.x = f.x + Math.Cos(r) * w0 * 0.0 + Math.Sin(r) * w0; it.z = f.z + Math.Cos(r) * w0; }), rx = 0.75, ry = r });
                        }
                        var beacon = ToonUnique(new ToonOpts { color = 0x3a0a08, emissive = 0xff2a1a, emissiveIntensity = 3, raw = true });
                        blinks.Push(beacon);
                        b.Add(beacon, new SphereGeometry(0.28, 10, 8), 0, h + 0.3, 0, new AddOptions { frame = f });
                        b.Box(Toon(0xb8bcc2), 2.6, 2.3, 2.2, 2.6, 1.15, 0, f);
                        break;
                    }
                    case "donut":
                    {
                        // A giant donut on a pole: brown dough, pink icing, sprinkles.
                        double h = lm.h ?? 6;
                        b.Add(Toon(0x5a5a60), new CylinderGeometry(0.14, 0.18, h, 8), 0, h / 2, 0, new AddOptions { frame = f });
                        b.Add(Toon(0xb07a3a), new TorusGeometry(1.2, 0.55, 10, 22), 0, h + 1.2, 0, new AddOptions { frame = f, ry = Math.PI / 2 });
                        b.Add(ToonUnique(new ToonOpts { color = 0xf08ab8, emissive = 0xf08ab8, emissiveIntensity = 0.6 }),
                            new TorusGeometry(1.2, 0.5, 8, 22, Math.PI * 2), 0.12, h + 1.25, 0, new AddOptions { frame = f, ry = Math.PI / 2 });
                        for (var i = 0; i < 14; i++)
                        {
                            double ang = ((double)i / 14) * Math.PI * 2;
                            b.Add(Toon(new List<double> { 0xffe040, 0x40c0ff, 0xffffff, 0x60e060 }[i % 4]), new BoxGeometry(0.12, 0.08, 0.25), 0.62,
                                h + 1.2 + Math.Sin(ang) * 1.2, Math.Cos(ang) * 1.2, new AddOptions { frame = f, rx = ang });
                        }
                        break;
                    }
                    case "transformer":
                    {
                        var m = Toon(0x7a8a7a);
                        b.Box(m, 1.8, 2.2, 1.4, 0, 1.1, 0, f);
                        for (int i = -3; i <= 3; i++)
                            b.Box(Toon(0x6a7a6a), 2.0, 1.8, 0.06, 0, 1.0, i * 0.2, f);
                        foreach (var z in new List<double> { -0.4, 0, 0.4 })
                            b.Add(Toon(0xc8b080), new CylinderGeometry(0.1, 0.14, 0.7, 8), 0, 2.55, z, new AddOptions { frame = f });
                        break;
                    }
                    case "insulator":
                    {
                        double h = lm.h ?? 7;
                        foreach (var z in new List<double> { -1.6, 1.6 })
                            b.Box(steel, 0.25, h, 0.25, 0, h / 2, z, f);
                        b.Box(steel, 0.25, 0.25, 3.6, 0, h, 0, f);
                        foreach (var z in new List<double> { -1, 0, 1 })
                            b.Add(Toon(0xc8b080), new CylinderGeometry(0.12, 0.16, 0.9, 8), 0, h - 0.6, z, new AddOptions { frame = f });
                        break;
                    }
                    case "dumpster":
                    {
                        var c = Toon(lm.color ?? 0x2f5a3a);
                        b.Box(c, 1.6, 1.3, 2.4, 0, 0.65, 0, f);
                        b.Box(Toon(0x1e1f24), 1.7, 0.1, 2.5, 0, 1.35, 0, f);
                        break;
                    }
                    case "crates":
                    for (var i = 0; i < 5; i++)
                        b.Box(Toon(0x9a7a4a), 0.7, 0.6, 0.7, (i % 2) * 0.75, 0.3 + Math.Floor((double)i / 2) * 0.6, (i % 3) * 0.3, f);
                    break;
                    case "cruiser":
                    case "parked":
                    case "wreck":
                    {
                        var police = lm.text == "police";
                        var price = police ? null : lm.text;
                        // The same body every time for the same car.
                        var type = new List<string> { "sedan", "hatch", "pickup" }[(int)(Math.Abs(Js.Round(at.x * 7 + at.z * 3 + (lm.color ?? 0))) % 3)];
                        StillCar(b, f, new StillCarsStillCar { color = lm.color ?? 0x1e2230, type = police ? "sedan" : type, police = police, wreck = lm.kind == "wreck",
                            // The cursed free car keeps its headlights on.
                            headOn = new Regex(@"CURSED").Test(price ?? "") });
                        // A price in the window, readable from the side the car is parked toward.
                        if (Js.Truthy(price))
                            Board(price, 0xfff0a0, 1.3, 0.42, f, 0.9, 1.22, -0.2);
                        break;
                    }
                    case "tubeman":
                    {
                        // The inflatable waving man: a stack of segments that sway, each a little more than the last.
                        var g = new Group();
                        g.position.Set(at.x, 0, at.z);
                        var m = ToonUnique(new ToonOpts { color = lm.color ?? 0xff6a20, emissive = lm.color ?? 0xff6a20, emissiveIntensity = 0.25 });
                        b.Add(Toon(0x3a3a40), new CylinderGeometry(0.5, 0.6, 0.6, 10), 0, 0.3, 0, new AddOptions { frame = f });
                        var parent = g;
                        for (var i = 0; i < 6; i++)
                        {
                            var seg = new Group();
                            seg.position.y = i == 0 ? 0.6 : 0.85;
                            var body = new Mesh(new CylinderGeometry(0.26, 0.3, 0.85, 8), m);
                            body.position.y = 0.42;
                            seg.Add(body);
                            if (i == 4)
                            {
                                foreach (var sx in new List<double> { -1, 1 })
                                {
                                    var arm = new Mesh(new CylinderGeometry(0.09, 0.11, 1.2, 6), m);
                                    arm.position.Set(sx * 0.6, 0.5, 0);
                                    arm.rotation.z = sx * 1.1;
                                    seg.Add(arm);
                                }
                            }
                            parent.Add(seg);
                            wavers.Push(seg);
                            parent = seg;
                        }
                        extra.Push(g);
                        break;
                    }
                    case "bulbs":
                    case "pennants":
                    {
                        // A sagging line between two poles: warm bulbs, or little coloured flags.
                        var to = lm.to ?? at;
                        double h = lm.h ?? 4.2;
                        foreach (var p in new List<XZ> { at, to })
                            b.Add(steel, new CylinderGeometry(0.07, 0.09, h, 6), p.x, h / 2, p.z);
                        double len = Js.Hypot(to.x - at.x, to.z - at.z);
                        double n = Math.Max(2, Js.Round(len / (lm.kind == "bulbs" ? 1.1 : 0.7)));
                        double ry = Math.Atan2(to.x - at.x, to.z - at.z);
                        for (var i = 1; i < n; i++)
                        {
                            double u = i / n;
                            double x = at.x + (to.x - at.x) * u;
                            double z = at.z + (to.z - at.z) * u;
                            double y = h - 0.15 - Math.Sin(u * Math.PI) * 0.9;
                            if (lm.kind == "bulbs")
                                b.Add(bulb, new SphereGeometry(0.09, 6, 5), x, y - 0.1, z);
                            else
                                b.Add(Toon(new List<double> { 0xd03030, 0xf0f0f0, 0x2a5ad0, 0xf0c020 }[i % 4], new ToonOpts { side = Side.Double }), flagGeo, x,
                                    y - 0.18, z, new AddOptions { ry = ry });
                        }
                        break;
                    }
                    case "trailer":
                    {
                        TrailerBody(b, f, lm.color, footing, glassLit);
                        if (Js.Truthy(lm.text))
                            TrailerEnd(b, f, glassLit, lm.text);
                        break;
                    }
                    case "tyres":
                    for (var i = 0; i < 5; i++)
                        b.Add(dark, tyreGeo, (i % 2) * 0.1, 0.13 + i * 0.26, 0, new AddOptions { frame = f, rx = Math.PI / 2 });
                    break;
                    case "pool":
                    {
                        // An empty pool from `at` to `to`: a tiled rim, pale walls and a darker deep end, no water.
                        var to = lm.to ?? at;
                        double x0 = Math.Min(at.x, to.x);
                        double x1 = Math.Max(at.x, to.x);
                        double z0 = Math.Min(at.z, to.z);
                        double z1 = Math.Max(at.z, to.z);
                        double cx = (x0 + x1) / 2;
                        double cz = (z0 + z1) / 2;
                        var tile = Toon(0xe8ecea);
                        b.Add(Toon(0x8cc8d8), new BoxGeometry(x1 - x0 - 0.6, 0.04, (z1 - z0) / 2), cx, 0.03, z0 + (z1 - z0) * 0.75);
                        b.Add(Toon(0x4a8aa0), new BoxGeometry(x1 - x0 - 0.6, 0.04, (z1 - z0) / 2 - 0.6), cx, 0.03, z0 + (z1 - z0) * 0.25 + 0.3);
                        foreach (var (w, d, x, z) in new List<(double, double, double, double)> { (x1 - x0, 0.3, cx, z0 + 0.15), (x1 - x0, 0.3, cx, z1 - 0.15),
                            (0.3, z1 - z0, x0 + 0.15, cz), (0.3, z1 - z0, x1 - 0.15, cz) })
                            b.Add(tile, new BoxGeometry(w, 0.3, d), x, 0.15, z);
                        // A shopping trolley and a rubber duck in the deep end.
                        b.Add(steel, new BoxGeometry(0.6, 0.55, 0.9), cx + 1.2, 0.42, z0 + 1.6, new AddOptions { rz = 0.5 });
                        b.Add(ToonUnique(new ToonOpts { color = 0xffd020, emissive = 0x403000, emissiveIntensity = 0.3 }), new SphereGeometry(0.16, 8, 6), cx - 1.4, 0.18, z0 + 1.4);
                        break;
                    }
                    case "vending":
                    {
                        // A glowing drinks machine (or an ice machine with `text: 'ICE'`).
                        var ice = lm.text == "ICE";
                        b.Box(Toon(ice ? 0xd8dde2 : 0xb02424), 0.9, 1.9, 1.0, 0, 0.95, 0, f);
                        b.Box(ToonUnique(new ToonOpts { color = 0x202830, emissive = ice ? 0xa8d8ff : 0xffe8c0, emissiveIntensity = 1.6, raw = true }), 0.04,
                            ice ? 0.5 : 1.2, 0.7, 0.46, ice ? 1.5 : 1.15, 0, f);
                        break;
                    }
                    case "pylon":
                    {
                        // A tall roadside sign on one pole: the name, and a second line under it.
                        double h = lm.h ?? 10;
                        b.Add(steel, new CylinderGeometry(0.14, 0.18, h, 8), 0, h / 2, 0, new AddOptions { frame = f });
                        var all_ = (lm.text ?? "").Cut("\n");
                        var top = all_.At(0);
                        var sub = all_.At(1);
                        Board(top ?? "", lm.color ?? 0xff4040, 4.2, 1.5, f, 0.2, h - 0.6, 0);
                        if (Js.Truthy(sub))
                            Board(sub, 0xffd060, 4.0, 0.6, f, 0.2, h - 1.8, 0);
                        break;
                    }
                    case "hut":
                    {
                        var cream = Toon(0xf2efe6);
                        b.Box(Toon(0x7d7a74), 2.34, 0.2, 2.34, 0, 0.1, 0, f);
                        b.Box(Toon(lm.color ?? 0xb8bcc2), 2.2, 2.4, 2.2, 0, 1.2, 0, f);
                        foreach (var x in new List<double> { -1.08, 1.08 })
                        {
                            foreach (var z in new List<double> { -1.08, 1.08 })
                                b.Box(cream, 0.12, 2.3, 0.12, x, 1.2, z, f);
                        }
                        // A lid that leans to the back, a window in a frame and a door round the side.
                        b.Add(Toon(0x4a4f58), new BoxGeometry(2.7, 0.12, 2.7), 0, 2.48, 0, new AddOptions { frame = f, rz = 0.07 });
                        b.Box(cream, 0.08, 1.0, 1.4, 1.11, 1.6, 0, f);
                        b.Box(glassLit, 0.06, 0.8, 1.2, 1.14, 1.6, 0, f);
                        b.Box(cream, 1.0, 2.0, 0.08, -0.2, 1.05, 1.1, f);
                        b.Box(Toon(0x3d5a4a), 0.86, 1.9, 0.1, -0.2, 1.0, 1.11, f);
                        break;
                    }
                    case "sofa":
                    {
                        var c = Toon(lm.color ?? 0x6a5a3a);
                        b.Box(c, 0.9, 0.45, 2.0, 0, 0.3, 0, f);
                        b.Box(c, 0.25, 0.85, 2.0, -0.35, 0.5, 0, f);
                        foreach (var z in new List<double> { -0.9, 0.9 })
                            b.Box(c, 0.9, 0.6, 0.22, 0, 0.4, z, f);
                        break;
                    }
                    case "dish":
                    b.Add(Toon(0xd8d8d4, new ToonOpts { side = Side.Double }), new SphereGeometry(0.45, 10, 6, 0, Math.PI * 2, 0, 0.9), 0, lm.h ?? 3.2, 0,
                        new AddOptions { frame = f, rz = -1.1 });
                    b.Box(steel, 0.06, 0.6, 0.06, -0.15, (lm.h ?? 3.2) - 0.2, 0, f);
                    break;
                    case "kiddiepool":
                    b.Add(Toon(0x4ab0e0), new CylinderGeometry(1.0, 1.0, 0.25, 14), 0, 0.12, 0, new AddOptions { frame = f });
                    b.Add(Toon(0x9ad8f0), new CylinderGeometry(0.88, 0.88, 0.02, 14), 0, 0.25, 0, new AddOptions { frame = f });
                    break;
                    case "grill":
                    b.Add(dark, new SphereGeometry(0.32, 10, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0, 0.85, 0, new AddOptions { frame = f });
                    foreach (var z in new List<double> { -0.2, 0.2 })
                        b.Box(steel, 0.04, 0.85, 0.04, 0, 0.42, z, f);
                    break;
                    case "fuelpump":
                    if (lm.at != null)
                        FuelPump(b, lm.at, lm.text ?? "", extras);
                    break;
                    case "smoker":
                    Smoker(b, f, extras);
                    break;
                    case "noticeboard":
                    NoticeBoard(b, f, extras, lm.text ?? "");
                    break;
                    case "yardline":
                    YardLine(f, extras, lm.text ?? "");
                    break;
                    case "lawnchair":
                    LawnChair(b, f, lm.color ?? 0x2f8a5a);
                    break;
                    case "cooler":
                    Cooler(b, f, lm.color ?? 0x2a62b8);
                    break;
                    case "chair":
                    {
                        var c = Toon(lm.color ?? 0x3a7ad0);
                        b.Box(c, 0.5, 0.05, 0.5, 0, 0.42, 0, f);
                        b.Box(c, 0.05, 0.55, 0.5, -0.25, 0.68, 0, f, 0);
                        foreach (var (x, z) in new List<(double, double)> { (0.22, 0.22), (0.22, -0.22), (-0.22, 0.22), (-0.22, -0.22) })
                            b.Box(steel, 0.03, 0.42, 0.03, x, 0.21, z, f);
                        break;
                    }
                    case "washline":
                    {
                        var to = lm.to ?? at;
                        foreach (var p in new List<XZ> { at, to })
                            b.Add(steel, new CylinderGeometry(0.04, 0.05, 1.9, 6), p.x, 0.95, p.z);
                        double n = 5;
                        double ry = Math.Atan2(to.x - at.x, to.z - at.z);
                        for (var i = 1; i < n; i++)
                        {
                            double u = i / n;
                            b.Add(Toon(new List<double> { 0xf0f0f0, 0xd04040, 0x4060c0, 0xe0c040 }[i % 4]), new BoxGeometry(0.03, 0.6, 0.5), at.x + (to.x - at.x) * u,
                                1.5, at.z + (to.z - at.z) * u, new AddOptions { ry = ry });
                        }
                        break;
                    }
                    case "flamingo":
                    {
                        var pink = Toon(0xf06aa0);
                        b.Add(pink, new SphereGeometry(0.2, 8, 6), 0, 0.75, 0, new AddOptions { frame = f });
                        b.Add(pink, new CylinderGeometry(0.03, 0.04, 0.4, 5), 0.15, 1.0, 0, new AddOptions { frame = f, rz = -0.3 });
                        b.Add(pink, new SphereGeometry(0.08, 6, 5), 0.22, 1.22, 0, new AddOptions { frame = f });
                        b.Add(steel, new CylinderGeometry(0.01, 0.01, 0.6, 4), 0, 0.3, 0, new AddOptions { frame = f });
                        break;
                    }
                    case "postbox":
                    b.Box(Toon(lm.color ?? 0x2a2a30), 0.45, 0.35, 0.25, 0, 1.05, 0, f);
                    b.Box(Toon(0x6a5a48), 0.08, 0.9, 0.08, 0, 0.45, 0, f);
                    break;
                    case "carport":
                    {
                        // A flat roof on posts from `at` to `to` (opposite corners).
                        var to = lm.to ?? at;
                        double x0 = Math.Min(at.x, to.x);
                        double x1 = Math.Max(at.x, to.x);
                        double z0 = Math.Min(at.z, to.z);
                        double z1 = Math.Max(at.z, to.z);
                        double h = lm.h ?? 2.6;
                        b.Add(Toon(lm.color ?? 0x8a9098), new BoxGeometry(x1 - x0, 0.12, z1 - z0), (x0 + x1) / 2, h, (z0 + z1) / 2);
                        foreach (var x in new List<double> { x0 + 0.15, x1 - 0.15 })
                        {
                            for (double z = z0 + 0.15; z <= z1 - 0.1; z += Math.Max(2, (z1 - z0 - 0.3) / Math.Max(1, Js.Round((z1 - z0) / 5.2))))
                                b.Add(steel, new BoxGeometry(0.12, h, 0.12), x, h / 2, z);
                        }
                        break;
                    }
                    case "hoop":
                    b.Box(steel, 0.12, 3.05, 0.12, 0, 1.52, 0, f);
                    b.Box(Toon(0xf0f0f0), 0.06, 1.05, 1.8, 0.25, 3.3, 0, f);
                    b.Add(Toon(0xe0602a), new TorusGeometry(0.23, 0.02, 5, 12), 0.55, 3.05, 0, new AddOptions { frame = f, rx = Math.PI / 2 });
                    break;
                    case "pallets":
                    for (var i = 0; i < 4; i++)
                        b.Box(Toon(0xa88a5a), 1.2, 0.14, 1.0, 0, 0.07 + i * 0.16, (i % 2) * 0.06, f);
                    break;
                    case "cone":
                    b.Add(Toon(0xe0602a), new ConeGeometry(0.2, 0.75, 8), 0, 0.37, 0, new AddOptions { frame = f });
                    break;
                    case "cones":
                    for (var i = 0; i < 7; i++)
                        b.Add(Toon(0xe0602a), new ConeGeometry(0.18, 0.7, 8), (rand() - 0.5) * 1.6, 0.35, (rand() - 0.5) * 1.6, new AddOptions { frame = f });
                    break;
                    case "bikerack":
                    for (var i = 0; i < 3; i++)
                        b.Add(steel, new TorusGeometry(0.4, 0.03, 6, 12, Math.PI), 0, 0, i * 0.6, new AddOptions { frame = f });
                    b.Add(Toon(0x1e1f24), new TorusGeometry(0.33, 0.04, 6, 16), 0.05, 0.36, 0.6, new AddOptions { frame = f });
                    break;
                    case "fence":
                    {
                        // A tall chain-link run from `at` to `to`.
                        var to = lm.to ?? at;
                        double len = Js.Hypot(to.x - at.x, to.z - at.z);
                        var ff = new BatchFrame { x = at.x, y = 0, z = at.z, ry = Math.Atan2(to.x - at.x, to.z - at.z) - Math.PI / 2 };
                        double h = lm.h ?? 2.4;
                        var mesh = Toon(0xc8ccd2, new ToonOpts { map = ChainTex(), alphaTest = 0.5, side = Side.Double });
                        double n = Math.Max(1, Js.Round(len / 2.5));
                        for (var i = 0; i <= n; i++)
                            b.Box(steel, 0.07, h, 0.07, (len * i) / n, h / 2, 0, ff);
                        b.Box(steel, len, 0.05, 0.05, len / 2, h, 0, ff);
                        b.Add(mesh, QuadGeo(new Vector3(0, 0.1, 0), new Vector3(len, 0.1, 0), new Vector3(len, h, 0), new Vector3(0, h, 0), new Vector3(0, 0, 1)), 0,
                            0, 0, new AddOptions { frame = ff });
                        break;
                    }
                    case "sign":
                    {
                        // A free-standing board on two posts.
                        double h = lm.h ?? 2.2;
                        var lines = (lm.text ?? "").Cut("\n");
                        double w = Math.Max(1.6, Js.Max(lines.Map(l => (double)l.Length)) * 0.2);
                        double bh = Math.Max(0.8, lines.Count * 0.36);
                        foreach (var z in new List<double> { -w / 2 + 0.2, w / 2 - 0.2 })
                            b.Box(Toon(0x2a2d33), 0.1, h, 0.1, 0, h / 2, z, f);
                        Board(lm.text ?? "", lm.color ?? 0xf0e8d0, w, bh, f, 0.08, h + bh / 2 - 0.2, 0);
                        break;
                    }
                    case "lamp":
                    {
                        // A glass globe under an iron cap: on a wall bracket (`rotY` turns it out of the wall behind it, 25 cm
                        // off), or on a mast without one. A bare ball read as a balloon. The station's is the old blue police lamp.
                        double h = lm.h ?? 2.8;
                        double glow = lm.color ?? 0x3a7aff;
                        double glass = new Color(glow).MultiplyScalar(0.45).GetHex();
                        b.Add(ToonUnique(new ToonOpts { color = glass, emissive = glow, emissiveIntensity = 2.6, raw = true }), new SphereGeometry(0.17, 12, 9), 0, h,
                            0, new AddOptions { frame = f });
                        b.Add(dark, new CylinderGeometry(0.07, 0.19, 0.1, 10), 0, h + 0.15, 0, new AddOptions { frame = f });
                        b.Add(dark, new CylinderGeometry(0.11, 0.07, 0.07, 10), 0, h - 0.17, 0, new AddOptions { frame = f });
                        if (lm.rotY == null)
                            b.Box(dark, 0.08, h - 0.2, 0.08, 0, (h - 0.2) / 2, 0, f);
                        else
                        {
                            b.Box(dark, 0.27, 0.045, 0.045, -0.12, h + 0.19, 0, f);
                            b.Box(dark, 0.04, 0.42, 0.16, -0.235, h + 0.05, 0, f);
                        }
                        break;
                    }
                }
            }
            if (into == null)
                b.Flush(root, true);
            foreach (var m in extra)
                root.Add(m);
            double lit2 = LitLevel();
            return new ShopView { update = t =>
                {
                    foreach (var fn in ticks)
                        fn(t, lit2);
                    foreach (var m in blinks)
                        m.emissiveIntensity = (t % 1.6 < 0.8 ? 3 : 0.05) * (0.4 + lit2);
                    flickers.ForEach((m, i) =>
                        {
                            var on = Math.Sin(t * 11 + i * 3) + Math.Sin(t * 29 + i) > -0.6;
                            m.color.SetScalar(on ? 1 : 0.12);
                    });
                    tvGlass.emissiveIntensity = (1.0 + Math.Sin(t * 1.9) * 0.2 + Math.Sin(t * 4.7) * 0.12) * lit2;
                    wavers.ForEach((seg, i) =>
                        {
                            seg.rotation.z = Math.Sin(t * 2.3 - i * 0.7) * 0.18 * (1 + i * 0.25);
                            seg.rotation.x = Math.Sin(t * 1.7 - i * 0.9) * 0.12;
                    });
                } };
        }
    }
}
