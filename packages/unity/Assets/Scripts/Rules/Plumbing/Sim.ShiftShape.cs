// From packages/sim/src/shiftShape.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ShiftShapeShape : ICopy, IShiftShapeShape
    {
        public ShiftShapeShape() { }
        public ShiftShapeShape(ShiftShapeShape o)
        {
            if (o == null) return;
            inc = o.inc;
        }
        public ShiftShapeShape(IShiftShapeShape o)
        {
            if (o == null) return;
            inc = o.inc;
        }
        public object Copy() => new ShiftShapeShape(this);
        ISceneCastIncCivilians IShiftShapeShape.inc { get => inc; set => inc = value; }
    }
    [OneOf(typeof(ShiftShapeShape))]
    public interface IShiftShapeShape : ICopy
    {
        ISceneCastIncCivilians inc { get; set; }
    }
}
