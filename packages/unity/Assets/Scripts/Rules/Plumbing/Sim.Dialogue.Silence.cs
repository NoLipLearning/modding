// From packages/sim/src/dialogue/silence.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class OfficerNearResult : ICopy
    {
        public OfficerNearResult() { }
        public OfficerNearResult(OfficerNearResult o)
        {
            if (o == null) return;
            near = o.near;
            facing = o.facing;
            weapon = o.weapon;
        }
        public object Copy() => new OfficerNearResult(this);
    }
}
