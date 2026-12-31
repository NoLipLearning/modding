// From packages/sim/src/headline.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Headline : ICopy
    {
        public Headline() { }
        public Headline(Headline o)
        {
            if (o == null) return;
            paper = o.paper;
            bucket = o.bucket;
            headline = o.headline;
            sub = o.sub;
        }
        public object Copy() => new Headline(this);
    }
}
