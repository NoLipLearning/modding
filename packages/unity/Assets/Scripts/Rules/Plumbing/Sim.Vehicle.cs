// From packages/sim/src/vehicle.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class SeatOfResult2 : ICopy, ISeatOfResult2
    {
        public SeatOfResult2() { }
        public SeatOfResult2(SeatOfResult2 o)
        {
            if (o == null) return;
            car = o.car;
            seat = o.seat;
        }
        public SeatOfResult2(ISeatOfResult2 o)
        {
            if (o == null) return;
            car = o.car;
            seat = o.seat;
        }
        public object Copy() => new SeatOfResult2(this);
        Vehicle ISeatOfResult2.car { get => car; set => car = value; }
        double ISeatOfResult2.seat { get => seat; set => seat = value; }
    }
    [OneOf(typeof(SeatOfResult2))]
    public interface ISeatOfResult2 : ICopy
    {
        Vehicle car { get; set; }
        double seat { get; set; }
    }

    public sealed partial class Best7 : ICopy, ISeatOfResult2
    {
        public Best7() { }
        public Best7(Best7 o)
        {
            if (o == null) return;
            car = o.car;
            seat = o.seat;
            d = o.d;
        }
        public object Copy() => new Best7(this);
        Vehicle ISeatOfResult2.car { get => car; set => car = value; }
        double ISeatOfResult2.seat { get => seat; set => seat = value; }
    }

    public sealed partial class Hit2 : ICopy
    {
        public Hit2() { }
        public Hit2(Hit2 o)
        {
            if (o == null) return;
            at = o.at;
            other = o.other;
        }
        public object Copy() => new Hit2(this);
    }

    public sealed partial class Spots3 : ICopy
    {
        public Spots3() { }
        public Spots3(Spots3 o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            d = o.d;
        }
        public object Copy() => new Spots3(this);
    }
}
