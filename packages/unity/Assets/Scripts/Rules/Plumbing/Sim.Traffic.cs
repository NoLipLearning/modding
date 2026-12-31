// From packages/sim/src/traffic.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Slots : ICopy
    {
        public Slots() { }
        public Slots(Slots o)
        {
            if (o == null) return;
            route = o.route;
            i = o.i;
        }
        public object Copy() => new Slots(this);
    }

    public sealed partial class RelativeResult : ICopy
    {
        public RelativeResult() { }
        public RelativeResult(RelativeResult o)
        {
            if (o == null) return;
            ahead = o.ahead;
            side = o.side;
        }
        public object Copy() => new RelativeResult(this);
    }

    public sealed partial class FollowLaneResult : ICopy
    {
        public FollowLaneResult() { }
        public FollowLaneResult(FollowLaneResult o)
        {
            if (o == null) return;
            target = o.target;
            turnIn = o.turnIn;
            tight = o.tight;
        }
        public object Copy() => new FollowLaneResult(this);
    }

    public sealed partial class Going2 : ICopy
    {
        public Going2() { }
        public Going2(Going2 o)
        {
            if (o == null) return;
            car = o.car;
            way = o.way;
        }
        public object Copy() => new Going2(this);
    }

    public sealed partial class Avoid : ICopy
    {
        public Avoid() { }
        public Avoid(Avoid o)
        {
            if (o == null) return;
            off = o.off;
            around = o.around;
        }
        public object Copy() => new Avoid(this);
    }

    public sealed partial class Things2 : ICopy
    {
        public Things2() { }
        public Things2(Things2 o)
        {
            if (o == null) return;
            this.o = o.o;
            clear = o.clear;
        }
        public object Copy() => new Things2(this);
    }

    public sealed partial class ThingsO : ICopy, IThingsO
    {
        public ThingsO() { }
        public ThingsO(ThingsO o)
        {
            if (o == null) return;
            pos = o.pos;
        }
        public ThingsO(IThingsO o)
        {
            if (o == null) return;
            pos = o.pos;
        }
        public object Copy() => new ThingsO(this);
        XZ IThingsO.pos { get => pos; set => pos = value; }
    }
    [OneOf(typeof(ThingsO))]
    public interface IThingsO : ICopy
    {
        XZ pos { get; set; }
    }

    public sealed partial class Best6 : ICopy
    {
        public Best6() { }
        public Best6(Best6 o)
        {
            if (o == null) return;
            this.o = o.o;
            clear = o.clear;
            ahead = o.ahead;
            lat = o.lat;
        }
        public Best6(Things2 o)
        {
            if (o == null) return;
            this.o = o.o;
            clear = o.clear;
        }
        public object Copy() => new Best6(this);
    }
}
