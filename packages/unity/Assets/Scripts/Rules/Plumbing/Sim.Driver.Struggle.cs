// From packages/sim/src/driver/struggle.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class DriverStruggleShape : ICopy
    {
        public DriverStruggleShape() { }
        public DriverStruggleShape(DriverStruggleShape o)
        {
            if (o == null) return;
            pose = o.pose;
            rate = o.rate;
            yaw = o.yaw;
        }
        public object Copy() => new DriverStruggleShape(this);
    }
}
