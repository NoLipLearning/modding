// From packages/sim/src/rideAlong.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Sites : ICopy
    {
        public Sites() { }
        public Sites(Sites o)
        {
            if (o == null) return;
            s = o.s;
            p = o.p;
            d = o.d;
        }
        public object Copy() => new Sites(this);
    }
}
