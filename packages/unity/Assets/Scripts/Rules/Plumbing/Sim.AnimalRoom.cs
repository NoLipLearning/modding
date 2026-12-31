// From packages/sim/src/animalRoom.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Long : ICopy
    {
        public Long() { }
        public Long(Long o)
        {
            if (o == null) return;
            far = o.far;
            r = o.r;
        }
        public object Copy() => new Long(this);
    }
}
