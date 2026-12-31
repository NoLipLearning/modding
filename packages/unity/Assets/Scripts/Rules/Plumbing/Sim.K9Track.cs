// From packages/sim/src/k9Track.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Hide : ICopy
    {
        public Hide() { }
        public Hide(Hide o)
        {
            if (o == null) return;
            phase = o.phase;
            at = o.at;
            since = o.since;
            told = o.told;
            held = o.held;
        }
        public object Copy() => new Hide(this);
    }

    public sealed partial class K9Track : ICopy
    {
        public K9Track() { }
        public K9Track(K9Track o)
        {
            if (o == null) return;
            who = o.who;
            leg = o.leg;
            since = o.since;
            i = o.i;
            stepAt = o.stepAt;
            stuck = o.stuck;
            waited = o.waited;
            barks = o.barks;
            barkAt = o.barkAt;
        }
        public object Copy() => new K9Track(this);
    }

    public sealed partial class Near4 : ICopy
    {
        public Near4() { }
        public Near4(Near4 o)
        {
            if (o == null) return;
            p = o.p;
            m = o.m;
        }
        public object Copy() => new Near4(this);
    }
}
