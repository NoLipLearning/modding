// From packages/sim/src/combat.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class BigGunEntry : ICopy
    {
        public BigGunEntry() { }
        public BigGunEntry(BigGunEntry o)
        {
            if (o == null) return;
            rounds = o.rounds;
            gap = o.gap;
            hit = o.hit;
            near = o.near;
            far = o.far;
            range = o.range;
        }
        public object Copy() => new BigGunEntry(this);
    }

    public sealed partial class Knife : ICopy
    {
        public Knife() { }
        public Knife(Knife o)
        {
            if (o == null) return;
            reach = o.reach;
            interval = o.interval;
            hit = o.hit;
            damage = o.damage;
        }
        public object Copy() => new Knife(this);
    }

    public sealed partial class ThreatNowResult : ICopy
    {
        public ThreatNowResult() { }
        public ThreatNowResult(ThreatNowResult o)
        {
            if (o == null) return;
            threat = o.threat;
            reason = o.reason;
        }
        public object Copy() => new ThreatNowResult(this);
    }

    public sealed partial class DamageDriverHit : ICopy, IArmedQuitsHit
    {
        public DamageDriverHit() { }
        public DamageDriverHit(DamageDriverHit o)
        {
            if (o == null) return;
            part = o.part;
            dir = o.dir;
            dmg = o.dmg;
            weapon = o.weapon;
        }
        public object Copy() => new DamageDriverHit(this);
        double IArmedQuitsHit.part { get => part; set => part = value; }
        Vec3 IArmedQuitsHit.dir { get => dir; set => dir = value; }
        string IArmedQuitsHit.weapon { get => weapon; set => weapon = value; }
    }

    public sealed partial class Best2 : ICopy
    {
        public Best2() { }
        public Best2(Best2 o)
        {
            if (o == null) return;
            d = o.d;
            si = o.si;
            civ = o.civ;
        }
        public object Copy() => new Best2(this);
    }

    public sealed partial class RoundResult : ICopy
    {
        public RoundResult() { }
        public RoundResult(RoundResult o)
        {
            if (o == null) return;
            glass = o.glass;
            hit = o.hit;
        }
        public object Copy() => new RoundResult(this);
    }
}
