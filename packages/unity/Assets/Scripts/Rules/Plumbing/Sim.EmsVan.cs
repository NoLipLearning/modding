// From packages/sim/src/emsVan.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CabGrip : ICopy
    {
        public CabGrip() { }
        public CabGrip(CabGrip o)
        {
            if (o == null) return;
            r = o.r;
            y = o.y;
        }
        public object Copy() => new CabGrip(this);
    }
}
