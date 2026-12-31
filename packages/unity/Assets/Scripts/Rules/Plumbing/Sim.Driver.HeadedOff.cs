// From packages/sim/src/driver/headedOff.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ExitsResult : ICopy
    {
        public ExitsResult() { }
        public ExitsResult(ExitsResult o)
        {
            if (o == null) return;
            m = o.m;
            @out = o.@out;
        }
        public object Copy() => new ExitsResult(this);
    }

    public sealed partial class There : ICopy
    {
        public There() { }
        public There(There o)
        {
            if (o == null) return;
            this.o = o.o;
            i = o.i;
        }
        public object Copy() => new There(this);
    }
}
