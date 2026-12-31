// From packages/sim/src/carHit.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CarHit2 : ICopy
    {
        public CarHit2() { }
        public CarHit2(CarHit2 o)
        {
            if (o == null) return;
            tap = o.tap;
            hit = o.hit;
            sideHit = o.sideHit;
            launchFrom = o.launchFrom;
            launch = o.launch;
            kill = o.kill;
            person = o.person;
            reel = o.reel;
            limp = o.limp;
            @out = o.@out;
            officerFloor = o.officerFloor;
        }
        public object Copy() => new CarHit2(this);
    }

    public sealed partial class Reel : ICopy
    {
        public Reel() { }
        public Reel(Reel o)
        {
            if (o == null) return;
            at = o.at;
            until = o.until;
            vx = o.vx;
            vz = o.vz;
            secs = o.secs;
            sway = o.sway;
            again = o.again;
            blind = o.blind;
        }
        public object Copy() => new Reel(this);
    }

    public sealed partial class ReelBlind : ICopy
    {
        public ReelBlind() { }
        public ReelBlind(ReelBlind o)
        {
            if (o == null) return;
            way = o.way;
            x = o.x;
            z = o.z;
            trips = o.trips;
        }
        public object Copy() => new ReelBlind(this);
    }

    public sealed partial class OnFoot : ICopy
    {
        public OnFoot() { }
        public OnFoot(OnFoot o)
        {
            if (o == null) return;
            id = o.id;
            kind = o.kind;
            i = o.i;
            pos = o.pos;
        }
        public object Copy() => new OnFoot(this);
    }
}
