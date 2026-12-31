// From packages/sim/src/beatDefs.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Beat : ICopy, IBeatInfoResult
    {
        public Beat() { }
        public Beat(Beat o)
        {
            if (o == null) return;
            secs = o.secs;
            hit = o.hit;
            lean = o.lean;
            arm = o.arm;
            both = o.both;
            other = o.other;
            legs = o.legs;
        }
        public object Copy() => new Beat(this);
        double IBeatInfoResult.secs { get => secs; set => secs = value; }
        double IBeatInfoResult.hit { get => hit; set => hit = value; }
    }
}
