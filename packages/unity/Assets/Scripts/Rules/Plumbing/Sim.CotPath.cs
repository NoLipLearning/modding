// From packages/sim/src/cotPath.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CotSpot : XZ, IVec3OrXZ, ISimEventAtOrVec3OrXZ, INoiseAt, IShape17
    {
        public CotSpot() { }
        public CotSpot(CotSpot o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
        }
        public override object Copy() => new CotSpot(this);
        double IVec3OrXZ.x { get => x; set => x = value; }
        double IVec3OrXZ.z { get => z; set => z = value; }
        double ISimEventAtOrVec3OrXZ.x { get => x; set => x = value; }
        double ISimEventAtOrVec3OrXZ.z { get => z; set => z = value; }
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => default; set => Js.NoField("CotSpot", "y"); }
        double INoiseAt.z { get => z; set => z = value; }
        double? IShape17.x { get => x; set => x = value.Value; }
        double? IShape17.z { get => z; set => z = value.Value; }
    }

    public sealed partial class StandUpWas : ICopy, ISeen, IStandUpWas
    {
        public StandUpWas() { }
        public StandUpWas(StandUpWas o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
        }
        public StandUpWas(IStandUpWas o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
        }
        public object Copy() => new StandUpWas(this);
        Vec3 ISeen.pos { get => pos; set => pos = value; }
        double ISeen.yaw { get => yaw; set => yaw = value; }
        double? ISeen.up { get => default; set => Js.NoField("StandUpWas", "up"); }
        Vec3 IStandUpWas.pos { get => pos; set => pos = value; }
        double IStandUpWas.yaw { get => yaw; set => yaw = value; }
    }
    [OneOf(typeof(StandUpWas))]
    public interface IStandUpWas : ICopy, ISeen
    {
        new Vec3 pos { get; set; }
        new double yaw { get; set; }
    }

    public sealed partial class AlongResult : ICopy
    {
        public AlongResult() { }
        public AlongResult(AlongResult o)
        {
            if (o == null) return;
            at = o.at;
            part = o.part;
        }
        public object Copy() => new AlongResult(this);
    }

    public sealed partial class CotWayResult : ICopy
    {
        public CotWayResult() { }
        public CotWayResult(CotWayResult o)
        {
            if (o == null) return;
            way = o.way;
            part = o.part;
        }
        public object Copy() => new CotWayResult(this);
    }

    public sealed partial class Near : ICopy
    {
        public Near() { }
        public Near(Near o)
        {
            if (o == null) return;
            this.k = o.k;
            d = o.d;
        }
        public object Copy() => new Near(this);
    }
}
