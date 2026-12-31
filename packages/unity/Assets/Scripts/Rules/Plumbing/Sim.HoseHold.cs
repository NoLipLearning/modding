// From packages/sim/src/hoseHold.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Hose : ICopy
    {
        public Hose() { }
        public Hose(Hose o)
        {
            if (o == null) return;
            reach = o.reach;
            stand = o.stand;
            brace = o.brace;
            rest = o.rest;
            push = o.push;
            speed = o.speed;
            @long = o.@long;
            floors = o.floors;
            spare = o.spare;
            whips = o.whips;
            dare = o.dare;
            encore = o.encore;
        }
        public object Copy() => new Hose(this);
    }

    public sealed partial class Nozzle : ICopy
    {
        public Nozzle() { }
        public Nozzle(Nozzle o)
        {
            if (o == null) return;
            ahead = o.ahead;
            right = o.right;
            down = o.down;
        }
        public object Copy() => new Nozzle(this);
    }

    public sealed partial class NozzleFightResult : ICopy
    {
        public NozzleFightResult() { }
        public NozzleFightResult(NozzleFightResult o)
        {
            if (o == null) return;
            yaw = o.yaw;
            pitch = o.pitch;
        }
        public object Copy() => new NozzleFightResult(this);
    }

    public sealed partial class HoseHold : ICopy
    {
        public HoseHold() { }
        public HoseHold(HoseHold o)
        {
            if (o == null) return;
            man = o.man;
            load = o.load;
            on = o.on;
            held = o.held;
            hp = o.hp;
            drag = o.drag;
        }
        public object Copy() => new HoseHold(this);
    }

    public sealed partial class HoseHoldDrag : ICopy
    {
        public HoseHoldDrag() { }
        public HoseHoldDrag(HoseHoldDrag o)
        {
            if (o == null) return;
            until = o.until;
            yaw = o.yaw;
            dir = o.dir;
        }
        public object Copy() => new HoseHoldDrag(this);
    }

    public sealed partial class LooseHose : ICopy
    {
        public LooseHose() { }
        public LooseHose(LooseHose o)
        {
            if (o == null) return;
            man = o.man;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            from = o.from;
            wet = o.wet;
        }
        public object Copy() => new LooseHose(this);
    }

    public sealed partial class HoseHoldRulesShape : ICopy
    {
        public HoseHoldRulesShape() { }
        public HoseHoldRulesShape(HoseHoldRulesShape o)
        {
            if (o == null) return;
            to = o.to;
            face = o.face;
            near = o.near;
            act = o.act;
        }
        public object Copy() => new HoseHoldRulesShape(this);
    }

    public sealed partial class HeldHose : ICopy
    {
        public HeldHose() { }
        public HeldHose(HeldHose o)
        {
            if (o == null) return;
            man = o.man;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            oi = o.oi;
            load = o.load;
            on = o.on;
        }
        public object Copy() => new HeldHose(this);
    }

    public sealed partial class HoseFrameResult : ICopy
    {
        public HoseFrameResult() { }
        public HoseFrameResult(HoseFrameResult o)
        {
            if (o == null) return;
            held = o.held;
        }
        public object Copy() => new HoseFrameResult(this);
    }
}
