// From packages/sim/src/ragdoll/brace.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Brace : ICopy
    {
        public Brace() { }
        public Brace(Brace o)
        {
            if (o == null) return;
            mill = o.mill;
            end = o.end;
            down = o.down;
            spin = o.spin;
            fast = o.fast;
        }
        public object Copy() => new Brace(this);
    }
}
