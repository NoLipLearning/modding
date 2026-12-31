using System;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using Js = PaidLeave.Town.Js;

namespace PaidLeave.CarPaint
{
    /// Rubber left on the road by hard stops and fast turns, or brown ruts in a lawn (skidMarks.ts): thin strips laid behind the tyres, all of
    /// them one draw. When it is full the oldest strips are used again.
    public sealed class SkidMarks
    {
        /// Rear tyres in the car's own frame (x left, z forward).
        static readonly (double x, double z)[] TYRES = { (0.78, -1.42), (-0.78, -1.42) };
        const double Y = 0.024, MAX_SEG = 2.5;
        static readonly Vector3 up = new Vector3(0, 1, 0);
        readonly InstancedMesh mesh;
        readonly bool mud;
        readonly int cap;
        int next;
        readonly Matrix4 m4 = new Matrix4();
        readonly Quaternion q = new Quaternion();
        readonly Vector3 pos = new Vector3(), scale = new Vector3(1, 1, 1);

        /// `layered`: every wheel leaves its own, up to three on top of each other for the darkest.
        public SkidMarks(Object3D parent, bool mud, bool layered)
        {
            this.mud = mud;
            cap = layered ? 1800 : 600;
            var geo = new PlaneGeometry(mud ? 0.3 : 0.2, 1);
            geo.RotateX(-Math.PI / 2);
            mesh = new InstancedMesh(geo, new MeshBasicMaterial
            {
                color = mud ? 0x3a2412 : 0x0c0c0c, transparent = true, opacity = mud ? 0.9 : layered ? 0.34 : 0.5, depthWrite = false, polygonOffset = true, polygonOffsetFactor = -2,
            }, cap) { name = mud ? "lawnRuts" : "skidMarks", count = 0, frustumCulled = false, renderOrder = -1 };
            parent.Add(mesh);
        }

        void Strip((double x, double z) a, (double x, double z) b, double wide = 1, double over = 0.04)
        {
            double dx = b.x - a.x, dz = b.z - a.z, length = Js.Hypot(dx, dz);
            if (length < 0.02 || length > MAX_SEG) return;
            q.SetFromAxisAngle(up, Math.Atan2(dx, dz));
            pos.Set((a.x + b.x) / 2, 0, (a.z + b.z) / 2);
            pos.y = Y + Terrain.GroundY(pos.x, pos.z);
            Terrain.LayOnHill(q, pos.x, pos.z);
            scale.Set(wide, 1, length + over);
            mesh.SetMatrixAt(next, m4.Compose(pos, q, scale));
            next = (next + 1) % cap;
            mesh.count = Math.Max(mesh.count, next == 0 ? cap : next);
            mesh.instanceMatrix.needsUpdate = true;
        }

        /// Where a car's rear tyres were last picture, or null. Pass back what this returns each picture; strips are laid between while `on`.
        public (double x, double z)[] Track(FrameCars c, bool on, (double x, double z)[] was)
        {
            if (!on) return null;
            double s = Math.Sin(c.yaw), k = Math.Cos(c.yaw);
            var now = Array.ConvertAll(TYRES, t => (x: c.pos.x + t.x * k + t.z * s, z: c.pos.z - t.x * s + t.z * k));
            if (was != null) for (var i = 0; i < now.Length; i++) Strip(was[i], now[i]);
            return now;
        }
        /// One strip of a tyre this wide (m), the darker the harder it slid (0 to 1).
        public void Lay(double ax, double az, double bx, double bz, double dark, double wide)
        {
            for (var n = mud ? 1 : (int)Math.Ceiling(dark * 3); n > 0; n--) Strip((ax, az), (bx, bz), wide / (mud ? 0.3 : 0.2), 0.01);
        }
        public void Clear() => mesh.count = next = 0;
    }
}
