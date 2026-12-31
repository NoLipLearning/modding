// From packages/sim/src/jump.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Jump2 : ICopy
    {
        public Jump2() { }
        public Jump2(Jump2 o)
        {
            if (o == null) return;
            gravity = o.gravity;
            speed = o.speed;
            coyote = o.coyote;
            buffer = o.buffer;
            step = o.step;
            mantleMin = o.mantleMin;
            mantleMax = o.mantleMax;
            mantleReach = o.mantleReach;
            mantleTime = o.mantleTime;
            bigSpeed = o.bigSpeed;
            bigGravity = o.bigGravity;
        }
        public object Copy() => new Jump2(this);
    }

    public sealed partial class OfficerJump : ICopy
    {
        public OfficerJump() { }
        public OfficerJump(OfficerJump o)
        {
            if (o == null) return;
            vy = o.vy;
            air = o.air;
            buf = o.buf;
            was = o.was;
            mantle = o.mantle;
        }
        public object Copy() => new OfficerJump(this);
    }

    public sealed partial class OfficerJumpMantle : ICopy
    {
        public OfficerJumpMantle() { }
        public OfficerJumpMantle(OfficerJumpMantle o)
        {
            if (o == null) return;
            t = o.t;
            y0 = o.y0;
            y1 = o.y1;
            x0 = o.x0;
            z0 = o.z0;
            x1 = o.x1;
            z1 = o.z1;
        }
        public object Copy() => new OfficerJumpMantle(this);
    }
}
