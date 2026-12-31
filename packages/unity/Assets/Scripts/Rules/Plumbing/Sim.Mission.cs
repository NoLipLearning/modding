// From packages/sim/src/mission.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class MissionRulesTally : ICopy
    {
        public MissionRulesTally() { }
        public MissionRulesTally(MissionRulesTally o)
        {
            if (o == null) return;
            events = o.events;
            seen = o.seen;
            n = o.n;
        }
        public object Copy() => new MissionRulesTally(this);
    }
}
