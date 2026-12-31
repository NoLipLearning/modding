// From packages/sim/src/townJokes.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Donut : ICopy
    {
        public Donut() { }
        public Donut(Donut o)
        {
            if (o == null) return;
            @out = o.@out;
            looks = o.looks;
            tries = o.tries;
            trot = o.trot;
            says = o.says;
            gone = o.gone;
        }
        public object Copy() => new Donut(this);
    }
}
