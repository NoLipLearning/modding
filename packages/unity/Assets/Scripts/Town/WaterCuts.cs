using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    /// Where a hose's water goes through things: every stream as a few straight lengths, and the wide place
    /// where it lands. Flames are beaten flat along these, smoke is blown out of the way of them, and the haze
    /// over the picture is slit open where they run, so water always does something to what it goes through.
    public sealed class Cut
    {
        public double ax;
        public double ay;
        public double az;
        public double bx;
        public double by;
        public double bz;
        public double r;
    }

    public static partial class WaterCuts
    {
        internal static readonly Hit hit = new Hit { k = 0, x = 0, z = 0 };
        /// How much of the water a place gets (1 in the middle of it, 0 out of its reach), and which way is out of it.
        public static Hit WetAt(List<Cut> cuts, double x, double y, double z, double wide = 1)
        {
            hit.k = 0;
            foreach (var c in cuts)
            {
                var (dx, dy, dz) = (c.bx - c.ax, c.by - c.ay, c.bz - c.az);
                double l2 = Js.Or(dx * dx + dy * dy + dz * dz, 1);
                double t = Math.Max(0, Math.Min(1, ((x - c.ax) * dx + (y - c.ay) * dy + (z - c.az) * dz) / l2));
                var (ox, oy, oz) = (x - c.ax - dx * t, y - c.ay - dy * t, z - c.az - dz * t);
                double k = 1 - Js.Hypot(ox, oy, oz) / (c.r * wide);
                if (k <= hit.k)
                    continue;
                double flat = Js.Or(Js.Hypot(ox, oz), 1);
                hit.k = k;
                hit.x = ox / flat;
                hit.z = oz / flat;
            }
            return hit;
        }
    }

    public sealed class Hit
    {
        public double k;
        public double x;
        public double z;
    }

}
