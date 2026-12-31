// From packages/sim/src/fists.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Shove : ICopy
    {
        public Shove() { }
        public Shove(Shove o)
        {
            if (o == null) return;
            reach = o.reach;
            cone = o.cone;
            cd = o.cd;
            push = o.push;
            stagger = o.stagger;
            knockDown = o.knockDown;
        }
        public object Copy() => new Shove(this);
    }

    public sealed partial class Punch : ICopy
    {
        public Punch() { }
        public Punch(Punch o)
        {
            if (o == null) return;
            windup = o.windup;
            reach = o.reach;
            cone = o.cone;
            damage = o.damage;
            stagger = o.stagger;
            knockDown = o.knockDown;
            recover = o.recover;
            missRecover = o.missRecover;
        }
        public object Copy() => new Punch(this);
    }

    public sealed partial class Hook : ICopy
    {
        public Hook() { }
        public Hook(Hook o)
        {
            if (o == null) return;
            windup = o.windup;
            rushFrom = o.rushFrom;
            reach = o.reach;
            dodge = o.dodge;
            hit = o.hit;
            damage = o.damage;
            follow = o.follow;
            missFollow = o.missFollow;
            cd = o.cd;
            reel = o.reel;
        }
        public object Copy() => new Hook(this);
    }

    public sealed partial class FistsTarget : ICopy, IBest4
    {
        public FistsTarget() { }
        public FistsTarget(FistsTarget o)
        {
            if (o == null) return;
            kind = o.kind;
            i = o.i;
            dist = o.dist;
            p = o.p;
            oi = o.oi;
        }
        public object Copy() => new FistsTarget(this);
        string IBest4.kind { get => kind; set => kind = value; }
        double? IBest4.i { get => i; set => i = value; }
        double IBest4.dist { get => dist; set => dist = value; }
        OnFoot IBest4.p { get => p; set => p = value; }
        double? IBest4.oi { get => oi; set => oi = value; }
    }
}
