using System;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    using Terrain = PaidLeave.Town.Terrain;

    /// Rubber left on the road by hard stops and fast turns: thin dark strips laid behind the rear tyres. One instanced mesh holds
    /// them all; when it is full the oldest strips are reused. Drawn only.
    public sealed class SkidMarks
    {
        public const int SKID_CAP = 600;
        /// Where every wheel leaves its own, up to three on top of each other for the darkest.
        const int MANY = 1800;
        const double Y = 0.024;
        /// One layer of rubber of those that are laid on top of each other.
        const double THIN = 0.34;
        /// A gap longer than this (m) between two readings starts a fresh strip instead of a long streak.
        const double MAX_SEG = 2.5;

        /// Where the two rear tyres were in the last picture.
        public sealed class Rear { public bool on; public double x0, z0, x1, z1; }

        readonly InstancedMesh mesh;
        readonly bool mud;
        readonly int cap;
        int next;
        readonly Matrix4 m4 = new Matrix4();
        readonly Quaternion q = new Quaternion();
        readonly Vector3 up = new Vector3(0, 1, 0), pos = new Vector3(), scale = new Vector3(1, 1, 1);

        /// `mud`: brown ruts in a lawn instead of rubber on the road. `many`: every wheel leaves its own (somebody else moves the cars).
        public SkidMarks(Object3D parent, bool mud = false, bool many = false)
        {
            this.mud = mud;
            var geo = new PlaneGeometry(mud ? 0.3 : 0.2, 1);
            geo.RotateX(-Math.PI / 2);
            var mat = new MeshBasicMaterial
            {
                color = new Color(mud ? 0x3a2412 : 0x0c0c0c),
                transparent = true,
                opacity = mud ? 0.9 : many ? THIN : 0.5,
                depthWrite = false,
                polygonOffset = true,
                polygonOffsetFactor = -2,
            };
            cap = many ? MANY : SKID_CAP;
            mesh = new InstancedMesh(geo, mat, cap) { name = mud ? "lawnRuts" : "skidMarks", count = 0, frustumCulled = false, renderOrder = -1 };
            parent.Add(mesh);
        }

        void Strip(double ax, double az, double bx, double bz, double wide = 1, double over = 0.04)
        {
            var dx = bx - ax;
            var dz = bz - az;
            var len = Math.Sqrt(dx * dx + dz * dz);
            if (len < 0.02 || len > MAX_SEG) return;
            q.SetFromAxisAngle(up, Math.Atan2(dx, dz));
            pos.Set((ax + bx) / 2, Y, (az + bz) / 2);
            pos.y += Terrain.GroundY(pos.x, pos.z);
            Terrain.LayOnHill(q, pos.x, pos.z);
            scale.Set(wide, 1, len + over);
            mesh.SetMatrixAt(next, m4.Compose(pos, q, scale));
            next = (next + 1) % cap;
            mesh.count = Math.Max(mesh.count, next == 0 ? cap : next);
            mesh.instanceMatrix.needsUpdate = true;
        }

        /// Keeps in `was` where a car's rear tyres are; strips are laid from the last picture's while `on`.
        public void Track(XZ at, double yaw, bool on, Rear was)
        {
            if (!on)
            {
                was.on = false;
                return;
            }
            var s = Math.Sin(yaw);
            var k = Math.Cos(yaw);
            // The rear tyres in the car's own frame: x left 0.78 either side, z forward -1.42.
            double x0 = at.x + 0.78 * k + -1.42 * s, z0 = at.z - 0.78 * s + -1.42 * k;
            double x1 = at.x + -0.78 * k + -1.42 * s, z1 = at.z - -0.78 * s + -1.42 * k;
            if (was.on)
            {
                Strip(was.x0, was.z0, x0, z0);
                Strip(was.x1, was.z1, x1, z1);
            }
            (was.on, was.x0, was.z0, was.x1, was.z1) = (true, x0, z0, x1, z1);
        }

        /// One strip of a tyre this wide (m), the darker the harder it slid (0 to 1).
        public void Lay(double ax, double az, double bx, double bz, double dark, double wide)
        {
            for (var n = mud ? 1 : Math.Ceiling(dark * 3); n > 0; n--)
                Strip(ax, az, bx, bz, wide / (mud ? 0.3 : 0.2), 0.01);
        }

        /// How many strips are on the road now.
        public int Count() => mesh.count;

        public void Clear()
        {
            mesh.count = 0;
            next = 0;
        }
    }
}
