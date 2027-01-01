using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Items
{
    /// Something a call puts on somebody, over their own clothes (`Worn` in render/carryKit.ts).
    public sealed class Worn
    {
        /// The joint it hangs from: "spine", "neck", "head" (the skull's own size), "hips", "footL", "footR", "handL", "armL", "armR", "foreL", "foreR", "thighL", "thighR", "shinL", "shinR".
        public string on;
        /// Made for the body it goes on.
        public Func<BodyFit, Group> make;
        public Action<Group, double> update;
        /// The rest of it, for something that lies on more than one joint.
        public List<Worn> more;
    }

    /// Small sums the kits share.
    public static class Bits
    {
        /// Hangs a thing somewhere else without moving it (`attach`).
        public static void Attach(Object3D to, Object3D o)
        {
            to.UpdateWorldMatrix(true, false);
            o.UpdateWorldMatrix(true, false);
            var m = to.matrixWorld.Clone().Invert().Multiply(o.matrixWorld);
            to.Add(o);
            m.Decompose(o.position, o.quaternion, o.scale);
        }

        public static double Smooth(double x, double low, double high)
        {
            if (x <= low) return 0;
            if (x >= high) return 1;
            x = (x - low) / (high - low);
            return x * x * (3 - 2 * x);
        }
    }
}
