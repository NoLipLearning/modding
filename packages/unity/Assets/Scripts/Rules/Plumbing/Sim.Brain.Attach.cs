// From packages/sim/src/brain/attach.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Listener : ICopy
    {
        public Listener() { }
        public Listener(Listener o)
        {
            if (o == null) return;
            brain = o.brain;
            pos = o.pos;
        }
        public object Copy() => new Listener(this);
    }
}
