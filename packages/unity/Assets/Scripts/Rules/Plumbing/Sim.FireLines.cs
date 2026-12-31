// From packages/sim/src/fireLines.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FireLine : ICopy
    {
        public FireLine() { }
        public FireLine(FireLine o)
        {
            if (o == null) return;
            id = o.id;
            root = o.root;
            way = o.way;
            lit = o.lit;
            next = o.next;
            tough = o.tough;
            to = o.to;
            sure = o.sure;
            end = o.end;
        }
        public object Copy() => new FireLine(this);
    }
}
