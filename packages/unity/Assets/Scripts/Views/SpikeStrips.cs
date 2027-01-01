using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    using Style = PaidLeave.Town.Style;

    /// Spike strips on the road, drawn from each frame, plus the outline of where the one you are carrying will land.
    public sealed class SpikeStrips
    {
        /// Strips a scene can show at once (two per patrol car, two cars).
        const int MAX = 4;
        const double WIDTH = 0.32;

        readonly Group[] laid = new Group[MAX];
        readonly Mesh ghost;

        /// One strip, a metre long along +z, lying on the ground: a dark mat with two rows of steel spikes.
        static (BufferGeometry mat, BufferGeometry spikes) StripGeometry()
        {
            var mat = new BoxGeometry(WIDTH, 0.025, 1);
            mat.Translate(0, 0.0125, 0.5);
            var pos = new List<double>();
            const int n = 10;
            var corner = new double[3, 2];
            for (var i = 0; i < n; i++)
                for (var side = -1; side <= 1; side += 2)
                {
                    var z = (i + 0.5) / n;
                    var x = side * 0.09 + (i % 2 != 0 ? 0.02 : -0.02);
                    // A thin three-sided spike.
                    const double r = 0.012, h = 0.07;
                    for (var k = 0; k < 3; k++) (corner[k, 0], corner[k, 1]) = (x + Math.Cos(k * 2.094) * r, z + Math.Sin(k * 2.094) * r * 0.25);
                    for (var k = 0; k < 3; k++)
                    {
                        var j = (k + 1) % 3;
                        pos.AddRange(new[] { corner[k, 0], 0.025, corner[k, 1], corner[j, 0], 0.025, corner[j, 1], x, 0.025 + h, z });
                    }
                }
            var spikes = new BufferGeometry();
            spikes.SetAttribute("position", new Float32BufferAttribute(pos, 3));
            spikes.ComputeVertexNormals();
            return (mat, spikes);
        }

        public SpikeStrips(Object3D scene)
        {
            var root = new Group { name = "spikeStrips" };
            scene.Add(root);
            var (mat, spikes) = StripGeometry();
            var matMat = Style.Toon(0x15171a);
            var steel = Style.Toon(0xc9ced6);
            for (var i = 0; i < MAX; i++)
            {
                var g = new Group();
                g.Add(new Mesh(mat, matMat), new Mesh(spikes, steel));
                g.visible = false;
                root.Add(g);
                laid[i] = g;
            }
            ghost = new Mesh(mat, new MeshBasicMaterial { color = new Color(0x7fe0ff), transparent = true, opacity = 0.45, depthWrite = false });
            ghost.visible = false;
            ghost.name = "stripGhost";
            root.Add(ghost);
        }

        static void Place(Object3D o, XZ a, XZ b, double y)
        {
            var dx = b.x - a.x;
            var dz = b.z - a.z;
            o.position.Set(a.x, y, a.z);
            o.rotation.y = Math.Atan2(dx, dz);
            o.scale.Set(1, 1, Math.Sqrt(dx * dx + dz * dz));
            o.visible = true;
        }

        /// The strips lying on the road in this frame.
        public void Apply(IReadOnlyList<FrameStrips> strips)
        {
            for (var i = 0; i < MAX; i++)
            {
                if (strips != null && i < strips.Count) Place(laid[i], strips[i].a, strips[i].b, 0.012);
                else laid[i].visible = false;
            }
        }

        /// The outline of where a carried strip will land, from one end to the other; nulls: no outline.
        public void SetGhost(XZ a, XZ b)
        {
            if (a != null) Place(ghost, a, b, 0.03);
            else ghost.visible = false;
        }
        /// No outline, for `null`.
        public void SetGhost(FrameStrips s)
        {
            if (s != null) Place(ghost, s.a, s.b, 0.03);
            else ghost.visible = false;
        }

        /// Strips shown, and whether the outline is (tests).
        public (int laid, bool ghost) Shown()
        {
            var n = 0;
            foreach (var g in laid) if (g.visible) n++;
            return (n, ghost.visible);
        }
    }
}
