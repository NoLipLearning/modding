// From packages/sim/src/bodies.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Fallen : ICopy
    {
        public Fallen() { }
        public Fallen(Fallen o)
        {
            if (o == null) return;
            rd = o.rd;
            upAt = o.upAt;
        }
        public object Copy() => new Fallen(this);
    }

    public sealed partial class Going : ICopy
    {
        public Going() { }
        public Going(Going o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            vx = o.vx;
            vz = o.vz;
        }
        public object Copy() => new Going(this);
    }

    public sealed partial class Blow : ICopy
    {
        public Blow() { }
        public Blow(Blow o)
        {
            if (o == null) return;
            part = o.part;
            dir = o.dir;
            weapon = o.weapon;
            thrown = o.thrown;
            dead = o.dead;
        }
        public object Copy() => new Blow(this);
    }

    public sealed partial class BlowThrown : ICopy
    {
        public BlowThrown() { }
        public BlowThrown(BlowThrown o)
        {
            if (o == null) return;
            vel = o.vel;
            at = o.at;
        }
        public object Copy() => new BlowThrown(this);
    }

    public sealed partial class Drop : ICopy
    {
        public Drop() { }
        public Drop(Drop o)
        {
            if (o == null) return;
            zone = o.zone;
            blow = o.blow;
            thrown = o.thrown;
            dead = o.dead;
            up = o.up;
        }
        public object Copy() => new Drop(this);
    }

    public sealed partial class BodiesPerson : ICopy, IStepRisingFindResultWho, IBodiesPerson
    {
        public BodiesPerson() { }
        public BodiesPerson(BodiesPerson o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            up = o.up;
            pose = o.pose;
        }
        public BodiesPerson(IBodiesPerson o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            up = o.up;
            pose = o.pose;
        }
        public object Copy() => new BodiesPerson(this);
        XZ IStepRisingFindResultWho.pos { get => pos; set => pos = (Vec3)value; }
        double IStepRisingFindResultWho.yaw { get => yaw; set => yaw = value; }
        object IStepRisingFindResultWho.pose { get => pose; set => pose = value; }
        Vec3 IBodiesPerson.pos { get => pos; set => pos = value; }
        double IBodiesPerson.yaw { get => yaw; set => yaw = value; }
        double? IBodiesPerson.up { get => up; set => up = value; }
        object IBodiesPerson.pose { get => pose; set => pose = value; }
    }
    [OneOf(typeof(BodiesPerson))]
    public interface IBodiesPerson : ICopy
    {
        Vec3 pos { get; set; }
        double yaw { get; set; }
        double? up { get; set; }
        object pose { get; set; }
    }

    public sealed partial class BodiesFound : ICopy, IStepRisingFindResult
    {
        public BodiesFound() { }
        public BodiesFound(BodiesFound o)
        {
            if (o == null) return;
            who = o.who;
            down = o.down;
            pose = o.pose;
            officer = o.officer;
        }
        public object Copy() => new BodiesFound(this);
        IStepRisingFindResultWho IStepRisingFindResult.who { get => (IStepRisingFindResultWho)who; set => who = (IBodiesPerson)value; }
        bool IStepRisingFindResult.down { get => down; set => down = value; }
    }

    public sealed partial class HitAgainArg : ICopy
    {
        public HitAgainArg() { }
        public HitAgainArg(HitAgainArg o)
        {
            if (o == null) return;
            blow = o.blow;
            by = o.by;
            dead = o.dead;
        }
        public object Copy() => new HitAgainArg(this);
    }

    public sealed partial class BodyFrameResult : ICopy
    {
        public BodyFrameResult() { }
        public BodyFrameResult(BodyFrameResult o)
        {
            if (o == null) return;
            body = o.body;
        }
        public object Copy() => new BodyFrameResult(this);
    }
}
