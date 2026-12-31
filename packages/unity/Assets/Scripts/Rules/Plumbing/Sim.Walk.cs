// From packages/sim/src/walk.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class WalkStepResult : ICopy
    {
        public WalkStepResult() { }
        public WalkStepResult(WalkStepResult o)
        {
            if (o == null) return;
            yaw = o.yaw;
            arrived = o.arrived;
        }
        public object Copy() => new WalkStepResult(this);
    }
}
