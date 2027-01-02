// From packages/sim/src/ragdoll/tase.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class TaseFalls : ICopy
    {
        public TaseFalls() { }
        public TaseFalls(TaseFalls o)
        {
            if (o == null) return;
            way = o.way;
            via = o.via;
            spin = o.spin;
        }
        public object Copy() => new TaseFalls(this);
    }

    public sealed partial class TaseRun : ICopy
    {
        public TaseRun() { }
        public TaseRun(TaseRun o)
        {
            if (o == null) return;
            fall = o.fall;
            at = o.at;
            zap = o.zap;
            @lock = o.@lock;
            low = o.low;
            yaw = o.yaw;
            way = o.way;
            speed = o.speed;
            spin = o.spin;
            pose = o.pose;
            lowPose = o.lowPose;
            vx = o.vx;
            vz = o.vz;
            over = o.over;
            shape = o.shape;
            turn = o.turn;
            slid = o.slid;
            act = o.act;
        }
        public object Copy() => new TaseRun(this);
    }

    public sealed partial class Shocked : ICopy
    {
        public Shocked() { }
        public Shocked(Shocked o)
        {
            if (o == null) return;
            id = o.id;
            yaw = o.yaw;
            pose = o.pose;
            vx = o.vx;
            vz = o.vz;
            lying = o.lying;
        }
        public object Copy() => new Shocked(this);
    }
}
