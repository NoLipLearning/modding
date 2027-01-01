using System;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.People
{
    /// The hills of the level on show (render/terrain.ts), as far as bodies need them. Every other level is flat at 0.
    public static class Hills
    {
        static Level level;
        public static void Set(Level next) => level = next != null && SharedTerrain.Hilly(next) ? next : null;
        public static double Y(double x, double z) => level == null ? 0 : SharedTerrain.HeightAt(level, x, z);

        static readonly Vector3 up = new Vector3(0, 1, 0), normal = new Vector3();
        static readonly Quaternion tilt = new Quaternion();
        /// Tips something laid flat so that it lies along the slope there.
        public static Quaternion Lay(Quaternion q, double x, double z)
        {
            if (level == null) return q;
            const double e = 0.12;
            normal.Set(Y(x - e, z) - Y(x + e, z), 2 * e, Y(x, z - e) - Y(x, z + e)).Normalize();
            return q.Premultiply(tilt.SetFromUnitVectors(up, normal));
        }
    }
}
