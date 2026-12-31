using System;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    using Js = PaidLeave.Town.Js;
    using Terrain = PaidLeave.Town.Terrain;

    /// Pale smoke off the back tyres of a sliding car. Drawn only.
    public sealed class TyreSmoke
    {
        /// Seconds between puffs from one car: a wisp off each back wheel, not a fog bank.
        const double EVERY = 0.09;

        readonly IPuffs puffs;
        double last = -1, was = -1;
        readonly Vector3 seen = new Vector3();

        /// `lent`: puffs somebody else moves (they stop at walls). At most 44.
        public TyreSmoke(Object3D parent, IPuffs lent = null)
        {
            puffs = lent ?? new SmokePuffs(44);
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
