// From packages/sim/src/carDents.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Heavy : ICopy
    {
        public Heavy() { }
        public Heavy(Heavy o)
        {
            if (o == null) return;
            from = o.from;
            share = o.share;
        }
        public object Copy() => new Heavy(this);
    }
}
