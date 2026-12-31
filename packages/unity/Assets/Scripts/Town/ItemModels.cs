using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using Shape = PaidLeave.Three.Shape;
using static PaidLeave.Town.ItemModels;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

namespace PaidLeave.Town
{
    public sealed class Part
    {
        public Material mat;
        public BufferGeometry geo;
    }

    public class Parts
    {
        public readonly List<Part> list = new List<Part>();
        public Parts Add(Material mat, BufferGeometry geo, double x = 0, double y = 0, double z = 0, double rx = 0, double ry = 0, double rz = 0)
        {
            BufferGeometry g = geo.index != null ? geo.ToNonIndexed() : geo.Clone();
            foreach (var k in Js.Keys(g.attributes))
            {
                if (!new List<string> { "position", "normal", "uv" }.Has(k))
                    g.DeleteAttribute(k);
            }
            g.ApplyMatrix4(new Matrix4().Compose(new Vector3(x, y, z), new Quaternion().SetFromEuler(new Euler(rx, ry, rz, "YXZ")), new Vector3(1, 1, 1)));
            this.list.Push(new Part { mat = mat, geo = g });
            return this;
        }
        public Parts Box(Material mat, double w, double h, double d, double x, double y, double z, double ry = 0, double r = 0.003)
        {
            return this.Add(mat, Rb(w, h, d, r), x, y, z, 0, ry, 0);
        }
    }

