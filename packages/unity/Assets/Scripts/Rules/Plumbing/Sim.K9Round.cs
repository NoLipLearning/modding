// From packages/sim/src/k9Round.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class K9Round : ICopy
    {
        public K9Round() { }
        public K9Round(K9Round o)
        {
            if (o == null) return;
            who = o.who;
            side = o.side;
            stuck = o.stuck;
            squeeze = o.squeeze;
        }
        public object Copy() => new K9Round(this);
    }
}
