// From packages/sim/src/driver/fight.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Blind : ICopy
    {
        public Blind() { }
        public Blind(Blind o)
        {
            if (o == null) return;
            until = o.until;
            mode = o.mode;
            endAt = o.endAt;
            tripAt = o.tripAt;
            phase = o.phase;
        }
        public object Copy() => new Blind(this);
    }

    public sealed partial class Hurt : ICopy, ICollapseDriverH
    {
        public Hurt() { }
        public Hurt(Hurt o)
        {
            if (o == null) return;
            until = o.until;
            mode = o.mode;
            end = o.end;
            zone = o.zone;
            part = o.part;
            dir = o.dir;
            weapon = o.weapon;
        }
        public object Copy() => new Hurt(this);
        string ICollapseDriverH.weapon { get => weapon; set => weapon = value; }
        double ICollapseDriverH.part { get => part; set => part = value; }
        string ICollapseDriverH.zone { get => zone; set => zone = value; }
        Vec3 ICollapseDriverH.dir { get => dir; set => dir = value; }
    }

    public sealed partial class Fight : ICopy
    {
        public Fight() { }
        public Fight(Fight o)
        {
            if (o == null) return;
            rng = o.rng;
            stage = o.stage;
            at = o.at;
            len = o.len;
            rung = o.rung;
            need = o.need;
            dir = o.dir;
            top = o.top;
            rushAt = o.rushAt;
            lastDist = o.lastDist;
            lastAt = o.lastAt;
            closing = o.closing;
            walk = o.walk;
            sprays = o.sprays;
            blind = o.blind;
            hurt = o.hurt;
            probesOut = o.probesOut;
            pullRolled = o.pullRolled;
            sly = o.sly;
            slyAt = o.slyAt;
            fleeMul = o.fleeMul;
        }
        public object Copy() => new Fight(this);
    }

    public sealed partial class Speed : ICopy
    {
        public Speed() { }
        public Speed(Speed o)
        {
            if (o == null) return;
            pace = o.pace;
            step = o.step;
            back = o.back;
            circle = o.circle;
        }
        public object Copy() => new Speed(this);
    }

    public sealed partial class LadderResult : ICopy
    {
        public LadderResult() { }
        public LadderResult(LadderResult o)
        {
            if (o == null) return;
            pose = o.pose;
            yaw = o.yaw;
            swing = o.swing;
        }
        public object Copy() => new LadderResult(this);
    }

    public sealed partial class BlindRunner : ICopy
    {
        public BlindRunner() { }
        public BlindRunner(BlindRunner o)
        {
            if (o == null) return;
            mul = o.mul;
            veer = o.veer;
            trip = o.trip;
            quit = o.quit;
        }
        public object Copy() => new BlindRunner(this);
    }

    public sealed partial class ArmedQuitsHit : ICopy, IArmedQuitsHit
    {
        public ArmedQuitsHit() { }
        public ArmedQuitsHit(ArmedQuitsHit o)
        {
            if (o == null) return;
            part = o.part;
            dir = o.dir;
            weapon = o.weapon;
        }
        public ArmedQuitsHit(IArmedQuitsHit o)
        {
            if (o == null) return;
            part = o.part;
            dir = o.dir;
            weapon = o.weapon;
        }
        public object Copy() => new ArmedQuitsHit(this);
        double IArmedQuitsHit.part { get => part; set => part = value; }
        Vec3 IArmedQuitsHit.dir { get => dir; set => dir = value; }
        string IArmedQuitsHit.weapon { get => weapon; set => weapon = value; }
    }
    [OneOf(typeof(ArmedQuitsHit))]
    public interface IArmedQuitsHit : ICopy
    {
        double part { get; set; }
        Vec3 dir { get; set; }
        string weapon { get; set; }
    }

    public sealed partial class HurtEnd : ICopy
    {
        public HurtEnd() { }
        public HurtEnd(HurtEnd o)
        {
            if (o == null) return;
            collapse = o.collapse;
        }
        public object Copy() => new HurtEnd(this);
    }
}
