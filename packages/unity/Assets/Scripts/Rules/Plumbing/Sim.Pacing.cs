// From packages/sim/src/pacing.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class PacedCall : ICopy
    {
        public PacedCall() { }
        public PacedCall(PacedCall o)
        {
            if (o == null) return;
            kind = o.kind;
            district = o.district;
            siteId = o.siteId;
        }
        public object Copy() => new PacedCall(this);
    }

    public sealed partial class PacingShape : ICopy, IFreeRoamShape, IShiftShapeShape, IPacingShape
    {
        public PacingShape() { }
        public PacingShape(PacingShape o)
        {
            if (o == null) return;
            inc = o.inc;
            siteId = o.siteId;
        }
        public PacingShape(IPacingShape o)
        {
            if (o == null) return;
            inc = o.inc;
            siteId = o.siteId;
        }
        public object Copy() => new PacingShape(this);
        IIncident IFreeRoamShape.inc { get => inc; set => inc = value; }
        ISceneCastIncCivilians IShiftShapeShape.inc { get => (ISceneCastIncCivilians)inc; set => inc = (IIncident)value; }
        IIncident IPacingShape.inc { get => inc; set => inc = value; }
        string IPacingShape.siteId { get => siteId; set => siteId = value; }
    }
    [OneOf(typeof(PacingShape))]
    public interface IPacingShape : ICopy, IFreeRoamShape, IShiftShapeShape
    {
        new IIncident inc { get; set; }
        string siteId { get; set; }
    }
}
