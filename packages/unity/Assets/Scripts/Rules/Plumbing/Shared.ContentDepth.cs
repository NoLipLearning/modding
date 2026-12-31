// From packages/shared/src/contentDepth.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CallDepth : ICopy
    {
        public CallDepth() { }
        public CallDepth(CallDepth o)
        {
            if (o == null) return;
            id = o.id;
            title = o.title;
            @base = o.@base;
            site = o.site;
            when = o.when;
            isCase = o.isCase;
            twists = o.twists;
            endings = o.endings;
            moods = o.moods;
            repeats = o.repeats;
            lines = o.lines;
            under = o.under;
        }
        public object Copy() => new CallDepth(this);
    }

    public sealed partial class DepthBar : ICopy
    {
        public DepthBar() { }
        public DepthBar(DepthBar o)
        {
            if (o == null) return;
            endings = o.endings;
            twists = o.twists;
            moods = o.moods;
        }
        public object Copy() => new DepthBar(this);
    }
}
