// From packages/sim/src/dialogue/checkin.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Exchange : ICopy
    {
        public Exchange() { }
        public Exchange(Exchange o)
        {
            if (o == null) return;
            owner = o.owner;
            promised = o.promised;
            pausedUntil = o.pausedUntil;
            resumed = o.resumed;
            step = o.step;
            reply = o.reply;
            until = o.until;
            listened = o.listened;
            source = o.source;
            extended = o.extended;
        }
        public object Copy() => new Exchange(this);
    }
}
