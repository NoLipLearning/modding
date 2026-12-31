// From packages/sim/src/emsBeside.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class KneelBesideResult : ICopy
    {
        public KneelBesideResult() { }
        public KneelBesideResult(KneelBesideResult o)
        {
            if (o == null) return;
            at = o.at;
            face = o.face;
        }
        public object Copy() => new KneelBesideResult(this);
    }

    public sealed partial class AtHeadResult : ICopy
    {
        public AtHeadResult() { }
        public AtHeadResult(AtHeadResult o)
        {
            if (o == null) return;
            to = o.to;
            face = o.face;
        }
        public object Copy() => new AtHeadResult(this);
    }

    public sealed partial class LengthsResult : ICopy
    {
        public LengthsResult() { }
        public LengthsResult(LengthsResult o)
        {
            if (o == null) return;
            pts = o.pts;
            round = o.round;
        }
        public object Copy() => new LengthsResult(this);
    }
}
