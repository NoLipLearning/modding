// From packages/sim/src/rifle.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class RifleTraceResult : ICopy
    {
        public RifleTraceResult() { }
        public RifleTraceResult(RifleTraceResult o)
        {
            if (o == null) return;
            hit = o.hit;
            scale = o.scale;
        }
        public object Copy() => new RifleTraceResult(this);
    }
}
