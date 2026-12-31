using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    /// Smoke and steam: what something else can stand in for (`elsewhere.puffs` in the browser).
    public interface IPuffs
    {
        InstancedMesh Mesh { get; }
        void Add(double x, double y, double z, double up = 0.6, double vx = 0, double vz = 0, double r = 0.25, double grow = 1.4, double life = 6, double color = 0xd8dadc);
        /// `cuts`: water that blows them apart. `eye`: where it is seen from. A puff that would swallow the camera shrinks out of its way.
        void Update(double dt, Vector3 eye = null, List<Cut> cuts = null);
        void Clear();
        int Count();
    }

    /// Smoke and steam as fat cartoon puffs that rise, swell, drift and hang about. Solid ones:
    /// you see round them, not through them, and they get the same ink line as everything else. They are
    /// lit like everything else too (white steam does not glow at night) and there are never more than `max`.
    public sealed class SmokePuffs : IPuffs
    {
        // Per puff: x y z vx vy vz r0 r1 age life.
        const int W = 10;
        readonly int max;
        readonly float[] a, tint;
        int n;
        readonly InstancedMesh mesh;
        readonly Matrix4 m4 = new Matrix4();
        readonly Vector3 p = new Vector3(), s = new Vector3(), UP = new Vector3(0, 1, 0);
        readonly Quaternion q = new Quaternion();
        readonly Color c = new Color();

        public SmokePuffs(int max)
        {
            this.max = max;
            a = new float[max * W];
            tint = new float[max * 3];
            var mat = Style.ToonUnique(new ToonOpts { color = 0xffffff, raw = true, smooth = true, emissive = 0x2c2e32 });
            mesh = new InstancedMesh(Cloud(), mat, max);
            mesh.name = "smokePuffs";
            var white = new float[max * 3];
            Array.Fill(white, 1f);
            mesh.instanceColor = new BufferAttribute(white, 3);
            mesh.frustumCulled = false;
            mesh.castShadow = false;
            mesh.receiveShadow = false;
            mesh.visible = false;
            mesh.count = 0;
        }

        public InstancedMesh Mesh => mesh;

        static readonly double[,] Balls =
        {
            { 0, 0, 0, 0.66 }, { 0.52, -0.08, 0.12, 0.44 }, { -0.5, -0.02, 0.2, 0.46 }, { 0.08, -0.12, -0.52, 0.46 },
            { -0.12, 0.42, -0.08, 0.46 }, { 0.26, 0.24, 0.42, 0.4 }, { -0.16, -0.3, 0.44, 0.4 },
        };

        /// One puff: a handful of balls run together, like a cloud in a comic. About a metre across the middle.
        public static BufferGeometry Cloud()
        {
            var pos = new List<double>();
            var nor = new List<double>();
            for (var b = 0; b < Balls.GetLength(0); b++)
            {
                double x = Balls[b, 0], y = Balls[b, 1], z = Balls[b, 2], r = Balls[b, 3];
                var at = new IcosahedronGeometry(1, 1).attributes.position;
                for (var i = 0; i < at.count; i++)
                {
                    pos.Add(x + at.GetX(i) * r); pos.Add(y + at.GetY(i) * r); pos.Add(z + at.GetZ(i) * r);
                    nor.Add(at.GetX(i)); nor.Add(at.GetY(i)); nor.Add(at.GetZ(i));
                }
            }
            var g = new BufferGeometry();
            g.SetAttribute("position", new Float32BufferAttribute(pos, 3));
            g.SetAttribute("normal", new Float32BufferAttribute(nor, 3));
            return g;
        }

        public void Add(double x, double y, double z, double up = 0.6, double vx = 0, double vz = 0, double r = 0.25, double grow = 1.4, double life = 6, double color = 0xd8dadc)
        {
            if (n >= max) return;
            var o = n * W;
            a[o] = (float)x; a[o + 1] = (float)y; a[o + 2] = (float)z;
            a[o + 3] = (float)vx; a[o + 4] = (float)up; a[o + 5] = (float)vz;
            a[o + 6] = (float)r; a[o + 7] = (float)grow; a[o + 8] = 0; a[o + 9] = (float)life;
            c.Set(color).ToArray(tint, n * 3);
            n++;
        }

        public void Update(double dt, Vector3 eye = null, List<Cut> cuts = null)
        {
            for (var i = 0; i < n; i++)
            {
                var o = i * W;
                a[o + 8] = (float)(a[o + 8] + dt);
                if (cuts != null && cuts.Count > 0 && dt > 0)
                {
                    var wet = WaterCuts.WetAt(cuts, a[o], a[o + 1], a[o + 2], 2.1);
                    if (wet.k > 0)
                    {
                        // Shouldered out of the way, and gone sooner for it.
                        a[o + 3] = (float)(a[o + 3] + wet.x * wet.k * 26 * dt);
                        a[o + 5] = (float)(a[o + 5] + wet.z * wet.k * 26 * dt);
                        a[o + 8] = (float)Math.Max(a[o + 8], Math.Min(a[o + 9] * 0.8, a[o + 8] + wet.k * 14 * dt));
                    }
                }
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
                double k = (double)a[o + 8] / a[o + 9];
                // Swells fast, hangs, then shrinks away to nothing instead of fading (one material for all).
                var r =
                    (a[o + 6] + ((double)a[o + 7] - a[o + 6]) * (1 - Math.Pow(1 - k, 2.5))) *
                    Math.Min(1, (1 - k) * 3.2) *
                    Math.Min(1, k * 14);
                double off = 9;
                if (eye != null)
                {
                    double dx = a[o] - eye.x, dy = a[o + 1] - eye.y, dz = a[o + 2] - eye.z;
                    off = Math.Sqrt(dx * dx + dy * dy + dz * dz);
                }
                var room = Math.Min(1, Math.Max(0, off - 1.3) / (r * 2.4 + 0.3));
                // Each turned its own way (its size to come is as good a number as any), and rolling slowly.
                q.SetFromAxisAngle(UP, (double)a[o + 7] * 97 + a[o + 8] * 0.25);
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
}
