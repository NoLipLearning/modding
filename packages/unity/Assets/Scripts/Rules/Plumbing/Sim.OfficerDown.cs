// From packages/sim/src/officerDown.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class DownInfoResult : ICopy
    {
        public DownInfoResult() { }
        public DownInfoResult(DownInfoResult o)
        {
            if (o == null) return;
            left = o.left;
            prog = o.prog;
        }
        public object Copy() => new DownInfoResult(this);
    }
}
