// From packages/sim/src/handsOn.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Hands : ICopy
    {
        public Hands() { }
        public Hands(Hands o)
        {
            if (o == null) return;
            shove = o.shove;
            punch = o.punch;
            wobble = o.wobble;
            @out = o.@out;
            over = o.over;
            floors = o.floors;
        }
        public object Copy() => new Hands(this);
    }

    public sealed partial class Blind2 : ICopy
    {
        public Blind2() { }
        public Blind2(Blind2 o)
        {
            if (o == null) return;
            secs = o.secs;
            pace = o.pace;
            trips = o.trips;
            officer = o.officer;
            sway = o.sway;
        }
        public object Copy() => new Blind2(this);
    }
}
