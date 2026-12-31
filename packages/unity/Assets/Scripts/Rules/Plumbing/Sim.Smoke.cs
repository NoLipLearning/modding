// From packages/sim/src/smoke.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Smoke : ICopy
    {
        public Smoke() { }
        public Smoke(Smoke o)
        {
            if (o == null) return;
            next = o.next;
            moan = o.moan;
            said = o.said;
        }
        public object Copy() => new Smoke(this);
    }
}
