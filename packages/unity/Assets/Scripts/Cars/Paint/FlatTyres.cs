using System;
using System.Collections.Generic;
using PaidLeave.Three;
using static PaidLeave.Town.Materials;
using Js = PaidLeave.Town.Js;

namespace PaidLeave.CarPaint
{
    using Mesh = PaidLeave.Three.Mesh;
    using Side = PaidLeave.Three.Side;

    public sealed class Flat
    {
        /// Which side it is on, how far out, how wide, how large.
        public int side;
        public double x, wide, r, rim, z;
        /// The rubber: it does not turn, the road holds it flat below.
        public Mesh tyre;
        public Mesh[] strips;
        /// How far down it was when it was last shaped, and how far it had gone in the last picture.
        public double down, ran, turned;
    }

    /// How a flat tyre looks (Cars.cs says how flat, and how far it was driven on; carWheels.ts): squashed under its rim at first, then
    /// strips of it hang loose and slap round, fly off one after the other, and at last a bare steel rim runs on the road and sparks.
    public static class FlatTyres
    {
        /// `Cars.Loosens` and `Cars.Bare` (m).
        const double LOOSENS = 4;
        const double BARE = 26;
        const int STRIPS = 3;
        /// The k-th strip has flown off after so many metres.
        static double Flies(int k) => LOOSENS + ((k + 1) * (BARE - LOOSENS)) / STRIPS;
        static readonly Material steel = Std(0x4b4e53);
        static readonly int[] RUBBER = { 0x0b0b0d, 0x17171a };
        static readonly int[] SPARKS = { 0xffd27a, 0xffa030 };
        /// Corners round the tyre, and across it.
        const int ROUND = 28;
        const int ACROSS = 8;
        /// Pieces along a strip.
        const int LONG = 6;

        static BufferGeometry Net(int rows, int across, bool round)
        {
            var g = new BufferGeometry();
            var count = rows * across;
            g.SetAttribute("position", new BufferAttribute(new float[count * 3], 3));
            var index = new List<int>();
            for (var i = 0; i < (round ? rows : rows - 1); i++)
                for (var j = 0; j + 1 < across; j++)
                {
                    int a = i * across + j, b = ((i + 1) % rows) * across + j;
                    index.AddRange(new[] { a, b, a + 1, a + 1, b, b + 1 });
                }
            g.SetIndex(index);
            return g;
        }

        static BufferGeometry Nothing() => new BufferGeometry().SetAttribute("position", new Float32BufferAttribute(new float[0], 3));

