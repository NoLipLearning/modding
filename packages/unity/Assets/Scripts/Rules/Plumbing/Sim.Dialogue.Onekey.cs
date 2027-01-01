// From packages/sim/src/dialogue/onekey.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FirmEntry : ICopy
    {
        public FirmEntry() { }
        public FirmEntry(FirmEntry o)
        {
            if (o == null) return;
            pressure = o.pressure;
            anger = o.anger;
            panic = o.panic;
        }
        public object Copy() => new FirmEntry(this);
    }
}
