// From packages/sim/src/spikes.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class LayPreviewResult : ICopy
    {
        public LayPreviewResult() { }
        public LayPreviewResult(LayPreviewResult o)
        {
            if (o == null) return;
            a = o.a;
            b = o.b;
        }
        public object Copy() => new LayPreviewResult(this);
    }
}
