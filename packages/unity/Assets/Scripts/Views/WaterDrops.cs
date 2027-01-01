using System;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    /// Water in the air: drops that are thrown, fall under gravity on their own, and burst where they land.
    /// A stream is just a lot of them close together, so when the nozzle swings the stream bends behind it
    /// as a real one does. One draw however many there are, and never more than `max` of them.
    public sealed class WaterDrops : IDrops
    {
        // Per drop: x y z vx vy vz r, seconds left, 1 if it is only spray, age.
        const int W = 10;
        readonly int max;
        readonly float[] a;
        int n;
        int salt = 1;
        readonly Action<double, double, double, double> landed;
        readonly InstancedMesh mesh;
        readonly Matrix4 m4 = new Matrix4();
        readonly Vector3 p = new Vector3(), s = new Vector3(), dir = new Vector3();
        readonly Quaternion q = new Quaternion();
        static readonly Vector3 FWD = new Vector3(0, 0, 1);

        public Object3D Mesh => mesh;

        /// `landed`: where a thrown drop (not one of a burst) ends up, and how fat it was.
        public WaterDrops(int max, Action<double, double, double, double> landed = null)
        {
            this.max = max;
            this.landed = landed;
            a = new float[max * W];
            var mat = Liquid.LiquidMaterial(new Color(Liquid.LIQUID.water.air), true);
            mesh = new InstancedMesh(new IcosahedronGeometry(1, 2), mat, max);
            mesh.name = "waterDrops";
            mesh.frustumCulled = false;
            mesh.castShadow = false;
            mesh.visible = false;
            mesh.count = 0;
        }

        double Rnd()
        {
            salt = (int)((salt * 16807L) % 2147483647);
            return salt / 2147483647.0;
        }

        void Put(double x, double y, double z, double vx, double vy, double vz, double r, double left, double spray)
        {
            if (n >= max) return;
            var o = n * W;
            a[o] = (float)x; a[o + 1] = (float)y; a[o + 2] = (float)z;
            a[o + 3] = (float)vx; a[o + 4] = (float)vy; a[o + 5] = (float)vz;
            a[o + 6] = (float)r; a[o + 7] = (float)left; a[o + 8] = (float)spray;
            // The age is the last of them.
            a[o + 9] = 0;
            n++;
        }

        public void Throw(double x, double y, double z, double vx, double vy, double vz, double r, double until = 9) => Put(x, y, z, vx, vy, vz, r, until, 0);

        public void Burst(double x, double y, double z, int count, double speed, double r = 0.03)
        {
            for (var i = 0; i < count; i++)
            {
                var w = Rnd() * Math.PI * 2;
                var @out = speed * (0.25 + 0.75 * Rnd());
                var up = speed * (0.5 + Rnd());
                Put(x, Math.Max(0.03, y), z, Math.Cos(w) * @out, up, Math.Sin(w) * @out, r * (0.5 + Rnd()), 1.2, 1);
            }
        }

        public void Update(double dt, Vector3 eye = null)
        {
            for (var i = 0; i < n; i++)
            {
                var o = i * W;
                a[o + 7] = (float)(a[o + 7] - dt);
                a[o + 9] = (float)(a[o + 9] + dt);
                a[o + 4] = (float)(a[o + 4] - Sim.Water.GRAVITY * dt);
                for (var k = 0; k < 3; k++) a[o + k] = (float)(a[o + k] + a[o + 3 + k] * dt);
                if (a[o + 7] > 0 && a[o + 1] > 0) continue;
                var spray = a[o + 8];
                double x = a[o], y = Math.Max(0, a[o + 1]), z = a[o + 2], r = a[o + 6];
                // The last one takes its place.
                n--;
                Array.Copy(a, n * W, a, o, W);
                i--;
                if (spray == 0) landed?.Invoke(x, y, z, r);
            }
            mesh.visible = n > 0;
            mesh.count = n;
            if (n == 0) return;
            for (var i = 0; i < n; i++)
            {
                var o = i * W;
                dir.Set(a[o + 3], a[o + 4], a[o + 5]);
                var v = dir.Length();
                q.SetFromUnitVectors(FWD, v > 1e-3 ? dir.DivideScalar(v) : FWD);
                // Thin and tight as it leaves, fatter as the air breaks it up.
                var off = eye != null ? Js.Hypot(a[o] - eye.x, a[o + 1] - eye.y, a[o + 2] - eye.z) : 9;
                var small = Math.Min(1, 0.12 + off * 0.3);
                var r = small * a[o + 6] * (a[o + 8] != 0 ? 1 : Math.Min(1, 0.45 + a[o + 9] * 1.1));
                // Drawn out along the way it is going, so a stream has no gaps in it.
                s.Set(r, r, r + small * a[o + 6] * v * Math.Max(0.2, 0.34 - a[o + 9] * 0.3));
                mesh.SetMatrixAt(i, m4.Compose(p.Set(a[o], a[o + 1], a[o + 2]), q, s));
            }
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
