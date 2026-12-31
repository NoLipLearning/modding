// From packages/sim/src/crew.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Crew : ICopy
    {
        public Crew() { }
        public Crew(Crew o)
        {
            if (o == null) return;
            from = o.from;
            start = o.start;
            reach = o.reach;
            first = o.first;
            every = o.every;
            stop = o.stop;
            off = o.off;
            near = o.near;
            caught = o.caught;
            wait = o.wait;
            alone = o.alone;
            mind = o.mind;
        }
        public object Copy() => new Crew(this);
    }

    public sealed partial class CrewRulesCrew : ICopy
    {
        public CrewRulesCrew() { }
        public CrewRulesCrew(CrewRulesCrew o)
        {
            if (o == null) return;
            next = o.next;
            tries = o.tries;
            turn = o.turn;
            now = o.now;
            watched = o.watched;
            say = o.say;
        }
        public object Copy() => new CrewRulesCrew(this);
    }

    public sealed partial class CrewNow : ICopy
    {
        public CrewNow() { }
        public CrewNow(CrewNow o)
        {
            if (o == null) return;
            who = o.who;
            from = o.from;
            caught = o.caught;
        }
        public object Copy() => new CrewNow(this);
    }

    public sealed partial class CrewSay : ICopy
    {
        public CrewSay() { }
        public CrewSay(CrewSay o)
        {
            if (o == null) return;
            who = o.who;
            text = o.text;
            until = o.until;
        }
        public CrewSay(IActionSay o)
        {
            if (o == null) return;
            who = o.who;
            text = o.text;
        }
        public object Copy() => new CrewSay(this);
    }

    public sealed partial class Find : ICopy
    {
        public Find() { }
        public Find(Find o)
        {
            if (o == null) return;
            id = o.id;
            piece = o.piece;
            label = o.label;
            text = o.text;
            stays = o.stays;
            reach = o.reach;
        }
        public object Copy() => new Find(this);
    }
}
