// From packages/sim/src/pursuit.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class StartPursuitOpts : ICopy
    {
        public StartPursuitOpts() { }
        public StartPursuitOpts(StartPursuitOpts o)
        {
            if (o == null) return;
            point = o.point;
            seed = o.seed;
            countdown = o.countdown;
            style = o.style;
        }
        public object Copy() => new StartPursuitOpts(this);
    }

    public sealed partial class PursuitInfoResult : ICopy
    {
        public PursuitInfoResult() { }
        public PursuitInfoResult(PursuitInfoResult o)
        {
            if (o == null) return;
            at = o.at;
            name = o.name;
            left = o.left;
            phase = o.phase;
        }
        public object Copy() => new PursuitInfoResult(this);
    }
}
