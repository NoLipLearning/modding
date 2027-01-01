// From packages/shared/src/timeOfDay.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ShiftTimeO : ICopy
    {
        public ShiftTimeO() { }
        public ShiftTimeO(ShiftTimeO o)
        {
            if (o == null) return;
            mods = o.mods;
            firstShift = o.firstShift;
        }
        public object Copy() => new ShiftTimeO(this);
    }
}
