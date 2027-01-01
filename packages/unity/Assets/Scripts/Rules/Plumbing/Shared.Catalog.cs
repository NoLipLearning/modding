// From packages/shared/src/catalog.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Catalog : ICopy
    {
        public Catalog() { }
        public Catalog(Catalog o)
        {
            if (o == null) return;
            levels = o.levels;
            incidents = o.incidents;
        }
        public object Copy() => new Catalog(this);
    }
}
