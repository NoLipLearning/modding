// From packages/sim/src/chase.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ChaseFacts : ICopy
    {
        public ChaseFacts() { }
        public ChaseFacts(ChaseFacts o)
        {
            if (o == null) return;
            outcome = o.outcome;
            target = o.target;
            name = o.name;
            copSpiked = o.copSpiked;
            civSpiked = o.civSpiked;
            what = o.what;
        }
        public object Copy() => new ChaseFacts(this);
    }

    public sealed partial class ChaseEnding : ICopy
    {
        public ChaseEnding() { }
        public ChaseEnding(ChaseEnding o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            text = o.text;
        }
        public object Copy() => new ChaseEnding(this);
    }
}
