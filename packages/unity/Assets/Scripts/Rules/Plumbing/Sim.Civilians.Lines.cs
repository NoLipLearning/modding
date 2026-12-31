// From packages/sim/src/civilians/lines.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CivLines : ICopy
    {
        public CivLines() { }
        public CivLines(CivLines o)
        {
            if (o == null) return;
            idle = o.idle;
            scared = o.scared;
            comply = o.comply;
            come = o.come;
            stall = o.stall;
            refuseLeave = o.refuseLeave;
            confused = o.confused;
            hurt = o.hurt;
        }
        public object Copy() => new CivLines(this);
    }
}
