// From packages/sim/src/civilians/target.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CiviliansTargetTarget : ICopy
    {
        public CiviliansTargetTarget() { }
        public CiviliansTargetTarget(CiviliansTargetTarget o)
        {
            if (o == null) return;
            kind = o.kind;
            civ = o.civ;
        }
        public object Copy() => new CiviliansTargetTarget(this);
    }
}
