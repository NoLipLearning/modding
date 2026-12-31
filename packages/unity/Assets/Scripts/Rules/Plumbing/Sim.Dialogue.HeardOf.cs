// From packages/sim/src/dialogue/heardOf.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class HeardOf : ICopy
    {
        public HeardOf() { }
        public HeardOf(HeardOf o)
        {
            if (o == null) return;
            deed = o.deed;
            call = o.call;
            n = o.n;
        }
        public object Copy() => new HeardOf(this);
    }

    public sealed partial class HeardLines : ICopy
    {
        public HeardLines() { }
        public HeardLines(HeardLines o)
        {
            if (o == null) return;
            driver = o.driver;
            officer = o.officer;
        }
        public object Copy() => new HeardLines(this);
    }
}
