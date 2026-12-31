// From packages/director/src/spin.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Press : ICopy
    {
        public Press() { }
        public Press(Press o)
        {
            if (o == null) return;
            lines = o.lines;
            spoken = o.spoken;
        }
        public object Copy() => new Press(this);
    }
}
