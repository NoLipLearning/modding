// From packages/shared/src/secrets.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class TownSecret : ICopy
    {
        public TownSecret() { }
        public TownSecret(TownSecret o)
        {
            if (o == null) return;
            id = o.id;
            n = o.n;
            name = o.name;
            how = o.how;
            at = o.at;
            r = o.r;
            built = o.built;
            trigger = o.trigger;
            who = o.who;
            lines = o.lines;
        }
        public object Copy() => new TownSecret(this);
    }

    public sealed partial class TownSecretTrigger : ICopy
    {
        public TownSecretTrigger() { }
        public TownSecretTrigger(TownSecretTrigger o)
        {
            if (o == null) return;
            kind = o.kind;
            secs = o.secs;
            presses = o.presses;
        }
        public object Copy() => new TownSecretTrigger(this);
    }
}
