// From packages/sim/src/driver/legShot.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class LegDrop : ICopy
    {
        public LegDrop() { }
        public LegDrop(LegDrop o)
        {
            if (o == null) return;
            at = o.at;
            part = o.part;
            dir = o.dir;
            way = o.way;
            over = o.over;
            off = o.off;
        }
        public object Copy() => new LegDrop(this);
    }
}
