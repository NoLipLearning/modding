// client/src/render/roadworkView.ts
using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.Style;

namespace PaidLeave.Views
{
    using Mesh = PaidLeave.Three.Mesh;
    using Shape = PaidLeave.Three.Shape;

    /// The street that is dug up this shift: the barriers, cones and boards wherever they are by now, the hole,
    /// and what the men have brought with them. Drawn from the frame alone, so both players and the video see the same.
    public sealed class RoadworkView
    {
        /// At most this many of one kind.
        const int MOST = 10;
        static readonly string[] KINDS = { "barrier", "cone", "sign" };
        /// How high the middle of each kind lies once it is flat on the road (m).
        static readonly double[] LIES = { 0.24, 0.17, 0.06 };

        static double Rnd(double i, double salt)
        {
            var s = V8.Sin(i * 127.1 + salt * 311.7) * 43758.5453;
            return s - Math.Floor(s);
        }

        static void Barrier(Batch b, Material lamp)
        {
            var stripes = ToonUnique(new ToonOpts { map = SignKit.StripeTexture(0xf0641e, 0xf4f2ea, 7), color = 0xffffff, raw = true });
            var leg = Toon(0xf4f2ea);
            foreach (var y in new[] { 0.52, 0.92 }) b.Add(stripes, new BoxGeometry(1.9, 0.24, 0.05), 0, y, 0);
            foreach (var x in new[] { -0.78, 0.78 })
                foreach (var s in new[] { -1, 1 })
                    b.Add(leg, new BoxGeometry(0.07, 1.14, 0.07), x, 0.55, s * 0.13, new AddOptions { rx = -s * 0.22 });
            foreach (var x in new[] { -0.78, 0.78 }) b.Add(lamp, new SphereGeometry(0.085, 12, 8), x, 1.16, 0);
        }

        static void Cone(Batch b)
        {
            var orange = Toon(0xf0641e);
            var white = Toon(0xf4f2ea);
            b.Box(Toon(0x2a2d33), 0.4, 0.045, 0.4, 0, 0.022, 0);
            b.Add(orange, new CylinderGeometry(0.03, 0.155, 0.66, 18), 0, 0.37, 0);
            b.Add(white, new CylinderGeometry(0.078, 0.105, 0.14, 18), 0, 0.42, 0);
        }

        static void Board(Batch b)
        {
            var steel = Toon(0x7d8894);
            var face = ToonUnique(new ToonOpts { map = SignKit.SignTexture("ROAD CLOSED\n(ROAD GONE)", 0xffb04a, 2.2), raw = true });
            foreach (var x in new[] { -0.6, 0.6 })
            {
                b.Box(steel, 0.07, 1.9, 0.07, x, 0.95, 0);
                b.Box(steel, 0.08, 0.06, 0.8, x, 0.03, 0);
            }
            b.Box(Toon(0x1a1b22), 1.7, 0.8, 0.06, 0, 1.5, 0.05);
            // It reads from the way you come.
            b.Add(face, new PlaneGeometry(1.62, 0.74), 0, 1.5, 0.085);
        }

        /// A ragged disc lying on the road.
        static ShapeGeometry Ragged(double r, double salt)
        {
            var pts = new List<Vector2>(40);
            for (var i = 0; i < 40; i++)
            {
                var a = i / 40.0 * Math.PI * 2;
                var w = r + Math.Sin(a * 5 + salt) * 0.13 + Math.Sin(a * 11 + salt * 2) * 0.08;
                pts.Add(new Vector2(Math.Cos(a) * w, Math.Sin(a) * w));
            }
            var g = new ShapeGeometry(new Shape(pts));
            g.RotateX(-Math.PI / 2);
            return g;
        }

