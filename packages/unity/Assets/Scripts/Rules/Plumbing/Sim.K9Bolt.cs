// From packages/sim/src/k9Bolt.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class K9Bolt : ICopy
    {
        public K9Bolt() { }
        public K9Bolt(K9Bolt o)
        {
            if (o == null) return;
            shotAt = o.shotAt;
            since = o.since;
            there = o.there;
            booAt = o.booAt;
            booer = o.booer;
        }
        public object Copy() => new K9Bolt(this);
    }

    public sealed partial class Near3 : ICopy
    {
        public Near3() { }
        public Near3(Near3 o)
        {
            if (o == null) return;
            w = o.w;
            m = o.m;
        }
        public object Copy() => new Near3(this);
    }
}
