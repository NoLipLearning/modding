// From packages/sim/src/stopCar.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ShotAtWheelWho : ICopy, IShotAtWheelWho
    {
        public ShotAtWheelWho() { }
        public ShotAtWheelWho(ShotAtWheelWho o)
        {
            if (o == null) return;
            id = o.id;
            pos = o.pos;
        }
        public ShotAtWheelWho(IShotAtWheelWho o)
        {
            if (o == null) return;
            id = o.id;
            pos = o.pos;
        }
        public object Copy() => new ShotAtWheelWho(this);
        string IShotAtWheelWho.id { get => id; set => id = value; }
        Vec3 IShotAtWheelWho.pos { get => pos; set => pos = value; }
    }
    [OneOf(typeof(ShotAtWheelWho))]
    public interface IShotAtWheelWho : ICopy
    {
        string id { get; set; }
        Vec3 pos { get; set; }
    }

    public sealed partial class Moved : ICopy
    {
        public Moved() { }
        public Moved(Moved o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            @out = o.@out;
        }
        public object Copy() => new Moved(this);
    }
}
