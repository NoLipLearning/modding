// From packages/sim/src/stickyDoors.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class DoorToHoldResult : ICopy
    {
        public DoorToHoldResult() { }
        public DoorToHoldResult(DoorToHoldResult o)
        {
            if (o == null) return;
            i = o.i;
            at = o.at;
        }
        public object Copy() => new DoorToHoldResult(this);
    }
}
