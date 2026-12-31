// From packages/sim/src/pursuitRail.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class SpikePoint : ICopy
    {
        public SpikePoint() { }
        public SpikePoint(SpikePoint o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            at = o.at;
            path = o.path;
        }
        public object Copy() => new SpikePoint(this);
    }

    public sealed partial class Rail : ICopy
    {
        public Rail() { }
        public Rail(Rail o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            v = o.v;
            t = o.t;
            total = o.total;
            sAt = o.sAt;
            tAt = o.tAt;
            legs = o.legs;
        }
        public object Copy() => new Rail(this);
    }

    public sealed partial class RailLegs : ICopy
    {
        public RailLegs() { }
        public RailLegs(RailLegs o)
        {
            if (o == null) return;
            s = o.s;
            street = o.street;
            way = o.way;
        }
        public object Copy() => new RailLegs(this);
    }

    public sealed partial class PursuitRailShape : ICopy
    {
        public PursuitRailShape() { }
        public PursuitRailShape(PursuitRailShape o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            v = o.v;
        }
        public object Copy() => new PursuitRailShape(this);
    }
}
