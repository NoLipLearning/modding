// From packages/sim/src/emsShock.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Shock : ICopy
    {
        public Shock() { }
        public Shock(Shock o)
        {
            if (o == null) return;
            touch = o.touch;
            beat = o.beat;
            patient = o.patient;
            dozy = o.dozy;
        }
        public object Copy() => new Shock(this);
    }

    public sealed partial class Count : ICopy
    {
        public Count() { }
        public Count(Count o)
        {
            if (o == null) return;
            three = o.three;
            two = o.two;
            twoYou = o.twoYou;
            one = o.one;
        }
        public object Copy() => new Count(this);
    }
}
