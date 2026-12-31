// From packages/director/src/clip.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class DirectorClipMoment : ICopy
    {
        public DirectorClipMoment() { }
        public DirectorClipMoment(DirectorClipMoment o)
        {
            if (o == null) return;
            start = o.start;
            end = o.end;
            peak = o.peak;
            score = o.score;
            label = o.label;
        }
        public object Copy() => new DirectorClipMoment(this);
    }
}
