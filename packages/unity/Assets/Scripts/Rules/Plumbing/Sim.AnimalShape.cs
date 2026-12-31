// From packages/sim/src/animalShape.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class AnimalHit : ICopy
    {
        public AnimalHit() { }
        public AnimalHit(AnimalHit o)
        {
            if (o == null) return;
            t = o.t;
            part = o.part;
            n = o.n;
        }
        public object Copy() => new AnimalHit(this);
    }

    public sealed partial class HitAnimalAt : ICopy
    {
        public HitAnimalAt() { }
        public HitAnimalAt(HitAnimalAt o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            yaw = o.yaw;
            size = o.size;
        }
        public HitAnimalAt(Critter o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            yaw = o.yaw;
            size = o.size;
        }
        public object Copy() => new HitAnimalAt(this);
    }
}
