// From packages/sim/src/civilians/assist.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Aid : ICopy
    {
        public Aid() { }
        public Aid(Aid o)
        {
            if (o == null) return;
            helper = o.helper;
            patient = o.patient;
        }
        public object Copy() => new Aid(this);
    }
}
