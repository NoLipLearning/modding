// From packages/sim/src/gait.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Stride : ICopy
    {
        public Stride() { }
        public Stride(Stride o)
        {
            if (o == null) return;
            phase = o.phase;
            amt = o.amt;
            limp = o.limp;
            loose = o.loose;
            held = o.held;
        }
        public object Copy() => new Stride(this);
    }
}
