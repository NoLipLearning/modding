// From packages/sim/src/bleed.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Bleeding : ICopy
    {
        public Bleeding() { }
        public Bleeding(Bleeding o)
        {
            if (o == null) return;
            rate = o.rate;
            n = o.n;
            at = o.at;
        }
        public object Copy() => new Bleeding(this);
    }

    public sealed partial class DripTag : ICopy, IDripTag
    {
        public DripTag() { }
        public DripTag(DripTag o)
        {
            if (o == null) return;
            si = o.si;
        }
        public DripTag(IDripTag o)
        {
            if (o == null) return;
            si = o.si;
        }
        public object Copy() => new DripTag(this);
        double? IDripTag.si { get => si; set => si = value; }
    }
    [OneOf(typeof(DripTag))]
    public interface IDripTag : ICopy
    {
        double? si { get; set; }
    }
}
