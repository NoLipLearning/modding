// From packages/director/src/dogCam.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class DogCut : ICopy
    {
        public DogCut() { }
        public DogCut(DogCut o)
        {
            if (o == null) return;
            cut = o.cut;
            kind = o.kind;
        }
        public object Copy() => new DogCut(this);
    }
}
