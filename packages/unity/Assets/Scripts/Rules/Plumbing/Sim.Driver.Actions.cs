// From packages/sim/src/driver/actions.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class DriverSayReply : ICopy
    {
        public DriverSayReply() { }
        public DriverSayReply(DriverSayReply o)
        {
            if (o == null) return;
            lying = o.lying;
            pause = o.pause;
        }
        public object Copy() => new DriverSayReply(this);
    }
}
