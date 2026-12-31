// From packages/sim/src/civilians/onward.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Spots2 : ICopy
    {
        public Spots2() { }
        public Spots2(Spots2 o)
        {
            if (o == null) return;
            p = o.p;
            cost = o.cost;
        }
        public object Copy() => new Spots2(this);
    }
}
