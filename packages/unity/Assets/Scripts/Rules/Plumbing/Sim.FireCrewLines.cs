// From packages/sim/src/fireCrewLines.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Yell : ICopy
    {
        public Yell() { }
        public Yell(Yell o)
        {
            if (o == null) return;
            man = o.man;
            when = o.when;
            text = o.text;
        }
        public object Copy() => new Yell(this);
    }

    public sealed partial class FireRadio : ICopy
    {
        public FireRadio() { }
        public FireRadio(FireRadio o)
        {
            if (o == null) return;
            bin = o.bin;
            fire = o.fire;
            lost = o.lost;
        }
        public object Copy() => new FireRadio(this);
    }
}
