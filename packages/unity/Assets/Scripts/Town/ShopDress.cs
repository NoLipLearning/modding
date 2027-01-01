using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Style;

namespace PaidLeave.Town
{
    public static partial class ShopDress
    {
        internal static readonly Table<double> OUT = new Table<double> { ["e"] = 0, ["n"] = -Math.PI / 2, ["w"] = Math.PI, ["s"] = Math.PI / 2 };
        internal static readonly List<string> SIDES = new List<string> { "n", "s", "e", "w" };
        internal static Color Shade(Color hex, double k)
        {
            var c = hex.Clone();
            // Toward black under 1, toward white over 1.
            return k <= 1 ? c.MultiplyScalar(k) : c.Lerp(new Color(0xffffff), k - 1);
        }
        /// The middle of one wall of `bd`, turned so local +x points out of it and z runs along it.
        public static BatchFrame WallFrame(Building bd, string side)
        {
            var a = bd.area;
            return new BatchFrame { x = side == "e" ? a.maxX : side == "w" ? a.minX : (a.minX + a.maxX) / 2, y = 0,
                z = side == "n" ? a.maxZ : side == "s" ? a.minZ : (a.minZ + a.maxZ) / 2, ry = OUT[side] };
        }
        /// Local z on that wall for a world position along it (x for n/s walls, z for e/w).
        public static double AlongWall(BatchFrame f, double p, string side) => side == "n" || side == "s" ? Math.Sin(f.ry) * (p - f.x) : Math.Cos(f.ry) * (p - f.z);
        /// A box on a front wall that is only its outer face from afar: a window bar, a tooth of the cornice.
        internal static void Thin(Batch b, Material mat, double d, double h, double w, double x, double y, double z, BatchFrame f)
        {
            var far = new PlaneGeometry(w, h).RotateY(Math.PI / 2).Translate(d / 2, 0, 0);
            b.Add(mat, new BoxGeometry(d, h, w), x, y, z, new AddOptions { frame = f, far = far });
        }
        /// A window's surround, crossbars and sill, over glass that is already there (or `pane`, when given).
        public static void WindowFrame(Batch b, BatchFrame f, double z, double y, double w, double h, Material frame, Material pane = null, bool bars = true)
        {
            if (pane != null)
                b.Box(pane, 0.08, h, w, 0.04, y, z, f);
            double t = 0.1;
            // From afar the four sides are one plate behind the pane (where the pane is known).
            if (pane != null)
            {
                var plate = new BoxGeometry(0.06, h + t * 2, w + t * 2).Translate(-0.05, 0, 0);
                b.Add(frame, new BoxGeometry(0.14, t, w), 0.05, y + h / 2 + t / 2, z, new AddOptions { frame = f, far = plate.Translate(0, -h / 2 - t / 2, 0) });
            }
            foreach (var s in new List<double> { -1, 1 })
            {
                b.Box(frame, 0.14, h + t * 2, t, 0.05, y, z + s * (w / 2 + t / 2), f, 0, pane != null);
                if (s < 0 || pane == null)
                    b.Box(frame, 0.14, t, w, 0.05, y + s * (h / 2 + t / 2), z, f, 0, pane != null);
            }
            if (bars)
            {
                Thin(b, frame, 0.05, h, 0.05, 0.085, y, z, f);
                Thin(b, frame, 0.05, 0.05, w, 0.085, y + h * 0.12, z, f);
            }
            b.Box(frame, 0.24, 0.09, w + t * 2 + 0.16, 0.1, y - h / 2 - t - 0.045, z, f);
        }
        /// What the houses had and the shops did not: corner stones, a cornice with teeth, a few bricks showing
        /// through the paint, and something on the side and back walls (windows, a back door, a drainpipe, a vent).
        /// Everything is one plain colour, so it joins the town's shared piles and costs no extra draw.
        public static void DressShop(Batch b, Level level, Building bd, List<(double, double, double, double)> frontBusy)
        {
            var a = bd.area;
            var wall = new Color(bd.wall);
            var trimHex = new Color(bd.trim ?? 0x3a2e2a);
            var trim = Toon(trimHex.GetHex());
            var cap = Toon(Shade(trimHex, 1.35).GetHex());
            var stone = Toon(Shade(wall, 1.45).GetHex());
            var bricks = new List<MeshToonMaterial> { Toon(Shade(wall, 0.72).GetHex()), Toon(Shade(wall, 1.22).GetHex()) };
            var cream = Toon(0xf2efe6);
            var steel = Toon(0x8f949c);
            var footing = Toon(0x3a3634);
            var glass = ToonUnique(new ToonOpts { color = 0x1c2630, raw = true });
            var doorMat = Toon(Shade(trimHex, 0.8).GetHex());
            // Its own dice, from where it stands: the shared ones decide which windows are lit.
            double n = Math.Abs(Js.Round(a.minX * 131 + a.minZ * 977)) + 7;
            double Rand()
            {
                n = (n * 1103515245 + 12345) % 2147483648;
                return n / 2147483648;
            }
            var quoins = ((Js.Int(Js.Round(a.minX + a.minZ)) & 1)) == 0;
            double h = bd.h;
            double floors = bd.floors ?? 1;
            double top = h - 0.3;
            foreach (var side in SIDES)
            {
                var isFront = side == bd.facing;
                if (isFront && frontBusy == null)
                    continue;
                var isBack = !isFront && (side == "n" || side == "s") == (bd.facing == "n" || bd.facing == "s");
                var f = WallFrame(bd, side);
                var onX = side == "n" || side == "s";
                double half = (onX ? a.maxX - a.minX : a.maxZ - a.minZ) / 2;
                double at = onX ? f.z : f.x;
                // A neighbour built against this wall hides it, up to its own roof.
                var hidden = (level.buildings ?? new List<Building>()).Some(o =>
                    {
                        if (o == bd || o.h < h - 2.5)
                            return false;
                        double near = new Table<double> { ["n"] = o.area.minZ, ["s"] = o.area.maxZ, ["e"] = o.area.minX, ["w"] = o.area.maxX }[side];
                        if (Math.Abs(near - at) > 1.2)
                            return false;
                        var (lo, hi) = onX ? new List<double> { o.area.minX, o.area.maxX } : new List<double> { o.area.minZ, o.area.maxZ };
                        double mid = onX ? f.x : f.z;
                        return Math.Min(hi, mid + half) - Math.Max(lo, mid - half) > half;
                });
                List<(double, double, double, double)> busy = isFront ? new List<(double, double, double, double)>(frontBusy) : new List<(double, double, double, double)>();
                foreach (var w in level.interior?.walls ?? new List<Sim.Wall>())
                {
                    var wx = Math.Abs(w.from.z - w.to.z) < 0.01;
                    if (wx != onX || Math.Abs((onX ? w.from.z : w.from.x) - at) > 0.4)
                        continue;
                    double len = Js.Hypot(w.to.x - w.from.x, w.to.z - w.from.z);
                    foreach (var o in w.openings ?? new List<Opening>())
                    {
                        double P(double d) => onX ? w.from.x + ((w.to.x - w.from.x) / len) * d : w.from.z + ((w.to.z - w.from.z) / len) * d;
                        double z0 = AlongWall(f, P(o.at), side);
                        double z1 = AlongWall(f, P(o.at + o.width), side);
                        if (Math.Max(z0, z1) < -half || Math.Min(z0, z1) > half)
                            continue;
                        double sill = o.kind == "window" ? (o.sill ?? 0.7) : 0;
                        busy.Push((Math.Min(z0, z1), Math.Max(z0, z1), sill, o.top ?? 2.4));
                    }
                }
                foreach (var t in bd.notes ?? new List<BuildingNotes>())
                {
                    if ((t.side ?? bd.facing) == side)
                    {
                        double z = AlongWall(f, t.at, side);
                        busy.Push((z - t.w / 2, z + t.w / 2, t.y - t.h / 2, t.y + t.h / 2));
                    }
                }
                bool Free(double z, double y, double w, double t, double gap = 0.2) => !busy.Some(a_ =>
                    {
                        var (l, r, lo, hi) = a_;
                        return z + w / 2 + gap > l && z - w / 2 - gap < r && y + t / 2 + gap > lo && y - t / 2 - gap < hi;
                });
                // The cap on the parapet, and the teeth under the roof band.
                b.Box(cap, 0.34, 0.1, half * 2 + 0.34, 0.04, h + 0.84, 0, f);
                if (hidden)
                    continue;
                b.Box(cap, 0.14, 0.09, half * 2 + 0.2, 0.05, h - 0.33, 0, f);
                double teeth = Math.Floor((half * 2) / 0.8);
                for (var i = 0; i < teeth; i++)
                {
                    double z = -half + ((i + 0.5) * half * 2) / teeth;
                    if (Free(z, h - 0.46, 0.22, 0.18, 0.05))
                        Thin(b, trim, 0.12, 0.18, 0.22, 0.05, h - 0.46, z, f);
                }
                // Corner stones, or a plain post.
                foreach (var s in new List<double> { -1, 1 })
                {
                    if (!quoins)
                    {
                        if (Free(s * (half - 0.16), h / 2, 0.36, h, 0))
                            b.Box(stone, 0.08, top, 0.36, 0.03, top / 2, s * (half - 0.16), f);
                        continue;
                    }
                    for (double i = 0, y = 0.7; y < top - 0.2; i++, y += 0.46)
                    {
                        // Long on one wall where it is short on the next, as stones are laid round a corner.
                        double w = (i + (onX ? 0 : 1)) % 2 != 0 ? 0.34 : 0.58;
                        double z = s * (half + 0.03 - w / 2);
                        if (Free(z, y, w, 0.38, 0))
                            b.Box(stone, 0.08, 0.38, w, 0.03, y, z, f);
                    }
                }
                // A walk-in shop's footing, broken at its doors (a solid one has its own).
                if (bd.hollow == true)
                {
                    double z = -half;
                    var doors = busy.Filter(o => o.Item3 < 0.4).Sorted((p, q) => p.Item1 - q.Item1);
                    foreach (var (l, r, _, _) in new List<(double, double, double, double)>(doors) { (half, half, 0, 0) })
                    {
                        if (l - z > 0.1)
                            b.Box(footing, 0.08, 0.44, l - z, 0.02, 0.22, (l + z) / 2, f);
                        z = Math.Max(z, r);
                    }
                }
                if (!isFront && !Js.Truthy(bd.rooms))
                {
                    if (isBack && half > 1.8)
                    {
                        double z = -half * 0.45;
                        if (Free(z, 1.1, 1, 2.2, 0.3))
                        {
                            b.Box(doorMat, 0.08, 2.1, 0.95, 0.04, 1.05, z, f);
                            b.Box(cream, 0.12, 0.1, 1.15, 0.06, 2.15, z, f);
                            foreach (var s in new List<double> { -1, 1 })
                                b.Box(cream, 0.12, 2.2, 0.1, 0.06, 1.1, z + s * 0.525, f);
                            b.Box(steel, 0.1, 0.05, 0.16, 0.12, 1.02, z + 0.32, f, 0, true);
                            b.Box(trim, 0.7, 0.07, 1.5, 0.35, 2.5, z, f);
                            busy.Push((z - 0.75, z + 0.75, 0, 2.6));
                        }
                    }
                    double fh = h / floors;
                    double count = Math.Floor((half * 2 - 1.4) / 3.1);
                    for (var fl = 0; fl < floors; fl++)
                    {
                        for (var i = 0; i < count; i++)
                        {
                            double z = (i - (count - 1) / 2) * 3.1;
                            double y = fl != 0 ? fl * fh + Math.Min(2.1, fh - 1.1) : Math.Min(1.85, fh - 1.3);
                            if (Rand() < 0.2 || y + 0.75 > top || !Free(z, y, 1.3, 1.3))
                                continue;
                            WindowFrame(b, f, z, y, 1.1, 1.1, cream, glass);
                            busy.Push((z - 0.75, z + 0.75, y - 0.75, y + 0.75));
                        }
                    }
                    // A drainpipe from the roof, and a vent with its louvres.
                    double dz = half - 0.95;
                    if (Free(dz, h / 2, 0.14, h, 0.1))
                    {
                        b.Box(steel, 0.12, h - 0.5, 0.12, 0.1, (h - 0.5) / 2, dz, f);
                        foreach (var y in new List<double> { 0.8, h * 0.5, h - 0.9 })
                            b.Box(steel, 0.08, 0.06, 0.22, 0.07, y, dz, f, 0, true);
                        b.Box(steel, 0.26, 0.12, 0.12, 0.2, 0.1, dz, f);
                        busy.Push((dz - 0.2, dz + 0.2, 0, h));
                    }
                    double vz = -half + 1.5;
                    if (Free(vz, h - 1.0, 0.7, 0.45, 0.1) && half > 2.5)
                    {
                        b.Box(steel, 0.1, 0.45, 0.7, 0.05, h - 1.0, vz, f);
                        for (var i = 0; i < 3; i++)
                            b.Box(footing, 0.04, 0.05, 0.56, 0.1, h - 1.13 + i * 0.13, vz, f, 0, true);
                        busy.Push((vz - 0.4, vz + 0.4, h - 1.3, h - 0.7));
                    }
                }
                // Bricks showing through, in little staggered groups.
                double groups = Js.Round((half * 2 * h) / 6);
                for (var i = 0; i < groups; i++)
                {
                    double z = (Rand() - 0.5) * (half * 2 - 2.4);
                    double y = 0.75 + Rand() * (h - 2.0);
                    var mat = bricks[Rand() < 0.65 ? 0 : 1];
                    if (!Free(z, y, 1.0, 0.5, 0.1))
                        continue;
                    List<List<double>> rows = Rand() < 0.5 ? new List<List<double>> { new List<double> { -0.22, 0.24 },
                        new List<double> { 0 } } : new List<List<double>> { new List<double> { 0 }, new List<double> { -0.24, 0.23 }, new List<double> { 0.02 } };
                    rows.ForEach((row, k) =>
                        {
                            foreach (var o in row)
                                b.Add(mat, new PlaneGeometry(0.42, 0.14), 0.012, y + (k - 0.5) * 0.18, z + o, new AddOptions { frame = f, ry = Math.PI / 2 });
                    });
                }
            }
        }
    }
}
