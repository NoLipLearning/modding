// From packages/shared/src/voiceCast.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class VoiceCast : ICopy
    {
        public VoiceCast() { }
        public VoiceCast(VoiceCast o)
        {
            if (o == null) return;
            slots = o.slots;
            seconds = o.seconds;
            sexes = o.sexes;
        }
        public object Copy() => new VoiceCast(this);
    }
}
