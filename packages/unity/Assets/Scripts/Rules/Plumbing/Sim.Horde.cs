// From packages/sim/src/horde.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Horde2 : ICopy
    {
        public Horde2() { }
        public Horde2(Horde2 o)
        {
            if (o == null) return;
            pool = o.pool;
            aliveCap = o.aliveCap;
            bodyCap = o.bodyCap;
            meleeSlots = o.meleeSlots;
            shooterSlots = o.shooterSlots;
            ring = o.ring;
            breather = o.breather;
            fence = o.fence;
            spawnNear = o.spawnNear;
            spawnFar = o.spawnFar;
            run = o.run;
            walk = o.walk;
            knifeWindup = o.knifeWindup;
            knifeDamage = o.knifeDamage;
            gunAim = o.gunAim;
            gunHit = o.gunHit;
            gunRange = o.gunRange;
            gunDamage = o.gunDamage;
        }
        public object Copy() => new Horde2(this);
    }

    public sealed partial class Roles : ICopy
    {
        public Roles() { }
        public Roles(Roles o)
        {
            if (o == null) return;
            leaderHp = o.leaderHp;
            leaderCd = o.leaderCd;
            flankAngle = o.flankAngle;
            flankRadius = o.flankRadius;
            flankedAngle = o.flankedAngle;
            flankGiveUp = o.flankGiveUp;
            followTighten = o.followTighten;
            scareRadius = o.scareRadius;
            fleeFor = o.fleeFor;
            fleeRun = o.fleeRun;
        }
        public object Copy() => new Roles(this);
    }

    public sealed partial class Fighter : ICopy
    {
        public Fighter() { }
        public Fighter(Fighter o)
        {
            if (o == null) return;
            role = o.role;
            flankSide = o.flankSide;
            flanked = o.flanked;
            flankA = o.flankA;
            bornAt = o.bornAt;
            fleeUntil = o.fleeUntil;
            weapon = o.weapon;
            special = o.special;
            slot = o.slot;
            windAt = o.windAt;
            hand = o.hand;
            from = o.from;
            cd = o.cd;
            follow = o.follow;
            missed = o.missed;
            strafe = o.strafe;
            strafeAt = o.strafeAt;
            downAt = o.downAt;
            pathAt = o.pathAt;
            target = o.target;
        }
        public object Copy() => new Fighter(this);
    }

    public sealed partial class HordeState : ICopy, IHeatStateOrHordeState
    {
        public HordeState() { }
        public HordeState(HordeState o)
        {
            if (o == null) return;
            wave = o.wave;
            toSpawn = o.toSpawn;
            nextWaveAt = o.nextWaveAt;
            downed = o.downed;
            downedBy = o.downedBy;
            center = o.center;
            landed = o.landed;
            props = o.props;
            roleRng = o.roleRng;
            rolePlan = o.rolePlan;
            protest = o.protest;
        }
        public object Copy() => new HordeState(this);
        double IHeatStateOrHordeState.landed { get => landed; set => landed = value; }
    }

    [OneOf(typeof(HordeState), typeof(HeatState))]
    public interface IHeatStateOrHordeState : ICopy
    {
        double landed { get; set; }
    }

    public sealed partial class HordeProp : ICopy
    {
        public HordeProp() { }
        public HordeProp(HordeProp o)
        {
            if (o == null) return;
            id = o.id;
            kind = o.kind;
            pos = o.pos;
            gone = o.gone;
        }
        public object Copy() => new HordeProp(this);
    }

    public sealed partial class PropKindsEntry : ICopy
    {
        public PropKindsEntry() { }
        public PropKindsEntry(PropKindsEntry o)
        {
            if (o == null) return;
            mult = o.mult;
            hits = o.hits;
            reach = o.reach;
            down = o.down;
        }
        public object Copy() => new PropKindsEntry(this);
    }

    public sealed partial class Specials : ICopy
    {
        public Specials() { }
        public Specials(Specials o)
        {
            if (o == null) return;
            toughEvery = o.toughEvery;
            weddingEvery = o.weddingEvery;
            shootoutEvery = o.shootoutEvery;
            toughHp = o.toughHp;
        }
        public object Copy() => new Specials(this);
    }

    public sealed partial class HordeShape : ICopy, IHordeShape
    {
        public HordeShape() { }
        public HordeShape(HordeShape o)
        {
            if (o == null) return;
            civilians = o.civilians;
        }
        public HordeShape(IHordeShape o)
        {
            if (o == null) return;
            civilians = o.civilians;
        }
        public object Copy() => new HordeShape(this);
        List<IRecordingCivilians> IHordeShape.civilians { get => civilians; set => civilians = value; }
    }
    [OneOf(typeof(HordeShape))]
    public interface IHordeShape : ICopy
    {
        List<IRecordingCivilians> civilians { get; set; }
    }
}
