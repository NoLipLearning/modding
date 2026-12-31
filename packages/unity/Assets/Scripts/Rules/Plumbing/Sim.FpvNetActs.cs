// From packages/sim/src/fpvNetActs.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FlatResult : XZ, IVec3OrXZ, ISimEventAtOrVec3OrXZ, INoiseAt, IShape19
    {
        public FlatResult() { }
        public FlatResult(FlatResult o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            l = o.l;
        }
        public override object Copy() => new FlatResult(this);
        double IVec3OrXZ.x { get => x; set => x = value; }
        double IVec3OrXZ.z { get => z; set => z = value; }
        double ISimEventAtOrVec3OrXZ.x { get => x; set => x = value; }
        double ISimEventAtOrVec3OrXZ.z { get => z; set => z = value; }
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => default; set => Js.NoField("FlatResult", "y"); }
        double INoiseAt.z { get => z; set => z = value; }
        double? IShape19.x { get => x; set => x = value.Value; }
        double? IShape19.z { get => z; set => z = value.Value; }
    }
}
