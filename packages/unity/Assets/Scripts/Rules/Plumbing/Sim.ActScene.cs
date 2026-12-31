// From packages/sim/src/actScene.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ActSpot : ICopy
    {
        public ActSpot() { }
        public ActSpot(ActSpot o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            officer = o.officer;
            other = o.other;
        }
        public object Copy() => new ActSpot(this);
    }

    public sealed partial class ActRole : ICopy
    {
        public ActRole() { }
        public ActRole(ActRole o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            @is = o.@is;
            look = o.look;
        }
        public object Copy() => new ActRole(this);
    }

    public sealed partial class ActRoleLook : ICopy
    {
        public ActRoleLook() { }
        public ActRoleLook(ActRoleLook o)
        {
            if (o == null) return;
            skin = o.skin;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
            outfit = o.outfit;
            sex = o.sex;
            old = o.old;
            glasses = o.glasses;
            build = o.build;
        }
        public object Copy() => new ActRoleLook(this);
    }

    public sealed partial class ActPick : ICopy
    {
        public ActPick() { }
        public ActPick(ActPick o)
        {
            if (o == null) return;
            spot = o.spot;
            role = o.role;
        }
        public object Copy() => new ActPick(this);
    }

    public sealed partial class ActState : ICopy
    {
        public ActState() { }
        public ActState(ActState o)
        {
            if (o == null) return;
            yes = o.yes;
            held = o.held;
            left = o.left;
        }
        public object Copy() => new ActState(this);
    }

    public sealed partial class ActWaitingResult : ICopy
    {
        public ActWaitingResult() { }
        public ActWaitingResult(ActWaitingResult o)
        {
            if (o == null) return;
            yes = o.yes;
            of = o.of;
        }
        public object Copy() => new ActWaitingResult(this);
    }
}