    public static partial class ItemModels
    {
        public static readonly List<string> ITEM_KINDS = new List<string> { "phone", "knife", "bottle", "wallet", "cuffs", "flashlight", "licence", "baggie", "pistol", "can" };
        /// A small self-light so little dark objects still read as shapes at night.
        internal static MeshToonMaterial T(double hex, double glow = 0.2) => Toon(hex, new ToonOpts { raw = false, emissive = hex, emissiveIntensity = glow });
        internal static MeshToonMaterial Lit(double hex, double emissive, double k) => Toon(hex, new ToonOpts { raw = true, emissive = emissive, emissiveIntensity = k });
        internal static Parts Make(string kind)
        {
            var p = new Parts();
            switch (kind)
            {
                case "phone":
                {
                    var cover = T(0xc43c6e, 0.25);
                    var dark = T(0x1c1e26, 0.1);
                    var white = Lit(0xffffff, 0xffffff, 1.1);
                    p.Box(cover, 0.158, 0.012, 0.078, 0, 0.006, 0, 0, 0.008);
                    p.Box(dark, 0.146, 0.003, 0.068, 0, 0.0125, 0, 0, 0.002);
                    p.Box(Lit(0x0a0c14, 0x7aa4ff, 1.5), 0.134, 0.002, 0.058, 0, 0.0145, 0.0);
                    p.Add(dark, new CylinderGeometry(0.006, 0.006, 0.004, 8), -0.062, 0.0135, 0.0);
                    // What is on it: a bar at the top, rows of little pictures, a message.
                    p.Box(white, 0.006, 0.0015, 0.05, 0.057, 0.0155, 0);
                    var apps = new List<double> { 0xffc83a, 0x5ad06a, 0xff5a5a }.Map(c => Lit(c, c, 1));
                    for (var i = 0; i < 6; i++)
                        p.Box(apps[(((i >> 1)) + (i % 2)) % 3], 0.015, 0.0015, 0.014, 0.034 - (i % 2) * 0.022, 0.0155, -0.018 + ((i >> 1)) * 0.018);
                    p.Box(white, 0.03, 0.0015, 0.05, -0.022, 0.0155, 0);
                    // On the back: the camera, two eyes and a light.
                    p.Box(dark, 0.036, 0.005, 0.036, 0.052, -0.0015, -0.014, 0, 0.004);
                    foreach (var z in new List<double> { -0.022, -0.006 })
                        p.Add(white, new TorusGeometry(0.0055, 0.0012, 5, 12), 0.056, -0.0042, z, Math.PI / 2, 0, 0);
                    p.Add(white, new CylinderGeometry(0.003, 0.003, 0.002, 8), 0.042, -0.0045, -0.014);
                    break;
                }
                case "knife":
                {
                    var steel = T(0xc8ccd2, 0.3);
                    var brass = T(0xc9a24a, 0.2);
                    var wood = T(0x7a4a2a, 0.2);
                    p.Box(wood, 0.12, 0.026, 0.032, 0.06, 0.013, 0, 0, 0.007);
                    p.Box(brass, 0.014, 0.03, 0.036, 0.127, 0.014, 0, 0, 0.002);
                    foreach (var x in new List<double> { 0.03, 0.09 })
                        p.Add(brass, new CylinderGeometry(0.0055, 0.0055, 0.034, 6), x, 0.013, 0, Math.PI / 2, 0, 0);
                    var blade = new Shape();
                    blade.MoveTo(0.134, 0.015);
                    blade.LineTo(0.3, 0.015);
                    blade.LineTo(0.335, -0.002);
                    blade.LineTo(0.29, -0.015);
                    blade.LineTo(0.134, -0.015);
                    blade.ClosePath();
                    var bg = new ExtrudeGeometry(blade, new ExtrudeOptions { depth = 0.005, bevelEnabled = true, bevelThickness = 0.0015, bevelSize = 0.0015, bevelSegments = 1 });
                    bg.RotateX(-Math.PI / 2);
                    p.Add(steel, bg, 0, 0.011, 0);
                    break;
                }
                case "bottle":
                {
                    var prof = new List<List<double>> { new List<double> { 0, 0 }, new List<double> { 0.031, 0 }, new List<double> { 0.034, 0.006 },
                        new List<double> { 0.034, 0.13 }, new List<double> { 0.028, 0.165 }, new List<double> { 0.015, 0.2 }, new List<double> { 0.0135, 0.248 },
                        new List<double> { 0.0165, 0.256 }, new List<double> { 0, 0.256 } }.Map(a_ =>
                        {
                            var r = a_.At(0);
                            var y = a_.At(1);
                            return new Vector2(r, y);
                    });
                    p.Add(T(0xb4620e, 0.3), new LatheGeometry(prof, 9));
                    p.Add(T(0xeadba0, 0.3), new CylinderGeometry(0.0345, 0.0345, 0.06, 9), 0, 0.075, 0);
                    p.Add(T(0xc9a24a, 0.3), new CylinderGeometry(0.0175, 0.0175, 0.012, 9), 0, 0.262, 0);
                    break;
                }
                case "can":
                {
                    p.Add(T(0xd8d8d0, 0.3), new CylinderGeometry(0.033, 0.033, 0.12, 9), 0, 0.06, 0);
                    p.Add(T(0xc83a2a, 0.3), new CylinderGeometry(0.0335, 0.0335, 0.07, 9), 0, 0.06, 0);
                    p.Add(T(0x9aa0a8, 0.3), new CylinderGeometry(0.028, 0.033, 0.008, 9), 0, 0.124, 0);
                    break;
                }
                case "wallet":
                {
                    var leather = T(0x6a3a1e, 0.25);
                    p.Box(leather, 0.118, 0.022, 0.092, 0, 0.011, 0, 0, 0.008);
                    var stitch = T(0xc8a070, 0.3);
                    foreach (var z in new List<double> { -0.04, 0.04 })
                        p.Box(stitch, 0.108, 0.0025, 0.003, 0, 0.0225, z, 0, 0.001);
                    p.Box(stitch, 0.003, 0.0025, 0.082, -0.054, 0.0225, 0, 0, 0.001);
                    p.Box(T(0xe8e4d8, 0.3), 0.06, 0.004, 0.032, 0.01, 0.024, -0.04, 0.1, 0.001);
                    p.Box(T(0x4a9a52, 0.3), 0.05, 0.005, 0.03, 0.025, 0.0235, 0.045, -0.12, 0.001);
                    p.Add(T(0xc9a24a, 0.3), new CylinderGeometry(0.008, 0.008, 0.004, 8), 0.055, 0.024, 0);
                    break;
                }
                case "cuffs":
                {
                    var steel = T(0xb8bcc8, 0.3);
                    foreach (var s in new List<double> { -1, 1 })
                    {
                        p.Add(steel, new TorusGeometry(0.034, 0.0065, 5, 10, Math.PI * 1.75), s * 0.075, 0.0065, 0, Math.PI / 2, 0, s * 0.3 + (s > 0 ? Math.PI : 0));
                        p.Box(steel, 0.03, 0.016, 0.026, s * 0.036, 0.008, 0, 0, 0.003);
                        p.Box(T(0x2a2d38, 0.2), 0.004, 0.017, 0.012, s * 0.036, 0.009, 0.0, 0, 0.001);
                    }
                    for (int i = -1; i <= 1; i++)
                        p.Box(steel, 0.016, 0.007, 0.012, i * 0.0165, 0.0035, 0, i % 2 != 0 ? 0 : 0, 0.002);
                    break;
                }
                case "flashlight":
                {
                    var black = T(0x23262e, 0.2);
                    p.Add(black, new CylinderGeometry(0.0185, 0.0185, 0.17, 8), -0.0, 0.0185, 0, 0, 0, Math.PI / 2);
                    foreach (var x in new List<double> { -0.05, -0.02, 0.01 })
                        p.Add(T(0x4a4e5a, 0.2), new CylinderGeometry(0.0205, 0.0205, 0.008, 8), x, 0.0185, 0, 0, 0, Math.PI / 2);
                    p.Add(T(0xe0b810, 0.35), new CylinderGeometry(0.031, 0.021, 0.05, 8), 0.11, 0.0185 + 0.0125 * 0.0, 0, 0, 0, Math.PI / 2);
                    p.Add(Lit(0xfff2d0, 0xfff0c8, 1.6), new CylinderGeometry(0.026, 0.026, 0.004, 8), 0.136, 0.0185, 0, 0, 0, Math.PI / 2);
                    p.Box(T(0xd8d8d8, 0.3), 0.016, 0.008, 0.012, -0.03, 0.0385, 0, 0, 0.002);
                    p.Add(T(0xe0b810, 0.35), new CylinderGeometry(0.0195, 0.0195, 0.018, 8), -0.088, 0.0185, 0, 0, 0, Math.PI / 2);
                    break;
                }
                case "licence":
                {
                    p.Box(T(0xefe8d0, 0.3), 0.088, 0.004, 0.056, 0, 0.002, 0, 0, 0.004);
                    p.Box(T(0x2a5ab0, 0.3), 0.088, 0.0045, 0.014, 0, 0.0022, -0.021, 0, 0.001);
                    p.Box(T(0x8a9ab0, 0.3), 0.022, 0.0048, 0.028, -0.026, 0.0024, 0.007, 0, 0.001);
                    p.Add(T(0xe0b080, 0.3), new CylinderGeometry(0.0065, 0.0065, 0.005, 6), -0.026, 0.0026, 0.002);
                    for (var i = 0; i < 3; i++)
                        p.Box(T(0x2a2d38, 0.2), 0.034 - i * 0.006, 0.0048, 0.0035, 0.02 + (i != 0 ? -0.003 * i : 0), 0.0024, -0.004 + i * 0.0085, 0, 0.0005);
                    break;
                }
                case "baggie":
                {
                    p.Box(T(0xcfe8f0, 0.35), 0.078, 0.016, 0.1, 0, 0.008, 0, 0, 0.006);
                    p.Box(T(0xe84a4a, 0.3), 0.076, 0.0165, 0.006, 0, 0.0085, -0.04, 0, 0.001);
                    p.Add(T(0xf6f4ee, 0.4), new IcosahedronGeometry(0.024, 0).Scale(1, 0.55, 1), 0, 0.016, 0.012);
                    p.Add(T(0x7ac060, 0.35), new CylinderGeometry(0.009, 0.009, 0.004, 6), -0.018, 0.0175, 0.034, 0.2, 0, 0);
                    p.Add(T(0xf0a030, 0.35), new CylinderGeometry(0.009, 0.009, 0.004, 6), 0.02, 0.0175, 0.034, -0.2, 0, 0);
                    break;
                }
                case "pistol":
                {
                    // On its side: the slide and barrel run along x, the grip lies out toward +z.
                    var slide = T(0x8a93a8, 0.25);
                    var frame = T(0x3c404c, 0.25);
                    p.Box(slide, 0.19, 0.034, 0.036, 0, 0.017, -0.03, 0, 0.006);
                    p.Box(frame, 0.15, 0.03, 0.022, -0.02, 0.016, -0.004, 0, 0.004);
                    p.Box(frame, 0.05, 0.032, 0.125, -0.06, 0.016, 0.055, -0.0, 0.006);
                    p.Box(slide, 0.012, 0.034, 0.012, 0.093, 0.017, -0.035, 0, 0.002);
                    p.Add(frame, new TorusGeometry(0.02, 0.004, 4, 8, Math.PI).RotateX(Math.PI / 2), 0.03, 0.016, 0.012);
                    p.Add(Lit(0x1c7a30, 0x2cff55, 1.6), new BoxGeometry(0.008, 0.01, 0.006), 0.09, 0.037, -0.035);
                    break;
                }
            }
            return p;
        }
        /// The item's parts as (material, geometry) pairs, to drop into a batch. Geometry is fresh each call.
        public static List<Part> ItemParts(string kind)
        {
            return Make(kind).list;
        }
        /// A merged-per-material group for one item.
        public static Group BuildItem(string kind, bool shadows = true)
        {
            var group = new Group();
            group.name = $"item:{kind}";
            var by = new JsMap<Material, List<BufferGeometry>>();
            foreach (var each_ in ItemParts(kind))
            {
                var mat = each_.mat;
                var geo = each_.geo;
                var a = by.Get(mat);
                if (a != null)
                    a.Push(geo);
                else
                    by.Set(mat, new List<BufferGeometry> { geo });
            }
            foreach (var (mat, geos) in by)
            {
                BufferGeometry g = geos.Count == 1 ? geos[0] : BufferGeometry.Merge(geos);
                if (g == null)
                    continue;
                var m = new Mesh(g, mat);
                m.castShadow = m.receiveShadow = shadows;
                group.Add(m);
            }
            return group;
        }
        /// Every item laid out in a row (tests and the evidence-table look), centred on x = 0.
        public static Group BuildItemSet()
        {
            var g = new Group();
            g.name = "itemSet";
            double gap = 0.26;
            ITEM_KINDS.ForEach((k, i) =>
                {
                    var it = BuildItem(k);
                    double col = i % 5;
                    double row = i / 5;
                    it.position.Set((col - 2) * gap, 0, row * 0.26);
                    if (k == "knife" || k == "pistol" || k == "flashlight")
                        it.rotation.y = 0.5;
                    g.Add(it);
            });
            return g;
        }
    }
}
