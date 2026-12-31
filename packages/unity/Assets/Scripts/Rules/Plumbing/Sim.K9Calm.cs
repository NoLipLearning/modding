// From packages/sim/src/k9Calm.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class K9Calm : ICopy
    {
        public K9Calm() { }
        public K9Calm(K9Calm o)
        {
            if (o == null) return;
            who = o.who;
            phase = o.phase;
            goAt = o.goAt;
            pathAt = o.pathAt;
            side = o.side;
            leaned = o.leaned;
            eased = o.eased;
            said = o.said;
            saidAt = o.saidAt;
        }
        public object Copy() => new K9Calm(this);
    }

    public sealed partial class K9CalmRulesTarget : ICopy
    {
        public K9CalmRulesTarget() { }
        public K9CalmRulesTarget(K9CalmRulesTarget o)
        {
            if (o == null) return;
            d = o.d;
            c = o.c;
        }
        public object Copy() => new K9CalmRulesTarget(this);
    }
}
