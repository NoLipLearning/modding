using System;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    using Js = PaidLeave.Town.Js;
    using Terrain = PaidLeave.Town.Terrain;

    /// Lumps of lawn thrown up behind the back wheels of a car crossing one. Drawn only.
    public sealed class Clods
    {
        const int MAX = 70;
        const double LIFE = 1.6;
        struct Clod { public bool set; public double t, x, z, vx, vy, vz, r; }

        readonly InstancedMesh mesh;
        readonly Clod[] list = new Clod[MAX];
        int n;
        double last = -1;
        readonly Object3D o = new Object3D();

        public Clods(Object3D parent)
        {
            mesh = new InstancedMesh(new IcosahedronGeometry(0.075, 0), new MeshLambertMaterial { color = new Color(0xffffff) }, MAX)
            {
                name = "clods", frustumCulled = false, count = 0,
            };
            Color mud = new Color(0x4a2f18), grass = new Color(0x4d7a35);
            for (var i = 0; i < MAX; i++) mesh.SetColorAt(i, i % 3 != 0 ? mud : grass);
            parent.Add(mesh);
        }

        public void Throw(double carX, double carZ, double yaw, double speed, double t)
        {
            if (Math.Abs(t - last) < 0.02) return;
            last = t;
            double s = Math.Sin(yaw), c = Math.Cos(yaw);
            for (var w = 0; w < 2; w++)
            {
                var side = w == 0 ? -0.8 : 0.8;
                var back = speed * 0.25 + 1 + Js.Random() * 2;
                var vx = -s * back + (Js.Random() - 0.5) * 2;
                var vz = -c * back + (Js.Random() - 0.5) * 2;
                var vy = 2.4 + Js.Random() * 2.4;
                var r = Js.Random() * 6;
                list[n++ % MAX] = new Clod { set = true, t = t, x = carX - s * 1.6 + c * side, z = carZ - c * 1.6 - s * side, vx = vx, vz = vz, vy = vy, r = r };
            }
        }

        public void Apply(double t)
        {
            if (n == 0) return;
            for (var i = 0; i < MAX; i++)
            {
                var k = list[i];
                var age = k.set ? t - k.t : -1;
                if (!k.set || age < 0 || age > LIFE) o.scale.SetScalar(0);
                else
                {
                    var land = (k.vy + Math.Sqrt(k.vy * k.vy + 19.6 * 0.15)) / 9.8;
                    var a = Math.Min(age, land);
                    var x = k.x + k.vx * a;
                    var z = k.z + k.vz * a;
                    o.position.Set(x, Terrain.GroundY(x, z) + Math.Max(0.03, 0.15 + k.vy * a - 4.9 * a * a), z);
                    o.rotation.Set(k.r + a * 7, k.r, a * 5);
                    o.scale.SetScalar(Math.Min(1, (LIFE - age) * 3) * (0.6 + i % 5 * 0.2));
                }
                o.UpdateMatrix();
                mesh.SetMatrixAt(i, o.matrix);
            }
            mesh.count = MAX;
            mesh.instanceMatrix.needsUpdate = true;
            if (n != 0 && t - last > LIFE)
            {
                n = 0;
                mesh.count = 0;
                Array.Clear(list, 0, MAX);
            }
        }
    }
}
