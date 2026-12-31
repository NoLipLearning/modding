// From packages/sim/src/emsCare.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Step : ICopy
    {
        public Step() { }
        public Step(Step o)
        {
            if (o == null) return;
            go = o.go;
            act = o.act;
            s = o.s;
            until = o.until;
            say = o.say;
            starts = o.starts;
            ends = o.ends;
        }
        public object Copy() => new Step(this);
    }
}
