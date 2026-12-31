// From packages/sim/src/tumble.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Domino : ICopy
    {
        public Domino() { }
        public Domino(Domino o)
        {
            if (o == null) return;
            most = o.most;
            secs = o.secs;
            reach = o.reach;
            arms = o.arms;
            fast = o.fast;
            falling = o.falling;
        }
        public object Copy() => new Domino(this);
    }

    public sealed partial class Mover : ICopy
    {
        public Mover() { }
        public Mover(Mover o)
        {
            if (o == null) return;
            id = o.id;
            x = o.x;
            z = o.z;
            vx = o.vx;
            vz = o.vz;
            r = o.r;
        }
        public object Copy() => new Mover(this);
    }
}
