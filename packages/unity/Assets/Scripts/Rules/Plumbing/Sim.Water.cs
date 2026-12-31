// From packages/sim/src/water.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Near6 : ICopy
    {
        public Near6() { }
        public Near6(Near6 o)
        {
            if (o == null) return;
            d = o.d;
            t = o.t;
        }
        public object Copy() => new Near6(this);
    }
}
