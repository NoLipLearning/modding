// From packages/sim/src/copBarks.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CopBarks : ICopy
    {
        public CopBarks() { }
        public CopBarks(CopBarks o)
        {
            if (o == null) return;
            at = o.at;
            last = o.last;
            n = o.n;
            next = o.next;
            done = o.done;
            since = o.since;
        }
        public object Copy() => new CopBarks(this);
    }

    public sealed partial class CopBarksSince : ICopy
    {
        public CopBarksSince() { }
        public CopBarksSince(CopBarksSince o)
        {
            if (o == null) return;
            what = o.what;
            t = o.t;
        }
        public object Copy() => new CopBarksSince(this);
    }
}
