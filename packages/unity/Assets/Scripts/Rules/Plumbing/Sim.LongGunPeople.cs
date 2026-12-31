// From packages/sim/src/longGunPeople.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class LongGunRadio : ICopy
    {
        public LongGunRadio() { }
        public LongGunRadio(LongGunRadio o)
        {
            if (o == null) return;
            warranted = o.warranted;
            unwarranted = o.unwarranted;
        }
        public object Copy() => new LongGunRadio(this);
    }
}
