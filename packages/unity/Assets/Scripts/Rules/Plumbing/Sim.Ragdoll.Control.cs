// From packages/sim/src/ragdoll/control.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Push : ICopy
    {
        public Push() { }
        public Push(Push o)
        {
            if (o == null) return;
            particle = o.particle;
            dir = o.dir;
            speed = o.speed;
            sweep = o.sweep;
        }
        public object Copy() => new Push(this);
    }

    public sealed partial class Sweep : ICopy
    {
        public Sweep() { }
        public Sweep(Sweep o)
        {
            if (o == null) return;
            up = o.up;
            over = o.over;
        }
        public object Copy() => new Sweep(this);
    }
}
