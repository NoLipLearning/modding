// From packages/sim/src/firstShift.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Moment : ICopy
    {
        public Moment() { }
        public Moment(Moment o)
        {
            if (o == null) return;
            id = o.id;
            text = o.text;
            when = o.when;
        }
        public object Copy() => new Moment(this);
    }

    public sealed partial class FirstShiftShape : ICopy, IFirstShiftShape
    {
        public FirstShiftShape() { }
        public FirstShiftShape(FirstShiftShape o)
        {
            if (o == null) return;
            inc = o.inc;
            d = o.d;
        }
        public FirstShiftShape(IFirstShiftShape o)
        {
            if (o == null) return;
            inc = o.inc;
            d = o.d;
        }
        public object Copy() => new FirstShiftShape(this);
        IIncident IFirstShiftShape.inc { get => inc; set => inc = value; }
        double IFirstShiftShape.d { get => d; set => d = value; }
    }
    [OneOf(typeof(FirstShiftShape))]
    public interface IFirstShiftShape : ICopy
    {
        IIncident inc { get; set; }
        double d { get; set; }
    }
}
