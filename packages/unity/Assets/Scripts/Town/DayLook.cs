using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    public static partial class DayLook
    {
        /// Turns the glow down for the time of day: lamps, lit signs, windows and the fake light pools are
        /// built for the night, so by day they are switched off (and at dusk half on). Lit signs become
        /// painted signs (the same lettering, lit by the sun). Run once after the level is built; `skip`
        /// holds materials something else drives every frame (the light bar).
        public static void DimLit(Object3D root, double lit, JsSet<Material> skip)
        {
            if (lit >= 1)
                return;
            var done = new JsMap<Material, Material>();
            root.Traverse(o =>
                {
                    var mesh = o as Mesh;
                    if (!(mesh is Mesh) || mesh.name == "sky")
                        return;
                    Material Swap(Material m)
                    {
                        if (skip.Has(m))
                            return m;
                        var had = done.Get(m);
                        if (had != null)
                            return had;
                        var @out = m;
                        var e = m;
                        if (e.emissive != null && e.emissiveIntensity > 0)
                            e.emissiveIntensity *= lit;
                        else if (m is MeshBasicMaterial)
                        {
                            if (m.blending == Blending.Additive)
                                m.opacity *= lit;
                            else if (m.map != null)
                            {
                                // A lit sign: the lettering painted on, glowing a little at dusk.
                                @out = new MeshLambertMaterial { map = m.map, emissive = 0xffffff, emissiveMap = m.map, emissiveIntensity = lit * 0.8 };
                            }
                        }
                        done.Set(m, @out);
                        return @out;
                    }
                    mesh.Repaint(Swap);
                    if (lit == 0)
                    {
                        var ms = mesh.All();
                        if (ms.Every(m => m is MeshBasicMaterial && m.blending == Blending.Additive))
                            mesh.visible = false;
                    }
            });
        }
        /// 2D convex hull (monotone chain).
        internal static List<(double, double)> Hull(List<(double, double)> pts)
        {
            var p = new List<(double, double)>(pts).Sorted((a, b) => Js.Or(a.Item1 - b.Item1, a.Item2 - b.Item2));
            double Cross((double, double) o, (double, double) a, (double, double) b) => (a.Item1 - o.Item1) * (b.Item2 - o.Item2) - (a.Item2 - o.Item2) * (b.Item1 - o.Item1);
            var lower = new List<(double, double)>();
            foreach (var q in p)
            {
                while (lower.Count >= 2 && Cross(lower.At(-2), lower.At(-1), q) <= 0)
                    lower.Pop();
                lower.Push(q);
            }
            var upper = new List<(double, double)>();
            foreach (var q in new List<(double, double)>(p).Reversed())
            {
                while (upper.Count >= 2 && Cross(upper.At(-2), upper.At(-1), q) <= 0)
                    upper.Pop();
                upper.Push(q);
            }
            return Js.Cat<(double, double)>(lower.Sub(0, -1), upper.Sub(0, -1));
        }
        /// Flat dark shapes on the ground on the side away from the sun, for when there is no shadow map
        /// (the Low preset). The sun never moves during a shift, so they are worked out once.
        public static Mesh FlatShadows(Level level, Vector3 sun)
        {
            double k = 1 / Math.Max(sun.y, 1);
            double dx = -sun.x * k;
            double dz = -sun.z * k;
            var pos = new List<double>();
            void Add(List<(double, double)> foot, double h)
            {
                var pts = Js.Cat<(double, double)>(foot, foot.Map(a_ =>
                    {
                        var (x, z) = a_;
                        return (x + dx * h, z + dz * h);
                }));
                var hl = Hull(pts);
                for (var i = 1; i + 1 < hl.Count; i++)
                {
                    foreach (var q in new List<(double, double)> { hl[0], hl[i + 1], hl[i] })
                        pos.Push(q.Item1, 0.025, q.Item2);
                }
            }
            foreach (var c in level.colliders)
            {
                double h = c.center.y + c.half.y;
                if (h < 1.2 || c.half.x * c.half.z < 0.05)
                    continue;
                var x = c.center.x;
                var z = c.center.z;
                double hx = c.half.x;
                double hz = c.half.z;
                Add(new List<(double, double)> { (x - hx, z - hz), (x + hx, z - hz), (x + hx, z + hz), (x - hx, z + hz) }, h);
            }
            double ih = level.interior?.height ?? 3;
            foreach (var w in level.interior?.walls ?? new List<Sim.Wall>())
            {
                double len = Js.Or(Js.Hypot(w.to.x - w.from.x, w.to.z - w.from.z), 1);
                double nx = (-(w.to.z - w.from.z) / len) * 0.12;
                double nz = ((w.to.x - w.from.x) / len) * 0.12;
                Add(new List<(double, double)> { (w.from.x + nx, w.from.z + nz), (w.to.x + nx, w.to.z + nz), (w.to.x - nx, w.to.z - nz), (w.from.x - nx, w.from.z - nz) }, ih);
            }
            foreach (var p in level.props)
            {
                double r = p.kind == "tree" ? 2 : p.kind == "house" ? 0 : -1;
                if (r > 0)
                {
                    var ring = new List<(double, double)>();
                    for (var i = 0; i < 8; i++)
                    {
                        double a = ((double)i / 8) * Math.PI * 2;
                        ring.Push((p.pos.x + dx * 4.5 + Math.Cos(a) * r, p.pos.z + dz * 4.5 + Math.Sin(a) * r));
                    }
                    Add(ring, 0.01);
                }
                else if (r == 0)
                {
                    var prm = Js.Read<Prm>(p.@params);
                    double hw = (prm.w ?? 8) / 2;
                    double hd = (prm.d ?? 8) / 2;
                    var x = p.pos.x;
                    var z = p.pos.z;
                    Add(new List<(double, double)> { (x - hw, z - hd), (x + hw, z - hd), (x + hw, z + hd), (x - hw, z + hd) }, 5);
                }
            }
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(pos, 3));
            var m = new Mesh(g, new MeshBasicMaterial { color = 0x101828, transparent = true, opacity = 0.3, depthWrite = false, polygonOffset = true,
                polygonOffsetFactor = -3, polygonOffsetUnits = -3,
                // Each pixel darkens once, however many shapes overlap there.
                stencilWrite = true });
            m.name = "flatShadows";
            m.renderOrder = 1;
            return m;
        }
    }
}
