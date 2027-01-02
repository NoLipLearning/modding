// Was render/bloodTrail.ts.
using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.People
{
    /// The blood trail behind a wounded person on the move. The rules say where each drop falls (a `drip` event), so both co-op players and
    /// the replay see the same trail. One instanced mesh, so a long trail costs one draw call.
    public sealed class BloodTrail
    {
        public const int Max = 400;
        static readonly Quaternion flat = new Quaternion().SetFromAxisAngle(new Vector3(1, 0, 0), -Math.PI / 2);
        static readonly Vector3 up = new Vector3(0, 0, 1);
        readonly InstancedMesh mesh;
        readonly Func<double> amount;
        int used;

        public BloodTrail(Object3D scene, BufferGeometry blob, Material material, Func<double> amount)
        {
            this.amount = amount;
            mesh = new InstancedMesh(blob, material, Max) { count = 0, frustumCulled = false, receiveShadow = true };
            scene.Add(mesh);
        }

        /// Draws drop number `n` (from the event) at a place on the ground, `size` metres across.
        public void Drop(double x, double z, double size, double n)
        {
            if (amount() == 0) return;
            var i = used++ % Max;
            // Turned and stretched by the drop's number, so the same trail always looks the same.
            var q = flat.Clone().Multiply(new Quaternion().SetFromAxisAngle(up, n * 2.399));
            Terrain.LayOnHill(q, x, z);
            var s = size * (amount() > 0.5 ? 1 : 0.7);
            mesh.SetMatrixAt(i, new Matrix4().Compose(new Vector3(x, Terrain.GroundY(x, z) + 0.009 + n % 5 * 0.0006, z), q, new Vector3(s * (1 + n % 3 * 0.25), s, 1)));
            mesh.count = Math.Min(used, Max);
            mesh.instanceMatrix.needsUpdate = true;
        }
        public void Reset() => used = mesh.count = 0;
        public int Count => mesh.count;
    }

    /// Where a body was wounded (the exit side), on the limb it is stuck to.
    public struct WoundSpot { public Object3D pivot; public Vector3 local; }

    /// The pools that spread under whoever lies there bleeding.
    public sealed class BloodPools
    {
        const int Limit = 48;
        sealed class Pool { public Mesh m; public double max, rate, age; }
        readonly Object3D scene;
        readonly Material blood;
        readonly BufferGeometry outline = Outline();
        readonly List<Pool> pools = new List<Pool>();
        int next;

        public BloodPools(Object3D scene, Material blood) => (this.scene, this.blood) = (scene, blood);

        /// Starts a pool that grows from under the lowest wound near the body (or from `x`, `z` when there is none), faster and wider the
        /// more the person is bleeding.
        public void Start(IReadOnlyList<WoundSpot> wounds, double x, double z, double max, double bleed, double amount)
        {
            var slot = next++ % Limit;
            double ox = x, oz = z, low = 0.6 + Terrain.GroundY(x, z);
            if (wounds != null)
                foreach (var w in wounds)
                {
                    var at = w.pivot.LocalToWorld(w.local.Clone());
                    if (at.y < low && Js.Hypot(at.x - ox, at.z - oz) < 1.3) (low, x, z) = (at.y, at.x, at.z);
                }
            if (slot == pools.Count)
            {
                pools.Add(new Pool { m = new Mesh(outline, blood) });
                scene.Add(pools[slot].m);
            }
            var p = pools[slot];
            // Vary the silhouette without a new geometry or an ever higher stack of decals.
            p.m.rotation.Set(-Math.PI / 2, 0, (x * 7.17 + z * 3.1) % (Math.PI * 2));
            Terrain.LayOnHill(p.m.quaternion, x, z);
            p.m.position.Set(x, Terrain.GroundY(x, z) + 0.011 + slot % 8 * 0.0005, z);
            p.m.scale.SetScalar(0.05);
            var k = Math.Min(3, Math.Max(0.4, bleed));
            (p.max, p.rate, p.age) = (max * (0.8 + 0.12 * k) * (amount > 0.5 ? 1 : 0.5), 0.025 + 0.025 * k, 0);
        }

        /// By how old it is and in whole ticks, so it is as wide at any moment however the pictures fall.
        public void Update(double dt)
        {
            foreach (var p in pools)
            {
                p.age += dt;
                p.m.scale.SetScalar(Math.Min(p.max, 0.05 + Math.Floor(p.age * 30 + 1e-7) * p.rate / 30));
            }
        }
        public void Reset()
        {
            foreach (var p in pools) p.m.RemoveFromParent();
            pools.Clear();
            next = 0;
        }
        public int Count => pools.Count;
        public IEnumerable<double> Widths { get { foreach (var p in pools) yield return p.m.scale.x; } }

        /// One shared silhouette. Whole waves round it close the rim at the seam and are the same on every replay.
        static BufferGeometry Outline()
        {
            var g = new CircleGeometry(1, 64);
            var p = g.attributes.position;
            for (var i = 1; i < p.count; i++)
            {
                var t = (i - 1) * Math.PI * 2 / 64;
                var r = 0.95 + 0.08 * Math.Sin(3 * t) + 0.052 * Math.Cos(5 * t) + 0.035 * Math.Sin(9 * t) + 0.022 * Math.Cos(14 * t);
                p.SetXY(i, Math.Cos(t) * r * 1.09, Math.Sin(t) * r * 0.91);
            }
            g.ComputeBoundingSphere();
            return g;
        }
    }
}
