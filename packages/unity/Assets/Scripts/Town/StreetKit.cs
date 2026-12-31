using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.StreetKit;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WorldTex;

namespace PaidLeave.Town
{
    using Side = PaidLeave.Three.Side;
    /// Pickets and bushes as instanced meshes, coloured per instance. Built once, culled as a whole.
    public class Scatter
    {
        internal List<Picket> pickets = new List<Picket>();
        internal List<Picket> bushes = new List<Picket>();
        internal static MeshToonMaterial mat = null;
        internal static Color Colour(double hex)
        {
            return CapAlbedo(Saturate(new Color(hex)).MultiplyScalar(STYLE_LIGHT.albedoGain));
        }
        public void Picket(double x, double y, double z, double ry, double hex)
        {
            this.pickets.Push(new Picket { m = new Matrix4().Compose(V(x, y, z), new Quaternion().SetFromAxisAngle(V(0, 1, 0), ry), V(1, 1, 1)), c = Scatter.Colour(hex) });
        }
        /// A fence run of upright pickets along local z with two rails (rails go in `rails`).
        public void Fence(BatchFrame f, double z0, double z1, double hex, Batch rails)
        {
            for (double z = z0 + 0.1; z < z1; z += 0.2)
            {
                double c = Math.Cos(f.ry);
                double s = Math.Sin(f.ry);
                this.Picket(f.x + z * s, f.y, f.z + z * c, f.ry, hex);
            }
            var m = Toon(hex);
            foreach (var y in new List<double> { 0.25, 0.62 })
                rails.Add(m, new BoxGeometry(0.04, 0.07, z1 - z0), -0.04, y, (z0 + z1) / 2, new AddOptions { frame = f });
            for (double z = z0; z <= z1 + 0.01; z += 2.2)
                rails.Add(m, new BoxGeometry(0.09, 0.95, 0.09), -0.045, 0.47, Math.Min(z, z1), new AddOptions { frame = f });
        }
        public void Bush(double x, double z, double s, double hex, double y = 0)
        {
            this.bushes.Push(new Picket { m = new Matrix4().Compose(V(x, y, z), new Quaternion().SetFromAxisAngle(V(0, 1, 0), x * 7.3 + z), V(s, s * 0.85, s)), c = Scatter.Colour(hex) });
        }
        public void Flush(Object3D root)
        {
            // The same flat, double-sided, instance-coloured toon material the leaf litter uses, so no new program.
            var mat = (Scatter.mat ??= ToonUnique(new ToonOpts { roughness = 1, side = Side.Double, raw = true }));
            void Make(BufferGeometry geo, List<Picket> list)
            {
                if (list.Count == 0)
                    return;
                var inst = new InstancedMesh(geo, mat, list.Count);
                list.ForEach((e, i) =>
                    {
                        inst.SetMatrixAt(i, e.m);
                        inst.SetColorAt(i, e.c);
                });
                inst.castShadow = inst.receiveShadow = true;
                inst.frustumCulled = false;
                root.Add(inst);
            }
            var pk = new BoxGeometry(0.07, 0.78, 0.03).Translate(0, 0.39, 0);
            var tip = new ConeGeometry(0.05, 0.1, 4).RotateY(Math.PI / 4).Translate(0, 0.83, 0);
            var picket = MergeTwo(pk, tip);
            Make(picket, this.pickets);
            var bush = MergeTwo(new IcosahedronGeometry(0.42, 0).Translate(0, 0.36, 0),
                MergeTwo(new IcosahedronGeometry(0.3, 0).Translate(0.32, 0.26, 0.08), new IcosahedronGeometry(0.28, 0).Translate(-0.28, 0.24, -0.1)));
            Make(bush, this.bushes);
        }
    }

