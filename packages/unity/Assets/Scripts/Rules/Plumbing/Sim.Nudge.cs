// From packages/sim/src/nudge.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class NextObjectiveResult : ICopy
    {
        public NextObjectiveResult() { }
        public NextObjectiveResult(NextObjectiveResult o)
        {
            if (o == null) return;
            id = o.id;
            text = o.text;
            nudge = o.nudge;
        }
        public object Copy() => new NextObjectiveResult(this);
    }

    public sealed partial class Open2 : ICopy
    {
        public Open2() { }
        public Open2(Open2 o)
        {
            if (o == null) return;
            ob = o.ob;
            i = o.i;
        }
        public object Copy() => new Open2(this);
    }
}
