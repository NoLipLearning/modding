using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Style;

namespace PaidLeave.Town
{
    /// Spike strips on the road, drawn from each frame, plus the outline of where the one you are carrying will land.
    public sealed class SpikeStrips
    {
        /// Strips a scene can show at once (two per patrol car, two cars).
        const int MAX = 4;
        const double WIDTH = 0.32;
        readonly List<Group> laid = new List<Group>();
        readonly Mesh ghost;

        public SpikeStrips(Object3D scene)
        {
            var root = new Group { name = "spikeStrips" };
            scene.Add(root);
            var (mat, spikes) = StripGeometry();
            Material matMat = Toon(0x15171a), steel = Toon(0xc9ced6);
            for (var i = 0; i < MAX; i++)
            {
                var g = new Group { visible = false };
                g.Add(new Mesh(mat, matMat));
                g.Add(new Mesh(spikes, steel));
                root.Add(g);
                laid.Add(g);
            }
            ghost = new Mesh(mat, new MeshBasicMaterial { color = 0x7fe0ff, transparent = true, opacity = 0.45, depthWrite = false }) { visible = false, name = "stripGhost" };
            root.Add(ghost);
        }

        /// The strips lying on the road in this frame.
        public void Apply(List<FrameStrips> strips)
        {
            for (var i = 0; i < MAX; i++)
                if (strips != null && i < strips.Count) Place(laid[i], strips[i].a, strips[i].b, 0.012);
                else laid[i].visible = false;
        }

        /// The outline of where a carried strip will land, or null for none.
        public void SetGhost(FrameStrips s)
        {
            if (s != null) Place(ghost, s.a, s.b, 0.03);
            else ghost.visible = false;
        }

        static void Place(Object3D o, XZ a, XZ b, double y)
        {
            double dx = b.x - a.x, dz = b.z - a.z;
            o.position.Set(a.x, y, a.z);
            o.rotation.y = Math.Atan2(dx, dz);
            o.scale.Set(1, 1, Js.Hypot(dx, dz));
            o.visible = true;
        }

        /// One strip, a metre long along +z, lying on the ground: a dark mat with two rows of steel spikes.
        static (BufferGeometry mat, BufferGeometry spikes) StripGeometry()
        {
            var mat = new BoxGeometry(WIDTH, 0.025, 1).Translate(0, 0.0125, 0.5);
            var pos = new List<double>();
            const int n = 10;
            for (var i = 0; i < n; i++)
                foreach (var side in new[] { -1, 1 })
                {
                    var z = (i + 0.5) / n;
                    var x = side * 0.09 + (i % 2 != 0 ? 0.02 : -0.02);
                    // A thin three-sided spike.
                    const double r = 0.012, h = 0.07;
                    var foot = Enumerable.Range(0, 3).Select(k => new[] { x + Math.Cos(k * 2.094) * r, 0.025, z + Math.Sin(k * 2.094) * r * 0.25 }).ToArray();
                    for (var k = 0; k < 3; k++)
                    {
                        pos.AddRange(foot[k]);
                        pos.AddRange(foot[(k + 1) % 3]);
                        pos.AddRange(new[] { x, 0.025 + h, z });
                    }
                }
            var spikes = new BufferGeometry();
            spikes.SetAttribute("position", new Float32BufferAttribute(pos, 3));
            spikes.ComputeVertexNormals();
            return (mat, spikes);
        }
    }
}
