// From packages/sim/src/pursuitTries.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class TriesEntry : ICopy
    {
        public TriesEntry() { }
        public TriesEntry(TriesEntry o)
        {
            if (o == null) return;
            radio = o.radio;
            from = o.from;
            review = o.review;
        }
        public object Copy() => new TriesEntry(this);
    }
}
