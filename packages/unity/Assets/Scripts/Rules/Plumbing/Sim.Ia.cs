// From packages/sim/src/ia.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class IaCard : ICopy
    {
        public IaCard() { }
        public IaCard(IaCard o)
        {
            if (o == null) return;
            violations = o.violations;
            consequence = o.consequence;
            memo = o.memo;
            cover = o.cover;
            weeks = o.weeks;
            fates = o.fates;
        }
        public object Copy() => new IaCard(this);
    }

    public sealed partial class IaCardViolations : ICopy
    {
        public IaCardViolations() { }
        public IaCardViolations(IaCardViolations o)
        {
            if (o == null) return;
            code = o.code;
            text = o.text;
        }
        public object Copy() => new IaCardViolations(this);
    }

    public sealed partial class IaCardFates : ICopy
    {
        public IaCardFates() { }
        public IaCardFates(IaCardFates o)
        {
            if (o == null) return;
            who = o.who;
            fate = o.fate;
        }
        public object Copy() => new IaCardFates(this);
    }
}
