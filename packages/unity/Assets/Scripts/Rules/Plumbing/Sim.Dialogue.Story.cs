// From packages/sim/src/dialogue/story.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class StoryFact : ICopy
    {
        public StoryFact() { }
        public StoryFact(StoryFact o)
        {
            if (o == null) return;
            id = o.id;
            label = o.label;
            truth = o.truth;
            claim = o.claim;
            lying = o.lying;
            said = o.said;
            ev = o.ev;
            caught = o.caught;
        }
        public object Copy() => new StoryFact(this);
    }

    public sealed partial class StoryFactEv : ICopy
    {
        public StoryFactEv() { }
        public StoryFactEv(StoryFactEv o)
        {
            if (o == null) return;
            src = o.src;
            text = o.text;
        }
        public object Copy() => new StoryFactEv(this);
    }

    public sealed partial class Story : ICopy
    {
        public Story() { }
        public Story(Story o)
        {
            if (o == null) return;
            vars = o.vars;
            facts = o.facts;
            cast = o.cast;
            rng = o.rng;
        }
        public object Copy() => new Story(this);
    }
}
