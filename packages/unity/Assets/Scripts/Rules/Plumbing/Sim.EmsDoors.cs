// From packages/sim/src/emsDoors.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Hinge : ICopy
    {
        public Hinge() { }
        public Hinge(Hinge o)
        {
            if (o == null) return;
            back = o.back;
            cab = o.cab;
        }
        public object Copy() => new Hinge(this);
    }

    public sealed partial class HingeBack : ICopy
    {
        public HingeBack() { }
        public HingeBack(HingeBack o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            handle = o.handle;
            edge = o.edge;
            y = o.y;
        }
        public object Copy() => new HingeBack(this);
    }

    public sealed partial class StandSpot : XZ, IVec3OrXZ, ISimEventAtOrVec3OrXZ, INoiseAt, IShape17, IStandSpot
    {
        public StandSpot() { }
        public StandSpot(StandSpot o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            turn = o.turn;
        }
        public StandSpot(IStandSpot o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            turn = o.turn;
        }
        public StandSpot(XZ o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
        }
        public override object Copy() => new StandSpot(this);
        double IVec3OrXZ.x { get => x; set => x = value; }
        double IVec3OrXZ.z { get => z; set => z = value; }
        double ISimEventAtOrVec3OrXZ.x { get => x; set => x = value; }
        double ISimEventAtOrVec3OrXZ.z { get => z; set => z = value; }
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => default; set => Js.NoField("StandSpot", "y"); }
        double INoiseAt.z { get => z; set => z = value; }
        double? IShape17.x { get => x; set => x = value.Value; }
        double? IShape17.z { get => z; set => z = value.Value; }
        double IStandSpot.x { get => x; set => x = value; }
        double IStandSpot.z { get => z; set => z = value; }
        double? IStandSpot.turn { get => turn; set => turn = value; }
    }
    [OneOf(typeof(StandSpot))]
    public interface IStandSpot : ICopy, IVec3OrXZ, ISimEventAtOrVec3OrXZ, INoiseAt, IShape17
    {
        new double x { get; set; }
        new double z { get; set; }
        double? turn { get; set; }
    }

    public sealed partial class StandGrips : ICopy
    {
        public StandGrips() { }
        public StandGrips(StandGrips o)
        {
            if (o == null) return;
            hand = o.hand;
            leaf = o.leaf;
            r = o.r;
            y = o.y;
            this.k = o.k;
        }
        public object Copy() => new StandGrips(this);
        public StandGrips Assign(CabGrip o)
        {
            if (o == null) return this;
            r = o.r;
            y = o.y;
            return this;
        }
    }
}
