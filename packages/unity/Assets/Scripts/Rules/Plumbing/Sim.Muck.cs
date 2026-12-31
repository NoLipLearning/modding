// From packages/sim/src/muck.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Muck : ICopy
    {
        public Muck() { }
        public Muck(Muck o)
        {
            if (o == null) return;
            wears = o.wears;
            alone = o.alone;
            clears = o.clears;
            reach = o.reach;
        }
        public object Copy() => new Muck(this);
    }

    public sealed partial class MuckRulesMuck : ICopy
    {
        public MuckRulesMuck() { }
        public MuckRulesMuck(MuckRulesMuck o)
        {
            if (o == null) return;
            what = o.what;
            at = o.at;
        }
        public object Copy() => new MuckRulesMuck(this);
    }

    public sealed partial class LensMuck : ICopy
    {
        public LensMuck() { }
        public LensMuck(LensMuck o)
        {
            if (o == null) return;
            what = o.what;
            this.k = o.k;
        }
        public object Copy() => new LensMuck(this);
    }
}
