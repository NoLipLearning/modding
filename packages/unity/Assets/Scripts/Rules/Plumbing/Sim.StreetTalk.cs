// From packages/sim/src/streetTalk.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class StreetState : ICopy
    {
        public StreetState() { }
        public StreetState(StreetState o)
        {
            if (o == null) return;
            last = o.last;
            said = o.said;
            look = o.look;
            met = o.met;
            heard = o.heard;
        }
        public object Copy() => new StreetState(this);
    }

    public sealed partial class StreetStateLook : ICopy
    {
        public StreetStateLook() { }
        public StreetStateLook(StreetStateLook o)
        {
            if (o == null) return;
            wi = o.wi;
            t = o.t;
        }
        public object Copy() => new StreetStateLook(this);
    }

    public sealed partial class StreetLine : ICopy
    {
        public StreetLine() { }
        public StreetLine(StreetLine o)
        {
            if (o == null) return;
            text = o.text;
            wi = o.wi;
        }
        public object Copy() => new StreetLine(this);
    }

    public sealed partial class Best5 : ICopy
    {
        public Best5() { }
        public Best5(Best5 o)
        {
            if (o == null) return;
            wi = o.wi;
            d = o.d;
            cue = o.cue;
            key = o.key;
        }
        public object Copy() => new Best5(this);
    }
}
