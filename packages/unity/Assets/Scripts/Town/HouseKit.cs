using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WorldTex;

namespace PaidLeave.Town
{
    /// Everything a house needs from the pass that owns the shared lights, glass and batches.
    public sealed class HouseCtx
    {
        public Batch solid;
        public Batch glows;
        public Table<Material> glass;
        public Material blind;
        public List<Material> curtains;
        public Bulb bulb;
        public HouseKitGlow glow;
        public HouseCtx() { }
        public HouseCtx Copy() => (HouseCtx)MemberwiseClone();
    }

    public sealed class HouseSpec
    {
        public double x;
        public double y;
        public double z;
        public double w;
        public double d;
        public List<(double, double, double, bool)> windows;
        /// Where the house really is, for its random looks when it is built at the origin and turned after.
        public XZ seed;
        /// `nice`: the matching HOA look (one beige, white trim). `rough`: faded paint, no shutters.
        public string look;
        /// A house you can walk into: its siding and footing are hollow shells with a hole for the front
        /// door (the inside walls and the hinged door come from the level, see `openUp`).
        public bool? open;
    }

    public static partial class HouseKit
    {
        /// The top of anything laid outside a front door: where feet are.
        internal static readonly double FLOOR = 0.012;
        internal static double Hash(double a, double b, double c = 0)
        {
            double s = V8.Sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
            return s - Math.Floor(s);
        }
        internal static T Pick<T>(List<T> a, double n) => a[(int)(Math.Floor(n * a.Count) % a.Count)];
        internal static readonly List<double> SIDING = new List<double> { 0x6a8fc8, 0xd8c070, 0x7fa87a, 0xc8705a, 0xe0b040, 0x8f86c4, 0xcfcfc4, 0xb89868, 0x5ea0a0 };
        internal static readonly List<double> ROOFS = new List<double> { 0x5a5f78, 0x8a4636, 0x3f6a4c, 0x6e4c34, 0x5e5e68, 0x3c4a66 };
        internal static readonly List<double> TRIM = new List<double> { 0xf2efe6, 0xf2efe6, 0xe6dcc0, 0x3a3a44 };
        internal static readonly List<double> DOORS = new List<double> { 0xb02a2a, 0x1f6a6a, 0xd9a02a, 0x25407a, 0x6a3a22, 0x4f7a3a };
        internal static readonly List<double> SHUTTERS = new List<double> { 0x2c4a3c, 0x25365a, 0x4a2a22, 0x2a2a30 };
        /// Half way to grey: sun-faded paint.
        internal static double Fade(double hex)
        {
            var c = new Color(hex).Lerp(new Color(0x8a8780), 0.5);
            return c.GetHex();
        }
        internal static Vector3 V(double x, double y, double z) => new Vector3(x, y, z);
        /// Builds one house's exterior into the batches: footing, lap siding, a peaked shingled roof with eaves,
        /// rakes, ridge cap and gutters (side-gabled or front-gabled), framed windows with sills and shutters,
        /// a framed front door, porch with posts, rails and steps, a chimney, house number and porch light.
        /// Local space: the front (+x) wall faces the street, the door is 1 m toward -z of centre.
        public static void AddHouse(HouseCtx ctx, HouseSpec s)
        {
            var B = ctx.solid;
            var f0 = new BatchFrame { x = s.x, y = s.y, z = s.z, ry = 0 };
            double hx = s.w / 2;
            double hz = s.d / 2;
            double H = 3.4;
            double sx = s.seed?.x ?? s.x;
            double sz = s.seed?.z ?? s.z;
            double R(double k) => Hash(sx, sz, k);
            var nice = s.look == "nice";
            var rough = s.look == "rough";
            double trimHex = nice ? 0xf2efe6 : Pick(TRIM, R(3));
            double sidingHex = nice ? 0xd6c6a2 : rough ? Fade(Pick(SIDING, R(1))) : Pick(SIDING, R(1));
            var siding = Toon(sidingHex, new ToonOpts { map = SidingTex() });
            var roof = Toon(nice ? 0x5e5e68 : rough ? Fade(Pick(ROOFS, R(2))) : Pick(ROOFS, R(2)), new ToonOpts { map = ShingleTex() });
            var trim = Toon(trimHex);
            var dark = Toon(0x2a2622);
            var stone = Toon(0x7d7a74);
            var wood = Toon(0x6a5a48);
            var brick = Toon(0x9a4f3c);
            double doorHex = nice ? 0x6a3a22 : Pick(DOORS, R(4));
            MeshToonMaterial shutterMat = nice ? Toon(SHUTTERS[0]) : !rough && R(5) < 0.65 ? Toon(Pick(SHUTTERS, R(6))) : null;
            void Mb(Material m, double w, double h, double d, double x, double y, double z, BatchFrame fr = null)
            {
                fr ??= f0;
                B.Mbox(m, w, h, d, x, y, z, fr);
            }
            void Quad(Material m, Vector3 a, Vector3 b, Vector3 c, Vector3 d, Vector3 @out) => B.Add(m, QuadGeo(a, b, c, d, @out), 0, 0, 0, new AddOptions { frame = f0 });
            // --- Walls on a stone footing, corner boards -------------------------------------------------
            double doorZ = -1;
            if (s.open == true)
            {
                // Thin walls (inside them stand the level's own walls) with a doorway 1 m wide.
                double t0 = 0.1;
                void Shell(Material m, double @out, double y0, double y1, double th)
                {
                    double ex = s.w / 2 + @out;
                    double ez = s.d / 2 + @out;
                    double h = y1 - y0;
                    double y = (y0 + y1) / 2;
                    Mb(m, th, h, 2 * ez, -ex + th / 2, y, 0);
                    Mb(m, 2 * ex - 2 * th, h, th, 0, y, -ez + th / 2);
                    Mb(m, 2 * ex - 2 * th, h, th, 0, y, ez - th / 2);
                    // The front, either side of the door and over it.
                    double fx = ex - th / 2;
                    double d0 = doorZ - 0.5;
                    double d1 = doorZ + 0.5;
                    Mb(m, th, h, d0 + ez, fx, y, (-ez + d0) / 2);
                    Mb(m, th, h, ez - d1, fx, y, (d1 + ez) / 2);
                    if (y1 > 2.1)
                    {
                        double lintel = Math.Max(2.1, y0);
                        var over = MetreBox(th, y1 - lintel, d1 - d0);
                        // Its boards line up with those either side of the door.
                        var uv = over.GetAttribute("uv");
                        for (var i = 0; i < uv.count; i++)
                            uv.SetXY(i, uv.GetX(i) + d1, uv.GetY(i) + lintel - y0);
                        B.Add(m, over, fx, (y1 + lintel) / 2, doorZ, new AddOptions { frame = f0 });
                    }
                }
                Shell(stone, 0.1, 0, 0.42, 0.22);
                Shell(siding, 0, 0.42, H, t0);
                // The threshold: a low step in the doorway, flush with the floor inside.
                Mb(stone, 0.3, 0.03, 1.0, s.w / 2, 0.015, doorZ);
            }
            else
            {
                Mb(stone, s.w + 0.2, 0.42, s.d + 0.2, 0, 0.21, 0);
                Mb(siding, s.w, H, s.d, 0, H / 2, 0);
            }
            foreach (var sx2 in new List<double> { -1, 1 })
            {
                foreach (var sz2 in new List<double> { -1, 1 })
                    Mb(trim, 0.13, H, 0.13, sx2 * (hx - 0.02), H / 2, sz2 * (hz - 0.02));
            }
            // --- Roof: two slabs meeting at the ridge, pitched outward, eaves and rakes overhang ----------
            var frontGable = R(7) < 0.4;
            double L = frontGable ? s.w : s.d;
            double S = frontGable ? s.d : s.w;
            double rise = S * 0.3;
            double tan = rise / (S / 2);
            double La = L / 2 + 0.4;
            double Pe = S / 2 + 0.55;
            double yr = H + rise;
            double ye = yr - Pe * tan;
            double t = 0.13;
            // Ridge-axis a, span-axis p and height y, mapped to house space.
            Vector3 P(double a, double p, double y) => (frontGable ? V(a, y, p) : V(p, y, a));
            foreach (var sg in new List<double> { -1, 1 })
            {
                var R0 = P(-La, 0, yr);
                var R1 = P(La, 0, yr);
                var E1 = P(La, sg * Pe, ye);
                var E0 = P(-La, sg * Pe, ye);
                Vector3 Dn(Vector3 v) => v.Clone().SetY(v.y - t);
                Quad(roof, R0, R1, E1, E0, P(0, 0, 1));
                Quad(dark, Dn(R0), Dn(R1), Dn(E1), Dn(E0), V(0, -1, 0));
                Quad(trim, E0, E1, Dn(E1), Dn(E0), P(0, sg, 0));
                foreach (var e in new List<double> { -1, 1 })
                    Quad(trim, P(e * La, 0, yr), P(e * La, sg * Pe, ye), P(e * La, sg * Pe, ye - t), P(e * La, 0, yr - t), P(e, 0, 0));
                // Gutter along the eave, and a downspout on the front corner.
                double gl = La * 2;
                B.Add(trim, frontGable ? new BoxGeometry(gl, 0.09, 0.1) : new BoxGeometry(0.1, 0.09, gl), 0, 0, 0,
                    new AddOptions { frame = Js.With(f0.Copy(), it => { it.y = s.y + ye - t - 0.04; it.x = s.x + (frontGable ? 0 : sg * (Pe + 0.04)); it.z = s.z + (frontGable ? sg * (Pe + 0.04) : 0); }) });
            }
            // Ridge cap and the gable ends (siding triangles under the rakes).
            var ridge = new BoxGeometry(0.2, 0.2, La * 2 + 0.06).RotateZ(Math.PI / 4);
            if (frontGable)
                ridge.RotateY(Math.PI / 2);
            B.Add(dark, ridge, 0, yr, 0, new AddOptions { frame = f0 });
            foreach (var e in new List<double> { -1, 1 })
                B.Add(siding, TriGeo(P(e * (L / 2), -S / 2, H), P(e * (L / 2), S / 2, H), P(e * (L / 2), 0, yr - t), P(e, 0, 0), P(0, 1, 0)), 0, 0, 0, new AddOptions { frame = f0 });
            // Downspout at the front corner of the eave wall.
            double dsx = frontGable ? hx - 0.2 : hx + 0.06;
            double dsz = frontGable ? hz + 0.06 : hz - 0.2;
            double gy = ye - t - 0.04;
            Mb(trim, 0.07, gy - 0.3, 0.07, dsx, (gy + 0.3) / 2, dsz);
            if (frontGable)
                Mb(trim, 0.07, 0.07, 0.6, dsx, gy, hz + 0.25);
            else
                Mb(trim, 0.6, 0.07, 0.07, hx + 0.25, gy, dsz);
            // --- Chimney through the back slope ----------------------------------------------------------
            if (R(8) < 0.45)
            {
                double a0 = (R(9) < 0.5 ? -1 : 1) * (L / 2 - 1.1);
                double p0 = -S / 4;
                double @base = yr - Math.Abs(p0) * tan - 0.9;
                var c = P(a0, p0, 0);
                Mb(brick, 0.8, yr + 0.75 - @base, 0.8, c.x, (@base + yr + 0.75) / 2, c.z);
                Mb(stone, 1.0, 0.12, 1.0, c.x, yr + 0.8, c.z);
                Mb(dark, 0.3, 0.2, 0.3, c.x, yr + 0.96, c.z);
            }
            // --- Windows ---------------------------------------------------------------------------------
            BatchFrame WallFrame(string face) => face == "front" ? new BatchFrame { x = s.x + hx, y = s.y, z = s.z,
                ry = 0 } : face == "back" ? new BatchFrame { x = s.x - hx, y = s.y, z = s.z, ry = Math.PI } : face == "right" ? new BatchFrame { x = s.x, y = s.y, z = s.z + hz,
                ry = -Math.PI / 2 } : new BatchFrame { x = s.x, y = s.y, z = s.z - hz, ry = Math.PI / 2 };
            void Win(BatchFrame fr, double wz, double wy, string kind, bool shutters, double k)
            {
                double ww = 1.1;
                double wh = 1.2;
                var pane = ctx.glass[kind];
                B.Add(pane, new PlaneGeometry(ww, wh), 0.02, wy, wz, new AddOptions { frame = fr, ry = Math.PI / 2 });
                // Moved out by a hair so the pane never z-fights the wall.
                foreach (var sz2 in new List<double> { -1, 1 })
                    Mb(trim, 0.07, wh + 0.16, 0.08, 0.035, wy, wz + sz2 * (ww / 2 + 0.04), fr);
                Mb(trim, 0.07, 0.08, ww + 0.16, 0.035, wy + wh / 2 + 0.04, wz, fr);
                Mb(trim, 0.16, 0.06, ww + 0.34, 0.08, wy - wh / 2 - 0.05, wz, fr);
                Mb(trim, 0.1, 0.05, ww + 0.34, 0.05, wy + wh / 2 + 0.11, wz, fr);
                Mb(trim, 0.03, wh, 0.04, 0.03, wy, wz, fr);
                Mb(trim, 0.03, 0.04, ww, 0.03, wy, wz, fr);
                if (shutters && shutterMat != null)
                {
                    foreach (var sz2 in new List<double> { -1, 1 })
                    {
                        double zc = wz + sz2 * (ww / 2 + 0.34);
                        Mb(shutterMat, 0.05, wh + 0.1, 0.3, 0.03, wy, zc, fr);
                        for (int i = -2; i <= 2; i++)
                            Mb(dark, 0.02, 0.025, 0.24, 0.06, wy + i * 0.2, zc, fr);
                    }
                }
                // Blind part-way down, or curtains drawn to the sides.
                double dressing = Hash(sx, sz, k + 9);
                if (dressing < 0.35)
                {
                    double drop = 0.35 + Hash(sz, sx, k) * 0.5;
                    B.Add(ctx.blind, new PlaneGeometry(ww - 0.02, drop), 0.03, wy + wh / 2 - drop / 2, wz, new AddOptions { frame = fr, ry = Math.PI / 2 });
                }
                else if (dressing < 0.7)
                {
                    var cm = Pick(ctx.curtains, Hash(k, sx));
                    foreach (var sz2 in new List<double> { -1, 1 })
                        Mb(cm, 0.03, wh - 0.1, 0.3, 0.03, wy, wz + sz2 * (ww / 2 - 0.17), fr);
                }
            }
            string KindOf(double n) => (n < 0.2 ? "tv" : n < 0.45 ? "warm" : "dark");
            var front = WallFrame("front");
            var wins = s.windows.Map(a_ =>
                {
                    var (wz, wy, c, flick) = a_;
                    return (new Win {
                        // Its frame clear of the door's.
                        wz = wz < doorZ ? Math.Min(wz, doorZ - 1.45) : Math.Max(wz, doorZ + 1.45), wy = wy, own = true, kind = (c == 0 ? "dark" : flick ? "tv" : "warm") });
            });
            foreach (var wz in new List<double> { -2.9, 3.0 })
            {
                if (!wins.Some(w => Math.Abs(w.wz - wz) < 1.4))
                    wins.Push(new Win { wz = wz, wy = 1.9, own = false, kind = KindOf(Hash(sx, sz, wins.Count + 1)) });
            }
            wins.ForEach((w, i) => Win(front, w.wz, w.wy + 0.1, w.kind, Math.Abs(w.wz - doorZ) > 2.2, i + 1));
            foreach (var face in new List<string> { "back", "left", "right" })
            {
                double len = face == "back" ? s.d : s.w;
                for (var i = 0; i < 2; i++)
                    Win(WallFrame(face), (i - 0.5) * (len * 0.5), 2.0, KindOf(Hash(sx + i, sz, face.Length)), false, 20 + i);
            }
            // A small lit window in a front gable.
            if (frontGable)
            {
                double ww = 0.7;
                B.Add(ctx.glass[KindOf(R(30))], new PlaneGeometry(ww, 0.6), 0.02, H + 0.9, 0, new AddOptions { frame = front, ry = Math.PI / 2 });
                Mb(trim, 0.06, 0.7, 0.08, 0.03, H + 0.9, ww / 2 + 0.04, front);
                Mb(trim, 0.06, 0.7, 0.08, 0.03, H + 0.9, -ww / 2 - 0.04, front);
                Mb(trim, 0.06, 0.08, ww + 0.2, 0.03, H + 0.9 + 0.34, 0, front);
                Mb(trim, 0.1, 0.06, ww + 0.28, 0.05, H + 0.9 - 0.34, 0, front);
            }
            // --- Front door, house number, porch light ---------------------------------------------------
            var doorMat = Toon(doorHex);
            var doorDark = Toon(new Color(doorHex).MultiplyScalar(0.7).GetHex());
            Mb(trim, 0.09, 2.3, 0.1, 0.045, 1.15, doorZ - 0.58, front);
            Mb(trim, 0.09, 2.3, 0.1, 0.045, 1.15, doorZ + 0.58, front);
            Mb(trim, 0.09, 0.12, 1.3, 0.045, 2.34, doorZ, front);
            // An open house's door is the level's hinged one (it swings); a shut house has it painted on.
            if (s.open != true)
            {
                Mb(doorMat, 0.07, 2.1, 1.02, 0.03, 1.05, doorZ, front);
                foreach (var py in new List<double> { 0.6, 1.5 })
                {
                    foreach (var pz in new List<double> { -0.22, 0.22 })
                        Mb(doorDark, 0.03, py < 1 ? 0.55 : 0.7, 0.3, 0.07, py + 0.1, doorZ + pz, front);
                }
                Mb(Toon(0xd2a64a), 0.08, 0.07, 0.07, 0.09, 1.05, doorZ + 0.38, front);
            }
            Mb(Toon(0xd2a64a), 0.03, 0.1, 0.26, 0.05, 2.5, doorZ, front);
            // Porch light over the door: on, flickering, or dead; its glow spills on the wall and step.
            double state = Hash(sx, sz, 77);
            Material bulb = state < 0.55 ? ctx.bulb.on : state < 0.75 ? ctx.bulb.flick : ctx.bulb.off;
            Mb(dark, 0.16, 0.06, 0.1, 0.08, 2.55, doorZ - 0.0, front);
            B.Add(bulb, new BoxGeometry(0.1, 0.14, 0.1), 0.1, 2.44, doorZ, new AddOptions { frame = front });
            if (bulb != ctx.bulb.off)
            {
                Material gm = bulb == ctx.bulb.on ? ctx.glow.on : ctx.glow.flick;
                ctx.glows.Add(gm, new PlaneGeometry(2.8, 2.8), 0.04, 2.2, doorZ, new AddOptions { frame = front, ry = Math.PI / 2 });
                ctx.glows.Add(gm, new PlaneGeometry(4.2, 3.4), 1.9, 0.03, doorZ, new AddOptions { frame = front, rx = -Math.PI / 2 });
            }
            // --- Porch: deck, posts, rails and a shed roof over the door -----------------------------
            if (R(11) < 0.85)
            {
                double pw = 2.9;
                double pd = 1.3;
                // (Level with the ground: people walk across it, and at 20 cm up they waded through the boards.)
                double deckH = FLOOR;
                Mb(wood, pd, 0.1, pw, pd / 2, deckH - 0.05, doorZ, front);
                void Post(double pz) => Mb(trim, 0.13, 2.65, 0.13, pd - 0.12, deckH + 1.325, doorZ + pz, front);
                Post(-(pw / 2 - 0.1));
                Post(pw / 2 - 0.1);
                // Shed roof, sloping down away from the wall.
                B.Add(roof, new BoxGeometry(pd + 0.5, 0.1, pw + 0.4), (pd + 0.5) / 2 - 0.2, deckH + 2.768, doorZ, new AddOptions { frame = front, rz = -0.1 });
                // Rails: both sides and either side of the way in.
                var rails = new List<(double, double, double, double)> { (pd / 2, doorZ - (pw / 2 - 0.05), pd, 1), (pd / 2, doorZ + (pw / 2 - 0.05), pd, 1),
                    (pd - 0.05, doorZ - (pw / 2 + 0.6) / 2, pw / 2 - 0.7, 0), (pd - 0.05, doorZ + (pw / 2 + 0.6) / 2, pw / 2 - 0.7, 0) };
                foreach (var (cx, cz, len, ax) in rails)
                {
                    double n = Math.Max(2, Js.Round(len / 0.2));
                    for (var i = 0; i <= n; i++)
                    {
                        double q = -len / 2 + (len * i) / n;
                        if (ax != 0)
                            Mb(trim, 0.04, 0.7, 0.04, cx + q, deckH + 0.35, cz, front);
                        else
                            Mb(trim, 0.04, 0.7, 0.04, cx, deckH + 0.35, cz + q, front);
                    }
                    if (ax != 0)
                    {
                        Mb(trim, len, 0.07, 0.07, cx, deckH + 0.74, cz, front);
                        Mb(trim, len, 0.05, 0.05, cx, deckH + 0.12, cz, front);
                    }
                    else
                    {
                        Mb(trim, 0.07, 0.07, len, cx, deckH + 0.74, cz, front);
                        Mb(trim, 0.05, 0.05, len, cx, deckH + 0.12, cz, front);
                    }
                }
            }
            else
            {
                // No porch: a stoop.
                Mb(stone, 0.8, 0.14, 1.5, 0.4, FLOOR - 0.07, doorZ, front);
            }
            // Flagstone path out to the yard.
            B.Add(Toon(0xcfcac0, new ToonOpts { map = SlabTex() }), MetreBox(2.6, 0.04, 1.1), 3.0, FLOOR - 0.02, doorZ, new AddOptions { frame = front });
        }
    }

    public sealed class Bulb
    {
        public Material on;
        public Material flick;
        public Material off;
    }

    public sealed class HouseKitGlow
    {
        public Material on;
        public Material flick;
    }

    public sealed class Win
    {
        // Its frame clear of the door's.
        public double wz;
        public double wy;
        public bool own;
        public string kind;
    }

}
