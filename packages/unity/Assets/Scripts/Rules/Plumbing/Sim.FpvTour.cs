// From packages/sim/src/fpvTour.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FpvTourShape : ICopy
    {
        public FpvTourShape() { }
        public FpvTourShape(FpvTourShape o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            speed = o.speed;
        }
        public object Copy() => new FpvTourShape(this);
    }
}
