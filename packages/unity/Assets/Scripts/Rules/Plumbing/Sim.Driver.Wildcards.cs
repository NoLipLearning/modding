// From packages/sim/src/driver/wildcards.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Wildcard : ICopy
    {
        public Wildcard() { }
        public Wildcard(Wildcard o)
        {
            if (o == null) return;
            id = o.id;
            tellAt = o.tellAt;
            firedAt = o.firedAt;
            away = o.away;
            found = o.found;
            shrugRolled = o.shrugRolled;
            civ = o.civ;
            at = o.at;
            taken = o.taken;
        }
        public object Copy() => new Wildcard(this);
    }

    public sealed partial class Wild : ICopy
    {
        public Wild() { }
        public Wild(Wild o)
        {
            if (o == null) return;
            chance = o.chance;
            tell = o.tell;
            near = o.near;
            away = o.away;
            far = o.far;
            toughArmor = o.toughArmor;
            shrug = o.shrug;
            creep = o.creep;
            jump = o.jump;
            batAt = o.batAt;
            guard = o.guard;
        }
        public object Copy() => new Wild(this);
    }
}
