// From packages/sim/src/driver/pile.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Pile : ICopy
    {
        public Pile() { }
        public Pile(Pile o)
        {
            if (o == null) return;
            up = o.up;
            land = o.land;
            strike = o.strike;
            swing = o.swing;
            over = o.over;
            @out = o.@out;
            near = o.near;
            reach = o.reach;
        }
        public object Copy() => new Pile(this);
    }

    public sealed partial class DriverPilePile : ICopy
    {
        public DriverPilePile() { }
        public DriverPilePile(DriverPilePile o)
        {
            if (o == null) return;
            spots = o.spots;
            n = o.n;
            from = o.from;
            by = o.by;
            to = o.to;
            landed = o.landed;
            hits = o.hits;
            over = o.over;
        }
        public object Copy() => new DriverPilePile(this);
        public DriverPilePile Assign(NextResult o)
        {
            if (o == null) return this;
            by = o.by;
            to = o.to;
            return this;
        }
    }

    public sealed partial class NextResult : ICopy
    {
        public NextResult() { }
        public NextResult(NextResult o)
        {
            if (o == null) return;
            by = o.by;
            to = o.to;
        }
        public object Copy() => new NextResult(this);
    }

    public sealed partial class InPileResult : ICopy
    {
        public InPileResult() { }
        public InPileResult(InPileResult o)
        {
            if (o == null) return;
            pose = o.pose;
            yaw = o.yaw;
            to = o.to;
            this.k = o.k;
        }
        public object Copy() => new InPileResult(this);
    }
}
