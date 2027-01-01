// From packages/sim/src/k9Find.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Tossed : ICopy
    {
        public Tossed() { }
        public Tossed(Tossed o)
        {
            if (o == null) return;
            what = o.what;
            si = o.si;
            from = o.from;
            to = o.to;
            at = o.at;
            li = o.li;
        }
        public object Copy() => new Tossed(this);
    }

    public sealed partial class K9Find : ICopy
    {
        public K9Find() { }
        public K9Find(K9Find o)
        {
            if (o == null) return;
            what = o.what;
            at = o.at;
            leg = o.leg;
            since = o.since;
            wrong = o.wrong;
            spot = o.spot;
            item = o.item;
        }
        public K9Find(LootResult o)
        {
            if (o == null) return;
            what = o.what;
            at = o.at;
        }
        public object Copy() => new K9Find(this);
    }
}
