// From packages/shared/src/generator.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class WalkOn : ICopy
    {
        public WalkOn() { }
        public WalkOn(WalkOn o)
        {
            if (o == null) return;
            name = o.name;
            id = o.id;
            asHappened = o.asHappened;
            odds = o.odds;
            chance = o.chance;
            gag = o.gag;
            look = o.look;
            say = o.say;
            until = o.until;
            cap = o.cap;
            sex = o.sex;
            brawls = o.brawls;
            scenes = o.scenes;
        }
        public object Copy() => new WalkOn(this);
    }

    public sealed partial class Shape7 : ICopy
    {
        public Shape7() { }
        public Shape7(Shape7 o)
        {
            if (o == null) return;
            name = o.name;
            id = o.id;
            asHappened = o.asHappened;
            odds = o.odds;
            chance = o.chance;
            gag = o.gag;
            look = o.look;
            say = o.say;
            until = o.until;
            cap = o.cap;
            sex = o.sex;
            brawls = o.brawls;
        }
        public Shape7(WalkOn o)
        {
            if (o == null) return;
            name = o.name;
            id = o.id;
            asHappened = o.asHappened;
            odds = o.odds;
            chance = o.chance;
            gag = o.gag;
            look = o.look;
            say = o.say;
            until = o.until;
            cap = o.cap;
            sex = o.sex;
            brawls = o.brawls;
        }
        public object Copy() => new Shape7(this);
    }
}