    public static partial class StreetKit
    {
        /// Street and yard props built from a few chunky faceted pieces: wheelie bins, mailboxes, hydrants,
        /// planters, tiered pines and round deciduous trees, chain-link runs, plus instanced picket fences and
        /// bushes. Everything goes into a `Batch` (merged per material) or the instanced `Scatter`.
        internal static Vector3 V(double x, double y, double z) => new Vector3(x, y, z);
        internal static double Darker(double hex, double k) => new Color(hex).MultiplyScalar(k).GetHex();
        public static void AddBin(Batch b, BatchFrame f, double color, bool recycle = false)
        {
            var body = Toon(color);
            var lid = Toon(recycle ? 0xd8b02a : Darker(color, 0.7));
            var black = Toon(0x15161a);
            // A tapered square tub, a hinged lid with a lip, a handle bar, two wheels and a label band.
            b.Add(body, new CylinderGeometry(0.42, 0.34, 0.86, 4, 1).RotateY(Math.PI / 4), 0, 0.46, 0, new AddOptions { frame = f });
            b.Add(lid, new BoxGeometry(0.66, 0.07, 0.68), 0, 0.92, 0.0, new AddOptions { frame = f, rx = -0.04 });
            b.Add(black, new BoxGeometry(0.4, 0.05, 0.06), 0, 0.98, -0.31, new AddOptions { frame = f });
            b.Add(lid, new BoxGeometry(0.5, 0.2, 0.03), 0, 0.5, 0.31, new AddOptions { frame = f });
            foreach (var sx in new List<double> { -1, 1 })
                b.Add(black, new CylinderGeometry(0.1, 0.1, 0.06, 8), sx * 0.27, 0.1, -0.2, new AddOptions { frame = f, rz = Math.PI / 2 });
        }
        public static void AddMailbox(Batch b, BatchFrame f, double color)
        {
            var box = Toon(color);
            b.Add(Toon(0x5a4630), new BoxGeometry(0.09, 1.0, 0.09), 0, 0.5, 0, new AddOptions { frame = f });
            b.Add(Toon(0x5a4630), new BoxGeometry(0.09, 0.09, 0.3), 0, 0.97, 0.12, new AddOptions { frame = f });
            b.Add(box, new BoxGeometry(0.24, 0.1, 0.5), 0, 1.04, 0.05, new AddOptions { frame = f });
            b.Add(box, new CylinderGeometry(0.12, 0.12, 0.5, 8).RotateX(Math.PI / 2), 0, 1.1, 0.05, new AddOptions { frame = f });
            b.Add(Toon(0x15161a), new CylinderGeometry(0.1, 0.1, 0.02, 8).RotateX(Math.PI / 2), 0, 1.1, 0.305, new AddOptions { frame = f });
            b.Add(Toon(0xc02820), new BoxGeometry(0.025, 0.16, 0.05), 0.145, 1.17, -0.1, new AddOptions { frame = f });
        }
        public static void AddHydrant(Batch b, BatchFrame f, double color)
        {
            var m = Toon(color);
            var cap = Toon(Darker(color, 1.0) == color ? 0xd8d4c8 : color);
            var steel = Toon(0x8f949c);
            b.Add(m, new CylinderGeometry(0.15, 0.18, 0.56, 8), 0, 0.32, 0, new AddOptions { frame = f });
            b.Add(m, new CylinderGeometry(0.22, 0.22, 0.07, 8), 0, 0.06, 0, new AddOptions { frame = f });
            b.Add(m, new SphereGeometry(0.17, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2), 0, 0.6, 0, new AddOptions { frame = f });
            b.Add(cap, new CylinderGeometry(0.19, 0.19, 0.05, 8), 0, 0.58, 0, new AddOptions { frame = f });
            b.Add(steel, new CylinderGeometry(0.06, 0.06, 0.1, 6), 0, 0.8, 0, new AddOptions { frame = f });
            b.Add(m, new CylinderGeometry(0.07, 0.07, 0.56, 8), 0, 0.42, 0, new AddOptions { frame = f, rz = Math.PI / 2 });
            foreach (var sx in new List<double> { -1, 1 })
            {
                b.Add(cap, new CylinderGeometry(0.095, 0.095, 0.06, 8), sx * 0.3, 0.42, 0, new AddOptions { frame = f, rz = Math.PI / 2 });
                b.Add(steel, new CylinderGeometry(0.04, 0.04, 0.08, 6), sx * 0.34, 0.42, 0, new AddOptions { frame = f, rz = Math.PI / 2 });
            }
            b.Add(steel, new CylinderGeometry(0.06, 0.06, 0.1, 6), 0, 0.42, 0.17, new AddOptions { frame = f, rx = Math.PI / 2 });
        }
        public static void AddPlanter(Batch b, BatchFrame f, double seed)
        {
            b.Add(Toon(0x8a4a30), new CylinderGeometry(0.22, 0.15, 0.34, 8), 0, 0.17, 0, new AddOptions { frame = f });
            b.Add(Toon(0x6a3a26), new CylinderGeometry(0.24, 0.24, 0.05, 8), 0, 0.35, 0, new AddOptions { frame = f });
            b.Add(Toon(0x2f6b34), new IcosahedronGeometry(0.26, 0), 0, 0.55, 0, new AddOptions { frame = f });
            b.Add(Toon(0x3d7a2e), new IcosahedronGeometry(0.18, 0), 0.12, 0.7, 0.05, new AddOptions { frame = f });
            var flower = Toon(seed < 0.33 ? 0xe04050 : seed < 0.66 ? 0xf0c030 : 0xe880c0);
            foreach (var (x, z) in new List<(double, double)> { (-0.1, 0.1), (0.1, -0.1), (0, 0.18) })
                b.Add(flower, new IcosahedronGeometry(0.06, 0), x, 0.72, z, new AddOptions { frame = f });
        }
        internal static readonly List<double> LEAF = new List<double> { 0x2f6b34, 0x3d7a2e, 0x27593a, 0x4f7f2c };
        internal static readonly List<double> LEAF2 = new List<double> { 0x3f8a40, 0x4f9438, 0x33704a, 0x6a9534 };
        public static readonly List<double> BUSH = new List<double> { 0x1f4f2a, 0x2a5f2a, 0x1f4a3a, 0x3a5a22, 0x5a2f55, 0x2a4a60 };
        /// A tiered pine (`kind` < 0.5) or a round deciduous tree built from faceted blobs.
        public static void AddTree(Batch b, double x, double z, double s, double seed, double y = 0)
        {
            var trunk = Toon(0x5a3d26);
            double pick = Math.Floor(seed * 100) % LEAF.Count;
            var a = Toon(LEAF[(int)pick]);
            var c = Toon(LEAF2[(int)pick]);
            var f = new BatchFrame { x = x, y = y, z = z, ry = seed * 6 };
            if (seed < 0.45)
            {
                b.Add(trunk, new CylinderGeometry(0.13 * s, 0.2 * s, 1.8 * s, 6), 0, 0.9 * s, 0, new AddOptions { frame = f });
                for (var i = 0; i < 4; i++)
                    b.Add(i % 2 != 0 ? c : a, new ConeGeometry((1.75 - i * 0.4) * s, 1.7 * s, 7, 1), 0, (1.7 + i * 1.05) * s, 0, new AddOptions { frame = f, ry = i * 0.45 });
            }
            else
            {
                b.Add(trunk, new CylinderGeometry(0.16 * s, 0.25 * s, 2.6 * s, 6), 0, 1.3 * s, 0, new AddOptions { frame = f });
                b.Add(trunk, new CylinderGeometry(0.06 * s, 0.1 * s, 1.1 * s, 5), 0.38 * s, 2.5 * s, 0, new AddOptions { frame = f, rz = -0.8 });
                var blobs = new List<(double, double, double, double)> { (0, 3.4, 0, 1.35), (1.0, 2.9, 0.3, 1.0), (-0.9, 3.0, -0.4, 1.05), (0.2, 4.1, -0.5, 0.95),
                    (-0.2, 3.7, 0.8, 0.95), (0.6, 3.5, -0.9, 0.85) };
                blobs.ForEach((a_, i) =>
                    {
                        var (bx, by, bz, br) = a_;
                        b.Add(i % 2 != 0 ? c : a, new IcosahedronGeometry(br * s, 1), bx * s, by * s, bz * s, new AddOptions { frame = f, ry = i });
                });
            }
        }
        /// A run of chain-link fence along local z from `z0` to `z1` (post tops 1.2 m).
        public static void AddChainLink(Batch b, BatchFrame f, double z0, double z1)
        {
            var steel = Toon(0x8f949c);
            double len = z1 - z0;
            var mesh = Toon(0xc8ccd2, new ToonOpts { map = ChainTex(), alphaTest = 0.5, side = Side.Double });
            double n = Math.Max(1, Js.Round(len / 2.4));
            for (var i = 0; i <= n; i++)
                b.Add(steel, new CylinderGeometry(0.03, 0.03, 1.25, 6), 0, 0.62, z0 + (len * i) / n, new AddOptions { frame = f });
            b.Add(steel, new BoxGeometry(0.04, 0.04, len), 0, 1.22, (z0 + z1) / 2, new AddOptions { frame = f });
            b.Add(steel, new BoxGeometry(0.03, 0.03, len), 0, 0.1, (z0 + z1) / 2, new AddOptions { frame = f });
            b.Add(mesh, QuadGeo(V(0, 0.1, z0), V(0, 0.1, z1), V(0, 1.2, z1), V(0, 1.2, z0), V(1, 0, 0)), 0, 0, 0, new AddOptions { frame = f });
        }
        internal static BufferGeometry MergeTwo(BufferGeometry a, BufferGeometry b)
        {
            var parts = new List<BufferGeometry> { a, b }.Map(g =>
                {
                    BufferGeometry n = g.index != null ? g.ToNonIndexed() : g;
                    foreach (var k in Js.Keys(n.attributes))
                    {
                        if (!new List<string> { "position", "normal", "uv" }.Has(k))
                            n.DeleteAttribute(k);
                    }
                    return n;
            });
            return BufferGeometry.Merge(parts);
        }
        /// A few stones and tufts of long grass on the little hills: they show the slope up close. Nothing to bump into.
        public static void DressKnolls(Level level, Batch b)
        {
            var stone = new List<MeshToonMaterial> { Toon(0x7d7c76), Toon(0x6c6d68) };
            var blade = new List<MeshToonMaterial> { Toon(0x6f9a3e), Toon(0x86a94a) };
            foreach (var (n, k) in (level.hills ?? new List<LevelHills>()).Entries())
            {
                var rand = SharedDecor.SeededRng($"{level.id}:hill{Js.Str(n)}");
                BatchFrame Spot(double from, double to)
                {
                    double a = rand() * Math.PI * 2;
                    double r = from + rand() * (to - from);
                    double x = k.x + Math.Cos(a) * r * k.rx;
                    double z = k.z + Math.Sin(a) * r * k.rz;
                    return new BatchFrame { x = x, y = SharedTerrain.HeightAt(level, x, z), z = z, ry = rand() * 6 };
                }
                for (var i = 0; i < Js.Round(k.rx * k.rz * 0.3); i++)
                {
                    var f = Spot(0.05, 0.85);
                    for (var j = 0; j < 3; j++)
                        b.Add(blade[(i + j) % 2], new ConeGeometry(0.045, 0.28 + rand() * 0.2, 3), (j - 1) * 0.07, 0.13, (j % 2) * 0.06, new AddOptions { frame = f, rz = (1 - j) * 0.35 });
                }
                for (var i = 0; i < 2; i++)
                {
                    var f = Spot(0.35, 0.8);
                    double s = 0.14 + rand() * 0.2;
                    b.Add(stone[i], new IcosahedronGeometry(s, 0), 0, s * 0.25, 0, new AddOptions { frame = f, ry = rand() * 6 });
                }
            }
        }
    }

    public sealed class Picket
    {
        public Matrix4 m;
        public Color c;
    }

}
