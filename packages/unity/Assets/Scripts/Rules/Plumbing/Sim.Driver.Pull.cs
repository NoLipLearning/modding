// From packages/sim/src/driver/pull.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Pull : ICopy
    {
        public Pull() { }
        public Pull(Pull o)
        {
            if (o == null) return;
            grab = o.grab;
            stay = o.stay;
            loose = o.loose;
            @out = o.@out;
            speed = o.speed;
            room = o.room;
            calm = o.calm;
            busy = o.busy;
            rest = o.rest;
            tired = o.tired;
        }
        public object Copy() => new Pull(this);
    }

    public sealed partial class DriverPullHeld : ICopy
    {
        public DriverPullHeld() { }
        public DriverPullHeld(DriverPullHeld o)
        {
            if (o == null) return;
            oi = o.oi;
            alone = o.alone;
            at = o.at;
            from = o.from;
            back = o.back;
        }
        public object Copy() => new DriverPullHeld(this);
    }

    public sealed partial class DriverPullPull : ICopy
    {
        public DriverPullPull() { }
        public DriverPullPull(DriverPullPull o)
        {
            if (o == null) return;
            held = o.held;
            said = o.said;
            since = o.since;
            over = o.over;
        }
        public object Copy() => new DriverPullPull(this);
    }

    public sealed partial class PullCountResult : ICopy
    {
        public PullCountResult() { }
        public PullCountResult(PullCountResult o)
        {
            if (o == null) return;
            have = o.have;
            need = o.need;
            other = o.other;
        }
        public object Copy() => new PullCountResult(this);
    }
}
