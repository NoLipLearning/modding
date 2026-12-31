// From packages/sim/src/pursuitTraffic.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class PursuitYieldResult : ICopy
    {
        public PursuitYieldResult() { }
        public PursuitYieldResult(PursuitYieldResult o)
        {
            if (o == null) return;
            stopAt = o.stopAt;
        }
        public object Copy() => new PursuitYieldResult(this);
    }
}
