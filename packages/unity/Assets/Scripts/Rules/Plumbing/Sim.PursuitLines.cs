// From packages/sim/src/pursuitLines.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Runner2 : ICopy
    {
        public Runner2() { }
        public Runner2(Runner2 o)
        {
            if (o == null) return;
            what = o.what;
            color = o.color;
        }
        public object Copy() => new Runner2(this);
    }
}
