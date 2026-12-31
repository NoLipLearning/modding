// From packages/sim/src/unsteady.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class SwayToP : ICopy, ISwayToP
    {
        public SwayToP() { }
        public SwayToP(SwayToP o)
        {
            if (o == null) return;
            sway = o.sway;
        }
        public SwayToP(ISwayToP o)
        {
            if (o == null) return;
            sway = o.sway;
        }
        public object Copy() => new SwayToP(this);
        double? ISwayToP.sway { get => sway; set => sway = value; }
    }
    [OneOf(typeof(SwayToP))]
    public interface ISwayToP : ICopy
    {
        double? sway { get; set; }
    }
}
