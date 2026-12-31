// From packages/sim/src/closing.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Closing : ICopy
    {
        public Closing() { }
        public Closing(Closing o)
        {
            if (o == null) return;
            since = o.since;
            far = o.far;
            met = o.met;
            asked = o.asked;
            over = o.over;
            hurt = o.hurt;
            told = o.told;
        }
        public object Copy() => new Closing(this);
    }

    public sealed partial class GoneM : ICopy
    {
        public GoneM() { }
        public GoneM(GoneM o)
        {
            if (o == null) return;
            real = o.real;
            other = o.other;
        }
        public object Copy() => new GoneM(this);
    }

    public sealed partial class Asks : ICopy
    {
        public Asks() { }
        public Asks(Asks o)
        {
            if (o == null) return;
            real = o.real;
            other = o.other;
        }
        public object Copy() => new Asks(this);
    }
}
