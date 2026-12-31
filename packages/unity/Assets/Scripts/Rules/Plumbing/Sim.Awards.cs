// From packages/sim/src/awards.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Award : ICopy
    {
        public Award() { }
        public Award(Award o)
        {
            if (o == null) return;
            name = o.name;
            award = o.award;
            why = o.why;
        }
        public object Copy() => new Award(this);
    }

    public sealed partial class Tally : ICopy
    {
        public Tally() { }
        public Tally(Tally o)
        {
            if (o == null) return;
            shots = o.shots;
            tasers = o.tasers;
            talk = o.talk;
            hitsTaken = o.hitsTaken;
            searches = o.searches;
            downFor = o.downFor;
            partners = o.partners;
        }
        public object Copy() => new Tally(this);
    }

    public sealed partial class Awards2 : ICopy
    {
        public Awards2() { }
        public Awards2(Awards2 o)
        {
            if (o == null) return;
            award = o.award;
            of = o.of;
            why = o.why;
        }
        public object Copy() => new Awards2(this);
    }

    public sealed partial class Leftover : ICopy
    {
        public Leftover() { }
        public Leftover(Leftover o)
        {
            if (o == null) return;
            award = o.award;
            why = o.why;
        }
        public object Copy() => new Leftover(this);
    }
}
