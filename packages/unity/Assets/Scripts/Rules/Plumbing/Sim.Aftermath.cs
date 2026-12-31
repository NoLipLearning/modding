// From packages/sim/src/aftermath.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class AftermathCallResult : ICopy
    {
        public AftermathCallResult() { }
        public AftermathCallResult(AftermathCallResult o)
        {
            if (o == null) return;
            call = o.call;
            radio = o.radio;
        }
        public object Copy() => new AftermathCallResult(this);
    }
}