        /// The hole itself and what stands about it: along the road is z, as in the rules.
        static Group Dug(double half)
        {
            var g = new Group();
            var b = new Batch();
            var tar = new[] { Toon(0x3d4049), Toon(0x4a4d57) };
            var soil = Toon(0x5a4030);
            // Down through the road, the stones under it, the soil, and then nothing.
            var rings = new (double r, double y, int c)[] { (2.3, 0.07, 0x8f929b), (2.12, 0.075, 0x6b4a30), (1.92, 0.08, 0x3a2616), (1.7, 0.085, 0x0b090d) };
            foreach (var (r, y, c) in rings)
            {
                var m = new Mesh(Ragged(r, 1), c == 0x0b090d ? (Material)new MeshBasicMaterial { color = c } : Toon(c));
                m.position.y = y;
                m.receiveShadow = true;
                g.Add(m);
            }
            // What was the road, broken up round the edge.
            for (var i = 0; i < 17; i++)
            {
                var a = i / 17.0 * Math.PI * 2 + Rnd(i, 1) * 0.25;
                var r = 2.25 + Rnd(i, 2) * 0.3;
                var s = 0.22 + Rnd(i, 3) * 0.3;
                var slab = new DodecahedronGeometry(s, 0).Scale(1, 0.42, 1);
                var ry = Rnd(i, 4) * 6;
                var rx = Rnd(i, 5) * 0.5;
                b.Add(tar[i % 2], slab, Math.Cos(a) * r, 0.06, Math.Sin(a) * r, new AddOptions { ry = ry, rx = rx });
            }
            // The soil that came out, at the kerb, with the small shovel in it.
            var at = -(half - 0.7);
            var heaps = new (double dx, double dz, double r, double h)[] { (0, 0, 1.0, 0.75), (0.25, 0.85, 0.7, 0.45), (-0.1, -0.8, 0.62, 0.4) };
            foreach (var (dx, dz, r, h) in heaps)
            {
                var lump = new IcosahedronGeometry(1, 2);
                var p = lump.GetAttribute("position");
                for (var i = 0; i < p.count; i++)
                {
                    double px = p.GetX(i), py = p.GetY(i), pz = p.GetZ(i);
                    var n = 1 + 0.09 * Math.Sin(px * 7 + dz) * Math.Cos(pz * 6) + 0.05 * Math.Sin(py * 13 + px * 9);
                    p.SetXYZ(i, px * n * r, Math.Max(-0.02, py * n * h), pz * n * r);
                }
                lump.ComputeVertexNormals();
                b.Add(soil, lump, at + dx, 0, -4.6 + dz);
            }
            b.Add(Toon(0x9a6a3c), new CylinderGeometry(0.018, 0.018, 0.8, 8), at + 0.1, 1.0, -4.55, new AddOptions { rz = 0.24 });
            b.Add(Toon(0xc8352a), new TorusGeometry(0.06, 0.017, 6, 14), at + 0.0, 1.44, -4.55, new AddOptions { rz = 0.24 });
            // Everything they need: something to sit on and something to drink.
            double cx = half - 0.75, cz = 3.9;
            b.Add(Toon(0xf07a1c), new CylinderGeometry(0.17, 0.16, 0.42, 18), cx, 0.23, cz);
            b.Add(Toon(0xf4f2ea), new CylinderGeometry(0.18, 0.18, 0.09, 18), cx, 0.47, cz);
            b.Box(Toon(0x2a2d33), 0.05, 0.05, 0.08, cx - 0.17, 0.13, cz);
            var seat = Toon(0x2f7fd0);
            var tube = Toon(0xb9bec6);
            double sx = cx - 0.1, sz = 3.0;
            b.Box(seat, 0.5, 0.03, 0.46, sx, 0.42, sz);
            b.Add(seat, new BoxGeometry(0.03, 0.46, 0.46), sx + 0.31, 0.7, sz, new AddOptions { rz = -0.18 });
            foreach (var s in new[] { -1, 1 })
            {
                b.Add(tube, new CylinderGeometry(0.014, 0.014, 0.66, 8), sx, 0.23, sz + s * 0.25, new AddOptions { rz = 0.85 });
                b.Add(tube, new CylinderGeometry(0.014, 0.014, 0.66, 8), sx, 0.23, sz + s * 0.25, new AddOptions { rz = -0.85 });
                b.Box(tube, 0.5, 0.025, 0.04, sx, 0.64, sz + s * 0.26);
            }
            b.Flush(g, true);
            return g;
        }

