// From packages/sim/src/carRadio.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class RadioNow : ICopy
    {
        public RadioNow() { }
        public RadioNow(RadioNow o)
        {
            if (o == null) return;
            kind = o.kind;
            song = o.song;
            block = o.block;
            at = o.at;
            ad = o.ad;
        }
        public object Copy() => new RadioNow(this);
    }
}
