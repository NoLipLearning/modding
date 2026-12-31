// From packages/sim/src/shotsFired.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ShotsFired : ICopy
    {
        public ShotsFired() { }
        public ShotsFired(ShotsFired o)
        {
            if (o == null) return;
            at = o.at;
            by = o.by;
            step = o.step;
            answer = o.answer;
        }
        public object Copy() => new ShotsFired(this);
    }
}
