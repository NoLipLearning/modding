// Was render/fabricFlecks.ts.
using System;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.People
{
    /// Short flecks of thread in the garment colour. One batch across all bodies.
    public sealed class FabricFlecks
    {
        const int Max = 48;
        sealed class Fleck { public readonly Vector3 p = new Vector3(), v = new Vector3(); public double life, spin, length; public readonly Color color = new Color(); }
        readonly Fleck[] pool = new Fleck[Max];
        readonly InstancedMesh batch;
        readonly Object3D transform = new Object3D();
        int next;

        public FabricFlecks(Object3D scene)
        {
            for (var i = 0; i < Max; i++) pool[i] = new Fleck();
            batch = new InstancedMesh(new BoxGeometry(1, 1, 1), new MeshBasicMaterial(), Max) { count = 0, frustumCulled = false };
            scene.Add(batch);
        }

        public void Start(Vector3 at, Vector3 normal, uint seed, int tint, double amount)
        {
            double Rand(int i) => Liquid.Hash32(seed, i) % 10000 / 10000.0;
            for (var j = 0; j < Math.Min(10, Js.Round(amount * 10)); j++)
            {
                var f = pool[next++ % Max];
                double angle = j * 2.4 + Rand(j), v = 0.6 + Rand(j + 20);
                f.p.Copy(at);
                f.v.Set(Math.Cos(angle) * v, Math.Sin(angle) * v + 0.48, 0.2 * Rand(j + 40)).AddScaledVector(normal, 0.55);
                f.spin = angle;
                f.length = 0.005 + 0.011 * Rand(j + 81);
                f.life = 0.17 + Rand(j + 60) * 0.13;
                f.color.SetHex(tint).MultiplyScalar(j % 2 != 0 ? 0.34 : 1.25);
            }
        }

        public void Update(double dt)
        {
            var n = 0;
            foreach (var f in pool)
            {
                if (f.life <= 0) continue;
                f.life -= dt;
                if (f.life <= 0) continue;
                f.p.AddScaledVector(f.v, dt);
                f.v.y -= dt * 5.5;
                transform.position.Copy(f.p);
                var s = Math.Min(1, f.life * 9);
                transform.scale.Set(f.length * s, 0.002 * s, 0.0015 * s);
                transform.rotation.Set(f.life * 6, f.spin, f.spin + f.life * 14);
                transform.UpdateMatrix();
                batch.SetMatrixAt(n, transform.matrix);
                batch.SetColorAt(n++, f.color);
            }
            batch.count = n;
            if (n == 0) return;
            batch.instanceMatrix.needsUpdate = true;
            batch.instanceColor.needsUpdate = true;
        }

        public void Reset()
        {
            foreach (var f in pool) f.life = 0;
            next = batch.count = 0;
        }
    }
}
