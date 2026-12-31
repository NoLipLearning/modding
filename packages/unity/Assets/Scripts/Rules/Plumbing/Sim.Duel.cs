// From packages/sim/src/duel.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Duel : ICopy
    {
        public Duel() { }
        public Duel(Duel o)
        {
            if (o == null) return;
            wait = o.wait;
            show = o.show;
            draws = o.draws;
        }
        public object Copy() => new Duel(this);
    }

    public sealed partial class DuelRulesDuel : ICopy
    {
        public DuelRulesDuel() { }
        public DuelRulesDuel(DuelRulesDuel o)
        {
            if (o == null) return;
            still = o.still;
            picks = o.picks;
            since = o.since;
            draws = o.draws;
            round = o.round;
        }
        public object Copy() => new DuelRulesDuel(this);
    }
}
