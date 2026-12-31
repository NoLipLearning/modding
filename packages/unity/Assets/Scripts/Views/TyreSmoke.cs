using System;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    using Js = PaidLeave.Town.Js;
    using Style = PaidLeave.Town.Style;
    using Terrain = PaidLeave.Town.Terrain;
    using ToonOpts = PaidLeave.Town.ToonOpts;

    /// Pale smoke off the back tyres of a sliding car. Drawn only.
    public sealed class TyreSmoke
    {
        /// Seconds between puffs from one car: a wisp off each back wheel, not a fog bank.
        const double EVERY = 0.09;

        /// Puffs of smoke somebody else moves (they stop at walls), in place of the lumps here. At most 44.
        public interface IPuffs
        {
            Object3D Mesh { get; }
            void Add(double x, double y, double z, double up, double vx, double vz, double r, double grow, double life, int color);
            /// `eye`: where it is seen from, or null.
            void Update(double dt, Vector3 eye);
            void Clear();
            int Count();
        }

        /// One puff: a handful of balls run together, like a cloud in a comic. About a metre across the middle.
        public static BufferGeometry Cloud()
        {
            var balls = new[,]
            {
                { 0, 0, 0, 0.66 }, { 0.52, -0.08, 0.12, 0.44 }, { -0.5, -0.02, 0.2, 0.46 }, { 0.08, -0.12, -0.52, 0.46 },
                { -0.12, 0.42, -0.08, 0.46 }, { 0.26, 0.24, 0.42, 0.4 }, { -0.16, -0.3, 0.44, 0.4 },
            };
            var p = new IcosahedronGeometry(1, 1).attributes.position;
            var pos = new float[balls.GetLength(0) * p.count * 3];
            var nor = new float[pos.Length];
            var at = 0;
            for (var b = 0; b < balls.GetLength(0); b++)
            {
                double x = balls[b, 0], y = balls[b, 1], z = balls[b, 2], r = balls[b, 3];
                for (var i = 0; i < p.count; i++, at += 3)
                {
                    (pos[at], pos[at + 1], pos[at + 2]) = ((float)(x + p.GetX(i) * r), (float)(y + p.GetY(i) * r), (float)(z + p.GetZ(i) * r));
                    (nor[at], nor[at + 1], nor[at + 2]) = ((float)p.GetX(i), (float)p.GetY(i), (float)p.GetZ(i));
                }
            }
            var g = new BufferGeometry();
            g.SetAttribute("position", new BufferAttribute(pos, 3));
            g.SetAttribute("normal", new BufferAttribute(nor, 3));
            return g;
        }

        /// The browser's own puffs (`smokePuffs.ts`), without the water that blows them apart: nothing sprays tyre smoke.
        sealed class Lumps : IPuffs
        {
            /// Per puff: x y z vx vy vz r0 r1 age life.
            const int W = 10;
            readonly int max;
            readonly float[] a, tint;
            int n;
            readonly InstancedMesh mesh;
            readonly Matrix4 m4 = new Matrix4();
            readonly Vector3 p = new Vector3(), s = new Vector3(), UP = new Vector3(0, 1, 0);
            readonly Quaternion q = new Quaternion();
            readonly Color c = new Color();

            public Lumps(int max)
            {
                this.max = max;
                a = new float[max * W];
                tint = new float[max * 3];
                var mat = Style.ToonUnique(new ToonOpts { color = 0xffffff, raw = true, smooth = true, emissive = 0x2c2e32 });
                mesh = new InstancedMesh(Cloud(), mat, max) { name = "smokePuffs" };
                var white = new float[max * 3];
                Array.Fill(white, 1f);
                mesh.instanceColor = new BufferAttribute(white, 3);
                mesh.frustumCulled = false;
                mesh.castShadow = false;
                mesh.receiveShadow = false;
                mesh.visible = false;
                mesh.count = 0;
            }

            public Object3D Mesh => mesh;

            public void Add(double x, double y, double z, double up, double vx, double vz, double r, double grow, double life, int color)
            {
                if (n >= max) return;
                var o = n * W;
                (a[o], a[o + 1], a[o + 2], a[o + 3], a[o + 4]) = ((float)x, (float)y, (float)z, (float)vx, (float)up);
                (a[o + 5], a[o + 6], a[o + 7], a[o + 8], a[o + 9]) = ((float)vz, (float)r, (float)grow, 0, (float)life);
                c.Set(color).ToArray(tint, n * 3);
                n++;
            }

            public void Update(double dt, Vector3 eye)
            {
                for (var i = 0; i < n; i++)
                {
                    var o = i * W;
                    a[o + 8] = (float)(a[o + 8] + dt);
                    if (a[o + 8] >= a[o + 9])
                    {
                        n--;
                        Array.Copy(a, n * W, a, o, W);
                        Array.Copy(tint, n * 3, tint, i * 3, 3);
                        i--;
                        continue;
                    }
                    // It loses its push quickly and then only drifts.
                    var slow = Math.Exp(-0.9 * dt);
                    for (var k = 0; k < 3; k++)
                    {
                        a[o + k] = (float)(a[o + k] + a[o + 3 + k] * dt);
                        a[o + 3 + k] = (float)(a[o + 3 + k] * slow);
                    }
                    a[o] = (float)(a[o] + 0.18 * dt);
                    a[o + 1] = (float)(a[o + 1] + 0.05 * dt);
                }
                mesh.visible = n > 0;
                mesh.count = n;
                if (n == 0) return;
                for (var i = 0; i < n; i++)
                {
                    var o = i * W;
                    var k = (double)a[o + 8] / a[o + 9];
                    // Swells fast, hangs, then shrinks away to nothing instead of fading (one material for all).
                    var r = (a[o + 6] + ((double)a[o + 7] - a[o + 6]) * (1 - Math.Pow(1 - k, 2.5))) * Math.Min(1, (1 - k) * 3.2) * Math.Min(1, k * 14);
                    var off = 9.0;
                    if (eye != null)
                    {
                        double dx = a[o] - eye.x, dy = a[o + 1] - eye.y, dz = a[o + 2] - eye.z;
                        off = Math.Sqrt(dx * dx + dy * dy + dz * dz);
                    }
                    var room = Math.Min(1, Math.Max(0, off - 1.3) / (r * 2.4 + 0.3));
                    // Each turned its own way (its size to come is as good a number as any), and rolling slowly.
                    q.SetFromAxisAngle(UP, a[o + 7] * 97.0 + a[o + 8] * 0.25);
                    m4.Compose(p.Set(a[o], a[o + 1], a[o + 2]), q, s.Set(r * room, r * 0.86 * room, r * room));
                    mesh.SetMatrixAt(i, m4);
                }
                Array.Copy(tint, mesh.instanceColor.array, n * 3);
                mesh.instanceColor.needsUpdate = true;
                mesh.instanceMatrix.needsUpdate = true;
            }

            public void Clear()
            {
                n = 0;
                mesh.count = 0;
                mesh.visible = false;
            }

            public int Count() => n;
        }

        readonly IPuffs puffs;
        double last = -1, was = -1;
        readonly Vector3 seen = new Vector3();

        public TyreSmoke(Object3D parent, IPuffs lent = null)
        {
            puffs = lent ?? new Lumps(44);
            puffs.Mesh.name = "tyreSmoke";
            parent.Add(puffs.Mesh);
        }

        public void From(double carX, double carZ, double yaw, double t)
        {
            if (t < last) last = -1;
            if (t - last < EVERY) return;
            last = t;
            double s = Math.Sin(yaw), c = Math.Cos(yaw);
            for (var w = 0; w < 2; w++)
            {
                var side = w == 0 ? -0.8 : 0.8;
                var x = carX - s * 1.42 + c * side;
                var z = carZ - c * 1.42 - s * side;
                var up = 0.5 + Js.Random() * 0.4;
                var vx = (Js.Random() - 0.5) * 0.8;
                var vz = (Js.Random() - 0.5) * 0.8;
                var grow = 0.4 + Js.Random() * 0.2;
                var life = 0.7 + Js.Random() * 0.5;
                puffs.Add(x, Terrain.GroundY(x, z) + 0.12, z, up, vx, vz, 0.16, grow, life, 0xc3c6ca);
            }
        }

        public void Apply(double t, Vector3 eye = null)
        {
            var dt = t - was;
            was = t;
            // A replay jumped or went back: start clean.
            if (dt < 0 || dt > 0.5)
            {
                puffs.Clear();
                return;
            }
            if (puffs.Count() != 0) puffs.Update(dt, eye == null ? null : seen.Set(eye.x, 1.3, eye.z));
        }

        public void Clear()
        {
            last = was = -1;
            puffs.Clear();
        }
    }
}
