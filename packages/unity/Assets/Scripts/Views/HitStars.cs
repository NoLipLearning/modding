using System;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    using Mesh = PaidLeave.Three.Mesh;
    using Side = PaidLeave.Three.Side;

    /// The star that shows where a fist landed: up for a sixth of a second, facing whoever is looking (render/hitStars.ts).
    public sealed class HitStars
    {
        /// How long a star is up (seconds), how many can be up at once, and its size when it bursts (metres).
        const double LASTS = 0.16, SIZE = 0.085;
        const int POOL = 4;

        readonly Mesh[] meshes = new Mesh[POOL];
        readonly double[] since = new double[POOL];
        int next;

        /// A comic burst: ten points, every other one short.
        static ShapeGeometry Burst()
        {
            var s = new Shape();
            for (var i = 0; i < 20; i++)
            {
                var r = i % 2 != 0 ? 0.38 : 0.8 + i % 3 * 0.12;
                var a = i / 20.0 * Math.PI * 2;
                if (i != 0) s.LineTo(Math.Cos(a) * r, Math.Sin(a) * r);
                else s.MoveTo(Math.Cos(a) * r, Math.Sin(a) * r);
            }
            return new ShapeGeometry(s);
        }

        public HitStars(Object3D scene)
        {
            var geo = Burst();
            for (var i = 0; i < POOL; i++)
            {
                var m = new Mesh(geo, new MeshBasicMaterial { color = new Color(0xfff3c0), transparent = true, side = Side.Double, depthWrite = false });
                m.visible = false;
                m.name = "hitStar";
                scene.Add(m);
                meshes[i] = m;
                since[i] = double.NegativeInfinity;
            }
        }

        public void Add(double t, Vector3 at)
        {
            var i = next++ % POOL;
            since[i] = t;
            meshes[i].position.Copy(at);
            meshes[i].rotation.z = 0;
        }

        /// `t`: call seconds, so it plays the same in the video, forwards or after a jump.
        public void Update(double t, Object3D eye)
        {
            for (var i = 0; i < POOL; i++)
            {
                var m = meshes[i];
                var k = (t - since[i]) / LASTS;
                m.visible = k >= 0 && k < 1;
                if (!m.visible) continue;
                m.quaternion.Copy(eye.quaternion);
                m.scale.SetScalar(SIZE * (0.45 + 0.55 * Math.Sqrt(k)));
                m.material.opacity = 1 - k * k;
            }
        }

        /// How many are showing (for tests).
        public int Up()
        {
            var n = 0;
            foreach (var m in meshes) if (m.visible) n++;
            return n;
        }
    }
}
