// From packages/sim/src/freeRoam.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FreeRoamShape : ICopy, IFreeRoamShape
    {
        public FreeRoamShape() { }
        public FreeRoamShape(FreeRoamShape o)
        {
            if (o == null) return;
            inc = o.inc;
        }
        public FreeRoamShape(IFreeRoamShape o)
        {
            if (o == null) return;
            inc = o.inc;
        }
        public object Copy() => new FreeRoamShape(this);
        IIncident IFreeRoamShape.inc { get => inc; set => inc = value; }
    }
    [OneOf(typeof(FreeRoamShape))]
    public interface IFreeRoamShape : ICopy
    {
        IIncident inc { get; set; }
    }
}
