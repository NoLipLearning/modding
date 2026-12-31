// From packages/sim/src/driver/temper.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class TemperState : ICopy
    {
        public TemperState() { }
        public TemperState(TemperState o)
        {
            if (o == null) return;
            kind = o.kind;
            start = o.start;
            rng = o.rng;
            flipAt = o.flipAt;
            seen = o.seen;
        }
        public object Copy() => new TemperState(this);
    }

    public sealed partial class Flip : ICopy
    {
        public Flip() { }
        public Flip(Flip o)
        {
            if (o == null) return;
            to = o.to;
            why = o.why;
        }
        public object Copy() => new Flip(this);
    }

    public sealed partial class Flip2 : ICopy
    {
        public Flip2() { }
        public Flip2(Flip2 o)
        {
            if (o == null) return;
            from = o.from;
            flip = o.flip;
            text = o.text;
        }
        public object Copy() => new Flip2(this);
    }
}
