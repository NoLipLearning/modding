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

    public sealed partial class Shape24 : ICopy, IShape24
    {
        public Shape24() { }
        public Shape24(Shape24 o)
        {
            if (o == null) return;
            part = o.part;
        }
        public Shape24(IShape24 o)
        {
            if (o == null) return;
            part = o.part;
        }
        public object Copy() => new Shape24(this);
        double? IShape24.part { get => part; set => part = value; }
    }
    [OneOf(typeof(Shape24))]
    public interface IShape24 : ICopy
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
