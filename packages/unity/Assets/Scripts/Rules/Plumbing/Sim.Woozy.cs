// From packages/sim/src/woozy.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Woozy2 : ICopy
    {
        public Woozy2() { }
        public Woozy2(Woozy2 o)
        {
            if (o == null) return;
            some = o.some;
            again = o.again;
            wait = o.wait;
            secs = o.secs;
            onDuty = o.onDuty;
        }
        public object Copy() => new Woozy2(this);
    }
}
