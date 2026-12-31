// From packages/sim/src/streetStop.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Stop : ICopy
    {
        public Stop() { }
        public Stop(Stop o)
        {
            if (o == null) return;
            phase = o.phase;
            by = o.by;
            since = o.since;
            mood = o.mood;
            key = o.key;
            from = o.from;
            car = o.car;
            seat = o.seat;
            walkIn = o.walkIn;
            sitDown = o.sitDown;
            doorAt = o.doorAt;
            goIn = o.goIn;
            alone = o.alone;
            path = o.path;
            stuck = o.stuck;
        }
        public object Copy() => new Stop(this);
    }
}
