// From packages/sim/src/shotgun.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Pellet : ICopy
    {
        public Pellet() { }
        public Pellet(Pellet o)
        {
            if (o == null) return;
            dir = o.dir;
            hit = o.hit;
            dmg = o.dmg;
        }
        public object Copy() => new Pellet(this);
    }

    public sealed partial class Shape22 : ICopy, IShape22
    {
        public Shape22() { }
        public Shape22(Shape22 o)
        {
            if (o == null) return;
            part = o.part;
        }
        public Shape22(IShape22 o)
        {
            if (o == null) return;
            part = o.part;
        }
        public object Copy() => new Shape22(this);
        double? IShape22.part { get => part; set => part = value; }
    }
    [OneOf(typeof(Shape22))]
    public interface IShape22 : ICopy
    {
        double? part { get; set; }
    }

    public sealed partial class Civs2 : ICopy
    {
        public Civs2() { }
        public Civs2(Civs2 o)
        {
            if (o == null) return;
            zone = o.zone;
            dmg = o.dmg;
            top = o.top;
            blow = o.blow;
        }
        public object Copy() => new Civs2(this);
    }
}
