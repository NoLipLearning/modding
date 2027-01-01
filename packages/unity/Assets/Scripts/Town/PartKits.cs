using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;

namespace PaidLeave.Town
{
    /// A few shapes glued into one small model: parts are merged per material, so a thing in a hand or a
    /// piece of a scene costs a couple of draws. Used by `carryKit.ts` and `setKit.ts`.
    public class PartKit
    {
        internal readonly JsMap<Material, List<BufferGeometry>> by = new JsMap<Material, List<BufferGeometry>>();
        public PartKit Add(Material mat, BufferGeometry geo, (double, double, double) c_, (double, double, double)? d_ = null)
        {
            var (x, y, z) = c_;
            var (rx, ry, rz) = (d_ ?? (0, 0, 0));
            BufferGeometry g = geo.index != null ? geo.ToNonIndexed() : geo;
            foreach (var k in Js.Keys(g.attributes))
            {
                if (!new List<string> { "position", "normal", "uv" }.Has(k))
                    g.DeleteAttribute(k);
            }
            g.ApplyMatrix4(new Matrix4().MakeRotationFromEuler(new Euler(rx, ry, rz, "YXZ")).SetPosition(x, y, z));
            var list = this.by.Get(mat);
            if (list != null)
                list.Push(g);
            else
                this.by.Set(mat, new List<BufferGeometry> { g });
            return this;
        }
        public PartKit Box(double hex, (double, double, double) b_, (double, double, double) at, (double, double, double)? rot = null)
        {
            var (w, h, d) = b_;
            return this.Add(Paint(hex), new BoxGeometry(w, h, d), at, rot);
        }
        /// A cylinder or cone standing on its middle: radius at the top, at the bottom, height.
        public PartKit Tube(double hex, (double, double, double) b_, (double, double, double) at, (double, double, double)? rot = null, double seg = 10)
        {
            var (top, bottom, h) = b_;
            return this.Add(Paint(hex), new CylinderGeometry(top, bottom, h, seg), at, rot);
        }
        /// As `Bake`, for the inside of a building, whose floor is at 0: what hangs and what is too tall to see over are meshes of their own, so
        /// that the video's cutaway can take away a thing whole (`Hung`).
        internal Group BakeRoom(string name)
        {
            var hung = new Hung(0);
            var up = hung.Of(Parts());
            var tall = hung.TallOf(Parts().FindAll(g => !up.Contains(g)));
            var group = new Group();
            group.name = name;
            foreach (var (called, mine) in new List<(string, Predicate<BufferGeometry>)> { (Hung.Name, up.Contains), (Hung.Tall, tall.Contains), (Hung.Low, _ => true) })
            {
                var kit = new PartKit();
                foreach (var mat in new List<Material>(this.by.Keys()))
                {
                    var geos = this.by.Get(mat);
                    var those = geos.FindAll(mine);
                    if (those.Count == 0) continue;
                    kit.by.Set(mat, those);
                    this.by.Set(mat, geos.FindAll(g => !mine(g)));
                }
                foreach (var m in new List<Object3D>(kit.Bake(name).children))
                {
                    m.name = called;
                    group.Add(m);
                }
            }
            this.by.Clear();
            return group;
        }
        List<BufferGeometry> Parts()
        {
            var all = new List<BufferGeometry>();
            foreach (var (_, geos) in this.by) all.AddRange(geos);
            return all;
        }
        /// Like `build`, with every part in one draw: the colours go into the corners. For big pieces made of `paint`.
        public Group Bake(string name, bool shadows = true)
        {
            var all = new List<BufferGeometry>();
            foreach (var (mat, geos) in this.by)
            {
                var it_1 = (mat as MeshToonMaterial).color;
                var r = it_1.r;
                var g = it_1.g;
                var b = it_1.b;
                foreach (var geo in geos)
                {
                    double n = geo.attributes["position"].count;
                    var col = new float[(int)(n * 3)];
                    for (var i = 0; i < n; i++)
                        col.Set(new List<double> { r, g, b }, i * 3);
                    geo.SetAttribute("color", new BufferAttribute(col, 3));
                    all.Push(geo);
                }
            }
            this.by.Clear();
            if (all.Count != 0)
                this.by.Set(BakedPaint(), all);
            return this.Build(name, shadows);
        }
        public Group Build(string name, bool shadows = true)
        {
            var group = new Group();
            group.name = name;
            foreach (var (mat, geos) in this.by)
            {
                BufferGeometry g = geos.Count == 1 ? geos[0] : BufferGeometry.Merge(geos);
                if (g == null)
                    continue;
                var m = new Mesh(g, mat);
                m.castShadow = shadows && !mat.transparent;
                m.receiveShadow = !mat.transparent;
                group.Add(m);
            }
            return group;
        }
    }

    public static partial class PartKits
    {
        /// A flat colour with a little light of its own, so small dark things still read at night.
        public static Material Paint(double hex, double glow = 0.18) => Toon(hex, new ToonOpts { raw = false, emissive = hex, emissiveIntensity = glow });
        internal static Material baked;
        /// `paint` for a model whose colours are in its corners, with the same little light of its own.
        public static Material BakedPaint()
        {
            if (baked != null)
                return baked;
            var m = ToonUnique(new ToonOpts { color = 0xffffff, raw = true });
            m.vertexColors = true;
            m.self = new double[] { 0, 0, 0.18, 0, 0 };
            return (baked = m);
        }
        /// Something that shines: a lamp, a screen, a lit panel.
        public static Material Shine(double hex, double k = 1.5) => Toon(0x111111, new ToonOpts { raw = true, emissive = hex, emissiveIntensity = k });
        /// Frees a small model's shapes (the materials are shared and stay).
        public static void DropModel(Object3D o)
        {
            o.RemoveFromParent();
            o.Traverse(x => (x as Mesh)?.geometry?.Dispose());
        }
    }
}
