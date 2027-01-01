// From packages/sim/src/tells.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Windup : ICopy
    {
        public Windup() { }
        public Windup(Windup o)
        {
            if (o == null) return;
            bold = o.bold;
            normal = o.normal;
            nervous = o.nervous;
        }
        public object Copy() => new Windup(this);
    }

    public sealed partial class TellsWindup : ICopy
    {
        public TellsWindup() { }
        public TellsWindup(TellsWindup o)
        {
            if (o == null) return;
            kind = o.kind;
            at = o.at;
            until = o.until;
            seen = o.seen;
        }
        public object Copy() => new TellsWindup(this);
    }
}
