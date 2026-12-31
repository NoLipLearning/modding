// From packages/director/src/best.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class BestPart : ICopy
    {
        public BestPart() { }
        public BestPart(BestPart o)
        {
            if (o == null) return;
            index = o.index;
            start = o.start;
            end = o.end;
            label = o.label;
            slow = o.slow;
            cam = o.cam;
        }
        public object Copy() => new BestPart(this);
    }

    public sealed partial class Fall : ICopy
    {
        public Fall() { }
        public Fall(Fall o)
        {
            if (o == null) return;
            index = o.index;
            t = o.t;
            score = o.score;
            cam = o.cam;
            id = o.id;
        }
        public object Copy() => new Fall(this);
    }

    public sealed partial class All2 : ICopy
    {
        public All2() { }
        public All2(All2 o)
        {
            if (o == null) return;
            start = o.start;
            end = o.end;
            peak = o.peak;
            score = o.score;
            label = o.label;
            index = o.index;
        }
        public object Copy() => new All2(this);
        public All2 Assign(DirectorClipMoment o)
        {
            if (o == null) return this;
            start = o.start;
            end = o.end;
            peak = o.peak;
            score = o.score;
            label = o.label;
            return this;
        }
    }

    public sealed partial class Got : ICopy
    {
        public Got() { }
        public Got(Got o)
        {
            if (o == null) return;
            index = o.index;
            peak = o.peak;
            score = o.score;
            label = o.label;
            fall = o.fall;
        }
        public object Copy() => new Got(this);
    }
}