        /// Takes the rubber off one wheel, down to the rim. Null if it cannot be found.
        public static Flat Deflate(Object3D group, double end, int side, Pieces p)
        {
            var road = group.GetObjectByName(end > 0 ? "road:F" : "road:B");
            var pivot = road != null && road.children.Count > 0 ? road.children[0] : null;
            var parts = pivot != null && pivot.children.Count > 0 ? pivot.children[0] : null;
            if (road == null || pivot == null || parts == null) return null;
            double r = pivot.position.y, z = pivot.position.z;
            var reach = new Box3();
            Material of = null;
            foreach (var o in parts.children.ToArray())
            {
                if (!(o is Mesh m) || !p.tyre.Contains(CarPieces.Stuff(m))) continue;
                var mine = CarPieces.Half(m.geometry, side, 'x');
                if (mine == null) continue;
                if (CarPieces.Stuff(m) == "rubber")
                {
                    mine.ComputeBoundingBox();
                    reach.Union(mine.boundingBox);
                    of = m.materials != null ? m.materials[0] : m.material;
                }
                mine.Dispose();
                // (The shape is shared with other cars, so this pair of wheels gets one of its own.)
                m.geometry = CarPieces.Half(m.geometry, -side, 'x') ?? Nothing();
            }
            if (of == null) return null;
            double wide = reach.max.x - reach.min.x, x = (reach.max.x + reach.min.x) / 2;
            // Front wheels that have steered are two of their own (client/src/render/wheels.ts).
            var own = road.children.Find(g => g.name == $"steer:{side}");
            var at = own != null && own.children.Count > 0 ? own.children[0].position.Clone() : null;
            if (own != null) foreach (var m in own.children) if (p.tyre.Contains(CarPieces.Stuff(m))) m.visible = false;
            // A drum with a lip on both sides, of few enough corners that it is seen to turn.
            foreach (var (radius, width) in new[]
            {
                (p.rim + 0.004, wide * 0.96),
                (p.rim + CarPieces.LIP, 0.03),
                (p.rim + CarPieces.LIP, 0.031),
            })
            {
                var @out = width > 0.1 ? 0 : (width == 0.03 ? 1 : -1) * (wide / 2 - 0.02);
                var drum = new CylinderGeometry(radius, radius, width, 14).RotateZ(Math.PI / 2);
                var m = new Mesh(drum.Translate(x + @out, r, z), steel);
                m.name = "bare rim";
                m.castShadow = true;
                m.userData["noDent"] = true;
                parts.Add(m);
                if (own == null || at == null) continue;
                var too = new Mesh(m.geometry, steel);
                too.position.Copy(at);
                own.Add(too);
            }
            var both = of.Clone();
            both.side = Side.Double;
            Mesh Hang(BufferGeometry g)
            {
                var m = new Mesh(g, both);
                m.name = "flat tyre";
                m.castShadow = true;
                m.userData["noDent"] = true;
                m.frustumCulled = false;
                road.Add(m);
                return m;
            }
            var tyre = Hang(Net(ROUND, ACROSS, true));
            var strips = new Mesh[STRIPS];
            for (var k = 0; k < STRIPS; k++) strips[k] = Hang(Net(LONG + 1, 2, false));
            return new Flat
            {
                side = side,
                x = x,
                wide = wide,
                r = r,
                rim = p.rim,
                z = z,
                tyre = tyre,
                strips = strips,
                down = double.NaN,
                ran = double.NaN,
                turned = 0,
            };
        }

        /// The rubber on the rim: `floor` is how high the road is in the wheel's own place, `lean` how far its axle leans towards it (up on
        /// the outside), `worn` how much of it is gone (0 to 1).
        static void Shape(Flat f, double floor, double lean, double worn)
        {
            var pos = f.tyre.geometry.GetAttribute("position");
            var outer = f.r + (f.rim + 0.03 - f.r) * worn;
            // Across: from the rim out over one shoulder, the tread, and back in over the other.
            var radii = new[] { f.rim * 0.9, (f.rim + outer) / 2, outer * 0.97, outer, outer, outer * 0.97, (f.rim + outer) / 2, f.rim * 0.9 };
            var at = new[] { 0.42, 0.5, 0.48, 0.34, -0.34, -0.48, -0.5, -0.42 };
            for (var i = 0; i < ROUND; i++)
            {
                var a = ((double)i / ROUND) * Math.PI * 2;
                for (var j = 0; j < at.Length; j++)
                {
                    var y = f.r + Math.Cos(a) * radii[j];
                    // What the road pushes up goes out to the sides.
                    var push = Math.Max(0, floor - lean * f.side * at[j] * f.wide + 0.004 - y);
                    var @out = 1 + Math.Min(0.28, push * 2.2) * (1 - worn * 0.7);
                    pos.SetXYZ(i * at.Length + j, at[j] * f.wide * @out, y + push - f.r, Math.Sin(a) * radii[j]);
                }
            }
            pos.needsUpdate = true;
            f.tyre.geometry.ComputeVertexNormals();
        }

