using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.BuildingDress;
using static PaidLeave.Town.Materials;
using Regex = System.Text.RegularExpressions.Regex;
using RegexOptions = System.Text.RegularExpressions.RegexOptions;

namespace PaidLeave.Town
{
    using Room = PaidLeave.Sim.Room;
    public sealed class Run
    {
        public Sim.Wall wall;
        public double a;
        public double b;
        public double len;
        public double side;
        public Room room;
    }

    public static partial class RoomDress
    {
        internal static string ThemeOf(Room r) => Js.Rx(@"^bar$", RegexOptions.IgnoreCase).Test(r.name) ? "bar" : Js.Rx(@"laundr|spin cycle",
            RegexOptions.IgnoreCase).Test(r.name) ? "laundry" : Js.Rx(@"store|shop|lobby|front desk|back kitchen", RegexOptions.IgnoreCase).Test(r.name) ? "shop" : "home";
        public static void DressRooms(Level level, Object3D root, Hung hung)
        {
            var interior = level.interior;
            if (interior == null)
                return;
            var batch = new Batch();
            // Panelling, frames and boards flat on a wall. They hold nothing up: a frame on the panelling's rail counted as standing on the floor.
            var onWall = new Batch();
            var mats = new JsMap<string, Material>();
            Material M(double c, double r = 0.85)
            {
                var m = mats.Get($"{Js.Str(c)}:{Js.Str(r)}");
                if (m == null)
                    mats.Set($"{Js.Str(c)}:{Js.Str(r)}", (m = Std(c, r)));
                return m;
            }
            // Things that glow on their own (bulbs, tubes, neon): not lit, a touch under white so they don't smear.
            Material G(double c)
            {
                var m = mats.Get($"g{Js.Str(c)}");
                if (m == null)
                    mats.Set($"g{Js.Str(c)}", (m = new MeshBasicMaterial { color = c }));
                return m;
            }
            // `far`: the plainer shape that stands in for it past FAR.
            void Put(Material m, BufferGeometry g, double x, double y, double z, double ry = 0, BufferGeometry far = null, Batch to = null) => (to ?? batch).Add(m, g, x, y, z,
                new AddOptions { ry = ry, small = Tiny(g), far = far });
            double Hs(double x, double z, double k = 0)
            {
                double v = V8.Sin(x * 127.1 + z * 311.7 + k * 74.7) * 43758.5453;
                return v - Math.Floor(v);
            }
            var rooms = SharedLevel.EveryRoom(level).Filter(r => r.own != true);
            Room RoomAt(double x, double z) => rooms.Find(r => r.areas.Some(a => x > a.minX && x < a.maxX && z > a.minZ && z < a.maxZ));
            // ---- walls: the stretches between doors, seen from each room they face ----------------------
            var runs = new List<Run>();
            foreach (var wall in interior.walls)
            {
                double len = Js.Hypot(wall.to.x - wall.from.x, wall.to.z - wall.from.z);
                if (len < 0.5 || (wall.height ?? interior.height) < 2)
                    continue;
                var cuts = new List<Opening>((wall.openings ?? new List<Opening>())).Sorted((p, q) => p.at - q.at);
                double cursor = 0;
                var spans = new List<(double, double)>();
                foreach (var o in cuts)
                {
                    if (o.at > cursor)
                        spans.Push((cursor, o.at));
                    cursor = Math.Max(cursor, o.at + o.width);
                }
                if (cursor < len)
                    spans.Push((cursor, len));
                foreach (var (a, b) in spans)
                {
                    if (b - a < 0.3)
                        continue;
                    foreach (var side in new List<double> { 1, -1 })
                    {
                        var p = At(new Run { wall = wall, a = a, b = b, len = len, side = side }, (a + b) / 2, 0.4);
                        var room = RoomAt(p.x, p.z);
                        if (room != null)
                            runs.Push(new Run { wall = wall, a = a, b = b, len = len, side = side, room = room });
                    }
                }
            }
            // A point `u` metres along a run's wall and `off` metres out from it into the room.
            P At(Run r, double u, double off)
            {
                double dx = (r.wall.to.x - r.wall.from.x) / r.len;
                double dz = (r.wall.to.z - r.wall.from.z) / r.len;
                return new P { x = r.wall.from.x + dx * u - dz * r.side * off, z = r.wall.from.z + dz * u + dx * r.side * off, ry = Math.Atan2(-dz * r.side, dx * r.side) };
            }
            double T(Run r) => (r.wall.thick ?? 0.12) / 2;
            // A box flat on a run's wall: centred `u` along it and `y` up, `w` wide, `h` tall, `d` proud of the wall.
            void OnWall(Material m, Run r, double u, double y, double w, double h, double d, double lift = 0)
            {
                var p = At(r, u, T(r) + lift + d / 2);
                // No back: it is against the wall.
                var g = new BoxGeometry(w, h, d);
                g.SetIndex(new List<int>(g.index.array).Sub(0, -6));
                Put(m, g, p.x, y, p.z, p.ry, null, onWall);
            }
            void Disc(Material m, Run r, double u, double y, double rad, double d, double lift = 0)
            {
                var p = At(r, u, T(r) + lift + d / 2);
                BufferGeometry Round(double sides) => new CylinderGeometry(rad, rad, d, sides).RotateX(Math.PI / 2);
                Put(m, Round(16), p.x, y, p.z, p.ry, Round(8), onWall);
            }
            var trimOf = new Table<double> { ["home"] = 0xe6e0d2, ["bar"] = 0x2e1c12, ["shop"] = 0x4a4d52, ["laundry"] = 0x6a7480 };
            var widest = new JsMap<Room, Run>();
            foreach (var r in runs)
            {
                var th = ThemeOf(r.room);
                double w = r.b - r.a;
                double mid = (r.a + r.b) / 2;
                OnWall(M(trimOf[th]), r, mid, 0.05, w, 0.1, 0.02);
                if (th == "bar")
                {
                    // wood panelling to elbow height, with a rail on top
                    OnWall(M(0x3d2617), r, mid, 0.55, w, 0.9, 0.025, 0.001);
                    OnWall(M(0x24150c), r, mid, 1.02, w, 0.06, 0.045);
                    for (double u = r.a + 0.45; u < r.b - 0.2; u += 0.9)
                        OnWall(M(0x2e1c12), r, u, 0.55, 0.04, 0.86, 0.035);
                }
                var best = widest.Get(r.room);
                var clear = !Js.Truthy(r.wall.openings?.Count);
                if (w > 2 && (best == null || w + (clear ? 100 : 0) > best.b - best.a + (Js.Truthy(best.wall.openings?.Count) ? 0 : 100)))
                    widest.Set(r.room, r);
            }
            // ---- windows in homes: a rod and two curtains --------------------------------------------------
            var fabrics = new List<double> { 0x8c5a4a, 0x56708a, 0x7a8a5c, 0xb89a5a, 0x6a5a7a };
            foreach (var wall in interior.walls)
            {
                double len = Js.Hypot(wall.to.x - wall.from.x, wall.to.z - wall.from.z);
                foreach (var o in wall.openings ?? new List<Opening>())
                {
                    if (o.kind != "window")
                        continue;
                    foreach (var side in new List<double> { 1, -1 })
                    {
                        var r = new Run { wall = wall, a = o.at, b = o.at + o.width, len = len, side = side };
                        var p = At(r, o.at + o.width / 2, 0.4);
                        var room = RoomAt(p.x, p.z);
                        if (room == null || ThemeOf(room) != "home")
                            continue;
                        double top = Math.Min((wall.height ?? interior.height) - 0.15, (o.top ?? 2.0) + 0.14);
                        double sill = o.sill ?? 0.9;
                        var cloth = M(fabrics[(int)Math.Floor(Hs(p.x, p.z, 3) * fabrics.Count)], 1);
                        OnWall(M(0x2a2420, 0.5), r, o.at + o.width / 2, top, o.width + 0.5, 0.035, 0.035, 0.05);
                        foreach (var e in new List<double> { -1, 1 })
                        {
                            double u = o.at + o.width / 2 + e * (o.width / 2 + 0.02);
                            double drop = top - (sill - 0.25);
                            for (var k = 0; k < 3; k++)
                                OnWall(cloth, r, u + (k - 1) * 0.11, top - drop / 2, 0.12, drop, 0.05 + (k % 2) * 0.025, 0.03);
                        }
                    }
                }
            }
            // ---- walk-in houses: the front windows are only painted outside, so inside their curtains are drawn ----
            foreach (var p in level.props)
            {
                var prm = Js.Read<RoomDressPrm>(p.@params);
                if (p.kind != "house" || prm.open != true)
                    continue;
                var frame = new BatchFrame { x = p.pos.x, y = 0, z = p.pos.z, ry = p.rotY ?? 0 };
                double x = (prm.w ?? 8) / 2 - 0.18 - 0.06;
                foreach (var each_ in (prm.windows ?? new List<(double, double)>()).Entries())
                {
                    var i = each_.Item1;
                    var (wz, wy) = each_.Item2;
                    var cloth = M(fabrics[(int)Math.Floor(Hs(p.pos.x + i, p.pos.z, 4) * fabrics.Count)], 1);
                    void Box(Material m, double d, double h, double w, double off, double y, double z) => batch.Add(m, new BoxGeometry(d, h, w), x - off - d / 2, y, z,
                        new AddOptions { frame = frame });
                    Box(M(0x2a2420, 0.5), 0.035, 0.035, 1.9, 0.05, wy + 0.72, wz);
                    for (var k = 0; k < 14; k++)
                        Box(cloth, 0.05 + (k % 2) * 0.025, 1.5, 0.125, 0.03, wy - 0.04, wz - 0.78 + k * 0.12);
                }
            }
            // ---- per room: ceiling lights, rugs, and what the theme hangs on its longest wall -----------------
            var warm = G(0xf2dcae);
            var cool = G(0xdfe8ee);
            foreach (var room in rooms)
            {
                var th = ThemeOf(room);
                foreach (var a in room.areas)
                {
                    double w = a.maxX - a.minX;
                    double d = a.maxZ - a.minZ;
                    double cx = (a.minX + a.maxX) / 2;
                    double cz = (a.minZ + a.maxZ) / 2;
                    if (Math.Min(w, d) < 1.4)
                        continue;
                    double H = CeilingOver(interior, a);
                    if (th == "home")
                    {
                        CylinderGeometry Plate(double sides) => new CylinderGeometry(0.2, 0.23, 0.035, sides);
                        BufferGeometry Dome(double round, double rings) => new SphereGeometry(0.16, round, rings, 0, Math.PI * 2, Math.PI / 2).Scale(1, 0.55, 1);
                        Put(M(0xd8d2c6, 0.6), Plate(14), cx, H - 0.018, cz, 0, Plate(8));
                        Put(warm, Dome(12, 6), cx, H - 0.03, cz, 0, Dome(8, 2));
                        if (Js.Rx(@"living|bed|room", RegexOptions.IgnoreCase).Test(room.name) && !Js.Rx(@"bath", RegexOptions.IgnoreCase).Test(room.name) && Math.Min(w, d) >= 2.8)
                        {
                            // In front of the couch where there is one, so the coffee table stands on it; else mid-room.
                            var sofa = interior.furniture.Find(f => f.kind == "sofa" && f.pos.x > a.minX && f.pos.x < a.maxX && f.pos.z > a.minZ && f.pos.z < a.maxZ);
                            double turns = SharedInterior.QuarterTurns(sofa?.rotY ?? 0);
                            var side = sofa != null && turns % 2 == 1;
                            double rw = side ? Math.Min(1.8, w * 0.42) : Math.Min(2.6, w * 0.5);
                            double rd = side ? Math.Min(2.6, d * 0.5) : Math.Min(1.8, d * 0.42);
                            double Inside(double v, double lo, double hi, double size) => Math.Max(lo + size / 2 + 0.15, Math.Min(hi - size / 2 - 0.15, v));
                            double rx = sofa != null ? Inside(sofa.pos.x + new List<double> { 0, 1, 0, -1 }[(int)turns], a.minX, a.maxX, rw) : cx;
                            double rz = sofa != null ? Inside(sofa.pos.z + new List<double> { 1, 0, -1, 0 }[(int)turns], a.minZ, a.maxZ, rd) : cz;
                            double c = fabrics[(int)Math.Floor(Hs(cx, cz, 5) * fabrics.Count)];
                            Put(M(0xd9cfb8, 1), new BoxGeometry(rw, 0.012, rd), rx, 0.008, rz);
                            Put(M(c, 1), new BoxGeometry(rw - 0.22, 0.012, rd - 0.22), rx, 0.011, rz);
                            Put(M(0xd9cfb8, 1), new BoxGeometry(rw - 0.6, 0.012, rd - 0.6), rx, 0.014, rz);
                        }
                    }
                    else if (th == "bar")
                    {
                        // hanging lamps in two rows down the room
                        var along = w >= d;
                        double n = Math.Max(2, Js.Round((along ? w : d) / 3.6));
                        for (var i = 0; i < n; i++)
                        {
                            foreach (var row in new List<double> { -1, 1 })
                            {
                                double u = ((i + 0.5) / n - 0.5) * (along ? w : d);
                                double v = row * (along ? d : w) * 0.22;
                                double x = cx + (along ? u : v);
                                double z = cz + (along ? v : u);
                                Put(M(0x1c1814, 0.6), new CylinderGeometry(0.008, 0.008, 0.7, 5), x, H - 0.35, z);
                                Put(M(0x234a3c, 0.5), new CylinderGeometry(0.07, 0.24, 0.2, 14), x, H - 0.78, z);
                                Put(warm, new SphereGeometry(0.06, 10, 8), x, H - 0.84, z);
                            }
                        }
                    }
                    else
                    {
                        // strip lights in rows
                        var along = w >= d;
                        double n = Math.Max(1, Js.Round((along ? w : d) / 3.2));
                        double rows = Math.Max(1, Js.Round((along ? d : w) / 4));
                        for (var i = 0; i < n; i++)
                        {
                            for (var j = 0; j < rows; j++)
                            {
                                double u = ((i + 0.5) / n - 0.5) * (along ? w : d);
                                double v = ((j + 0.5) / rows - 0.5) * (along ? d : w);
                                double x = cx + (along ? u : v);
                                double z = cz + (along ? v : u);
                                double ry = along ? 0 : Math.PI / 2;
                                Put(M(0xc9ccd0, 0.5), new BoxGeometry(1.5, 0.05, 0.22), x, H - 0.025, z, ry);
                                Put(cool, new BoxGeometry(1.4, 0.03, 0.1), x, H - 0.06, z, ry);
                            }
                        }
                    }
                }
                var r = widest.Get(room);
                if (r == null)
                    continue;
                double mid = (r.a + r.b) / 2;
                double w2 = r.b - r.a;
                if (th == "bar")
                {
                    // a neon sign: a frame of tube with a wave through it
                    var pink = G(0xf06a9a);
                    var teal = G(0x58d6cf);
                    OnWall(M(0x15110f, 0.6), r, mid, 2.15, 1.9, 0.8, 0.03);
                    foreach (var (dy, ww, hh) in new List<(double, double, double)> { (0.33, 1.7, 0.04), (-0.33, 1.7, 0.04) })
                        OnWall(pink, r, mid, 2.15 + dy, ww, hh, 0.035, 0.03);
                    foreach (var e in new List<double> { -1, 1 })
                        OnWall(pink, r, mid + e * 0.85, 2.15, 0.04, 0.7, 0.035, 0.03);
                    for (var k = 0; k < 9; k++)
                        OnWall(teal, r, mid - 0.6 + k * 0.15, 2.15 + Math.Sin(k * 1.1) * 0.12, 0.13, 0.04, 0.035, 0.03);
                    // bottle shelves to one side
                    if (w2 > 6)
                    {
                        var bottles = new List<double> { 0x2f6a3a, 0x8a4a1c, 0xd8d2c0, 0x3a5a8a, 0x8a1f2a, 0xc79a3a };
                        double su = mid - Math.Min(3.2, w2 / 2 - 1.3);
                        foreach (var y in new List<double> { 1.35, 1.75, 2.15 })
                        {
                            OnWall(M(0x24150c), r, su, y, 1.8, 0.04, 0.2);
                            for (var k = 0; k < 9; k++)
                            {
                                double hgt = 0.2 + Hs(k, y, 1) * 0.1;
                                var p = At(r, su - 0.76 + k * 0.19, T(r) + 0.1);
                                double c = bottles[(int)Math.Floor(Hs(k, y, 2) * bottles.Count)];
                                Put(M(c, 0.3), new CylinderGeometry(0.032, 0.036, hgt, 8), p.x, y + 0.02 + hgt / 2, p.z);
                                Put(M(c, 0.3), new CylinderGeometry(0.012, 0.014, 0.08, 6), p.x, y + 0.06 + hgt, p.z);
                            }
                        }
                        // a dartboard and framed photos to the other
                        double du = mid + Math.Min(3.2, w2 / 2 - 1.3);
                        Disc(M(0x1a1512), r, du, 1.72, 0.27, 0.03);
                        Disc(M(0xd9cfb8), r, du, 1.72, 0.22, 0.034);
                        Disc(M(0x8a1f2a), r, du, 1.72, 0.15, 0.038);
                        Disc(M(0xd9cfb8), r, du, 1.72, 0.08, 0.042);
                        Disc(M(0x2f6a3a), r, du, 1.72, 0.03, 0.046);
                        foreach (var (k, dx) in new List<double> { 1.0, 1.6 }.Entries())
                        {
                            OnWall(M(0x24150c), r, du - dx - 0.6, 1.75 + k * 0.1, 0.42, 0.52, 0.03);
                            OnWall(M(k != 0 ? 0x8a7a5a : 0x5a6a7a, 1), r, du - dx - 0.6, 1.75 + k * 0.1, 0.34, 0.44, 0.035);
                        }
                    }
                }
                else if (th == "shop" || th == "laundry")
                {
                    // posters in a row, and a notice board
                    var cols = new List<double> { 0xc8433a, 0x2f6fa8, 0xe0b23a, 0x3a8a5a, 0xd8d2c4 };
                    double n = Math.Min(4, Math.Floor((w2 - 1) / 1.1));
                    double start = th == "laundry" ? r.a + 0.9 : mid - ((n - 1) * 1.1) / 2;
                    if (th == "shop")
                    {
                        // A wall without openings has framed pictures at its middle (`interiorClutter`): keep either side of them.
                        foreach (var (k, u) in (Js.Truthy(r.wall.openings?.Count) ? Js.From(n, (_, k2) => start + k2 * 1.1) : new List<double> { -1.6, 1.6, -2.7,
                            2.7 }.Filter(o => Math.Abs(o) + 0.4 < w2 / 2).Map(o => mid + o)).Entries())
                        {
                            double c = cols[(int)Math.Floor(Hs(mid, k, 1) * cols.Count)];
                            OnWall(M(0xf0ece2, 1), r, u, 1.75, 0.62, 0.86, 0.012);
                            OnWall(M(c, 1), r, u, 1.86, 0.52, 0.5, 0.016);
                            OnWall(M(0x2a2a2e, 1), r, u, 1.45, 0.44, 0.06, 0.016);
                        }
                    }
                    if (th == "laundry")
                    {
                        // dryers built into the wall, two high, with round glass doors
                        double count = Math.Min(14, Math.Floor((w2 - 2.4) / 0.82));
                        double u0 = mid - ((count - 1) * 0.82) / 2 + 0.6;
                        OnWall(M(0xc9ccd0, 0.45), r, u0 + ((count - 1) * 0.82) / 2, 1.2, count * 0.82 + 0.1, 1.9, 0.07);
                        for (var k = 0; k < count; k++)
                        {
                            foreach (var y in new List<double> { 0.78, 1.66 })
                            {
                                Disc(M(0x8f959c, 0.35), r, u0 + k * 0.82, y, 0.3, 0.03, 0.07);
                                Disc(M(0x16202a, 0.15), r, u0 + k * 0.82, y, 0.23, 0.034, 0.07);
                                OnWall(M(0x2a2a2e), r, u0 + k * 0.82, y + 0.39, 0.5, 0.07, 0.02, 0.07);
                            }
                        }
                        // a cork board with notices
                        OnWall(M(0x9a7448, 1), r, r.a + 0.75, 1.6, 0.9, 0.65, 0.025);
                        for (var k = 0; k < 5; k++)
                            OnWall(M(cols[k], 1), r, r.a + 0.45 + (k % 3) * 0.28, 1.45 + Math.Floor((double)k / 3) * 0.3, 0.2, 0.24, 0.03);
                    }
                }
            }
            batch.FlushRoom(root, false, BUILT_UP, hung, onWall);
        }
    }

    public sealed class P
    {
        public double x;
        public double z;
        public double ry;
    }

    public sealed class RoomDressThing
    {
        public Sim.Wall wall;
        public double a;
        public double b;
        public double len;
        public double side;
    }

    public sealed class RoomDressPrm
    {
        public double? w;
        public bool? open;
        public List<(double, double)> windows;
    }

}
