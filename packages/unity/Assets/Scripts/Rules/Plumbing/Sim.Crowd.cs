// From packages/sim/src/crowd.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Reaction : ICopy
    {
        public Reaction() { }
        public Reaction(Reaction o)
        {
            if (o == null) return;
            indirect = o.indirect;
            followFriend = o.followFriend;
            why = o.why;
            mode = o.mode;
            delay = o.delay;
            t = o.t;
            then = o.then;
            speed = o.speed;
            bend = o.bend;
            stuck = o.stuck;
            from = o.from;
            home = o.home;
        }
        public object Copy() => new Reaction(this);
    }

    public sealed partial class CrowdState : ICopy
    {
        public CrowdState() { }
        public CrowdState(CrowdState o)
        {
            if (o == null) return;
            rng = o.rng;
            at = o.at;
        }
        public object Copy() => new CrowdState(this);
    }

    public sealed partial class Near2 : ICopy
    {
        public Near2() { }
        public Near2(Near2 o)
        {
            if (o == null) return;
            w = o.w;
            d = o.d;
        }
        public object Copy() => new Near2(this);
    }
}