        /// Strip `k`, held at one end by the rim: the turning throws the other end out, the road pushes it in again.
        static void Slap(Flat f, int k, double spin, double floor, double fast)
        {
            var pos = f.strips[k].geometry.GetAttribute("position");
            var len = f.r * (0.95 + k * 0.2);
            var @out = Math.Min(1, fast * 0.22);
            var start = spin + (k * Math.PI * 2) / STRIPS;
            for (var i = 0; i <= LONG; i++)
            {
                var s = (double)i / LONG;
                var r = f.rim + 0.015 + (f.r + 0.05 - f.rim) * @out * Math.Sin((s * Math.PI) / 2);
                // It trails: the wheel turns forwards (from the top towards +z).
                var a = start - (s * len) / f.r;
                var y = Math.Max(floor + 0.008, f.r + Math.Cos(a) * r - (1 - @out) * s * 0.06);
                var wide = f.wide * 0.36 * (1 - s * 0.35);
                var x = Math.Sin(k * 2 + 1) * f.wide * 0.14;
                pos.SetXYZ(i * 2, x - wide, y - f.r, Math.Sin(a) * r);
                pos.SetXYZ(i * 2 + 1, x + wide, y - f.r, Math.Sin(a) * r);
            }
            pos.needsUpdate = true;
            f.strips[k].geometry.ComputeVertexNormals();
        }

        static readonly Vector3 _p = new Vector3();
        static readonly Vector3 _b = new Vector3();
        /// One picture of it. `down` is how far the wheel is down on it, `ran` how far it went since (m); `spin` and `steer` are how the
        /// wheel is turned.
        public static void Flatten(Flat f, Object3D road, double down, double lean, double ran, double spin, double steer, double fast)
        {
            var first = double.IsNaN(f.ran);
            var from = first ? ran : f.ran;
            f.ran = ran;
            var floor = -down;
            var worn = Math.Max(0, Math.Min(1, (ran - LOOSENS) / (BARE - LOOSENS)));
            f.tyre.visible = ran < BARE;
            var all = new List<Mesh> { f.tyre };
            all.AddRange(f.strips);
            foreach (var m in all)
            {
                m.position.Set(f.x, f.r, f.z);
                m.rotation.Set(0, steer, 0);
            }
            if (f.tyre.visible && !(Math.Abs(down - f.down) < 0.004))
            {
                Shape(f, floor, lean, worn);
                f.down = down;
            }
            var chips = CarBits.Throw;
            var seed = (int)(Js.Round(ran * 100) + f.side * 7 + Js.Round(f.z * 10));
            // (Told by a friend's computer, or a film that jumped: what flew off in between has long come down.)
            var saw = !first && ran > from && ran - from < 3;
            for (var k = 0; k < STRIPS; k++)
            {
                var m = f.strips[k];
                m.visible = ran > LOOSENS * (0.6 + k * 0.2) && ran < Flies(k);
                if (m.visible) Slap(f, k, spin, floor, fast);
                if (!saw || from >= Flies(k) || ran < Flies(k) || chips == null) continue;
                road.LocalToWorld(_p.Set(f.x, floor + 0.12, f.z - f.r));
                road.LocalToWorld(_b.Set(f.x + f.side * 0.35, floor + 0.55, f.z - f.r - 0.8)).Sub(_p).Normalize();
                chips(_p, _b, 5, seed, RUBBER, true, 2.4, 2.6, false, "tyre");
            }
            // Every so far the rim strikes sparks (and only those: no pieces that stay).
            const double every = 0.45;
            if (saw && chips != null && ran > BARE && Math.Floor(ran / every) > Math.Floor(from / every))
            {
                road.LocalToWorld(_p.Set(f.x, floor + 0.03, f.z - 0.05));
                road
                    .LocalToWorld(_b.Set(f.x + f.side * 0.1, floor + 0.5, f.z - 0.9))
                    .Sub(_p)
                    .Normalize();
                chips(_p, _b, 0, seed, SPARKS, true, 1.4 + Math.Min(3, fast * 0.3), 0.35, false, "metal");
            }
        }
    }
}