        readonly Group root = new Group();
        readonly MeshToonMaterial lamp = ToonUnique(new ToonOpts { color = 0xffa020, emissive = 0xffa020, emissiveIntensity = 1 });
        List<InstancedMesh>[] kinds;
        Group hole;
        double half;
        List<WorksBit> shown;

        readonly Matrix4 at = new Matrix4();
        readonly Quaternion q = new Quaternion();
        readonly Quaternion flat = new Quaternion();
        readonly Vector3 up = new Vector3(0, 1, 0);
        readonly Vector3 across = new Vector3(1, 0, 0);
        readonly Vector3 one = new Vector3(1, 1, 1);
        readonly Vector3 pos = new Vector3();
        readonly List<WorksBit> list = new List<WorksBit>(MOST);

        public RoadworkView(Object3D scene)
        {
            root.name = "roadwork";
            root.visible = false;
            scene.Add(root);
        }

        List<InstancedMesh> Instanced(Action<Batch> make)
        {
            var g = new Group();
            var b = new Batch();
            make(b);
            b.Flush(g, true);
            var made = new List<InstancedMesh>();
            g.UpdateMatrixWorld(true);
            g.Traverse(o =>
            {
                if (!(o is Mesh mesh)) return;
                var geo = mesh.geometry.Clone().ApplyMatrix4(o.matrixWorld);
                var m = new InstancedMesh(geo, mesh.material, MOST);
                m.castShadow = true;
                m.receiveShadow = true;
                // They are spread along the road and slide off it: never judged by the first one's bounds.
                m.frustumCulled = false;
                root.Add(m);
                made.Add(m);
            });
            return made;
        }

        public void Apply(FrameRoadwork w, double t)
        {
            root.visible = w != null;
            if (w == null) return;
            kinds ??= new[] { Instanced(b => Barrier(b, lamp)), Instanced(Cone), Instanced(Board) };
            if (hole == null || half != w.half)
            {
                if (hole != null) root.Remove(hole);
                half = w.half;
                hole = Dug(w.half);
                hole.still = true;
                root.Add(hole);
            }
            var y = Terrain.GroundY(w.x, w.z);
            if (hole.position.x != w.x || hole.position.y != y || hole.position.z != w.z || hole.rotation.y != w.yaw)
            {
                hole.position.Set(w.x, y, w.z);
                hole.rotation.y = w.yaw;
                hole.changed++;
            }
            lamp.emissiveIntensity = t % 1 < 0.5 ? 2.6 : 0.15;
            if (ReferenceEquals(shown, w.bits)) return;
            shown = w.bits;
            for (var kind = 0; kind < KINDS.Length; kind++)
            {
                list.Clear();
                foreach (var b in w.bits)
                {
                    if (list.Count >= MOST) break;
                    if (b.kind == KINDS[kind]) list.Add(b);
                }
                foreach (var m in kinds[kind])
                {
                    m.count = list.Count;
                    for (var i = 0; i < list.Count; i++)
                    {
                        var b = list[i];
                        var over = Math.Sin(Math.Min(1, b.tip) * Math.PI / 2);
                        q.SetFromAxisAngle(up, b.yaw).Multiply(flat.SetFromAxisAngle(across, (i % 2 != 0 ? -1 : 1) * over * Math.PI / 2));
                        // A small hop as it is hit.
                        var hop = b.tip < 1 ? Math.Sin(b.tip * Math.PI) * 0.35 : 0;
                        pos.Set(b.x, Terrain.GroundY(b.x, b.z) + LIES[kind] * over + hop - (b.down ?? 0), b.z);
                        m.SetMatrixAt(i, at.Compose(pos, q, one));
                    }
                    m.instanceMatrix.needsUpdate = true;
                }
            }
        }
    }
}
