// From packages/sim/src/dialogue/interrupt.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class InterruptMoodEntry : ICopy
    {
        public InterruptMoodEntry() { }
        public InterruptMoodEntry(InterruptMoodEntry o)
        {
            if (o == null) return;
            anger = o.anger;
            panic = o.panic;
        }
        public object Copy() => new InterruptMoodEntry(this);
    }
}
