// From packages/sim/src/sights.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Sight : ICopy
    {
        public Sight() { }
        public Sight(Sight o)
        {
            if (o == null) return;
            id = o.id;
            notice = o.notice;
            label = o.label;
            name = o.name;
            pose = o.pose;
            lines = o.lines;
        }
        public object Copy() => new Sight(this);
    }

    public sealed partial class SightNow : ICopy
    {
        public SightNow() { }
        public SightNow(SightNow o)
        {
            if (o == null) return;
            id = o.id;
            walker = o.walker;
            until = o.until;
        }
        public object Copy() => new SightNow(this);
    }

    public sealed partial class SightNowResult : ICopy
    {
        public SightNowResult() { }
        public SightNowResult(SightNowResult o)
        {
            if (o == null) return;
            sight = o.sight;
            pos = o.pos;
        }
        public object Copy() => new SightNowResult(this);
    }

    public sealed partial class Near5 : ICopy
    {
        public Near5() { }
        public Near5(Near5 o)
        {
            if (o == null) return;
            w = o.w;
            i = o.i;
            d = o.d;
        }
        public object Copy() => new Near5(this);
    }
}
