// From packages/sim/src/driver/ai.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class DriverHooks : ICopy
    {
        public DriverHooks() { }
        public DriverHooks(DriverHooks o)
        {
            if (o == null) return;
            fire = o.fire;
            stab = o.stab;
        }
        public object Copy() => new DriverHooks(this);
    }
}
