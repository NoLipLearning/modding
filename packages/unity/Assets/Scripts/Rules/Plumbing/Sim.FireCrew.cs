// From packages/sim/src/fireCrew.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FireMan : ICopy, IAny, IAny2, ICivilianOrFireManOrWalker, IFireManOrWalker, IFireManOrFront, IWho, IFireManOrK9UnitHandler, IFireManOrK9UnitHandlerOrMedic, IAny3, IBodiesPerson, IStepRisingFindResultWho
    {
        public FireMan() { }
        public FireMan(FireMan o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            act = o.act;
            since = o.since;
            path = o.path;
            gone = o.gone;
            up = o.up;
            outAt = o.outAt;
            spot = o.spot;
            dryUntil = o.dryUntil;
            clear = o.clear;
            run = o.run;
            lieFor = o.lieFor;
            full = o.full;
            ride = o.ride;
            aim = o.aim;
            spin = o.spin;
        }
        public object Copy() => new FireMan(this);
        Vec3 IAny.pos { get => pos; set => pos = value; }
        double IAny.yaw { get => yaw; set => yaw = value; }
        Vec3 IAny2.pos { get => pos; set => pos = value; }
        double IAny2.yaw { get => yaw; set => yaw = value; }
        Vec3 ICivilianOrFireManOrWalker.pos { get => pos; set => pos = value; }
        double ICivilianOrFireManOrWalker.yaw { get => yaw; set => yaw = value; }
        Vec3 IFireManOrWalker.pos { get => pos; set => pos = value; }
        double IFireManOrWalker.yaw { get => yaw; set => yaw = value; }
        double? IFireManOrWalker.up { get => up; set => up = value; }
        double? IFireManOrWalker.ride { get => ride; set => ride = value; }
        Vec3 IFireManOrFront.pos { get => pos; set => pos = value; }
        double IFireManOrFront.yaw { get => yaw; set => yaw = value; }
        string IFireManOrFront.act { get => act; set => act = value; }
        List<object> IFireManOrFront.path { get => path?.ConvertAll<object>(x3 => x3); set => path = value?.ConvertAll(x4 => (Vec3)x4); }
        bool IFireManOrFront.gone { get => gone; set => gone = value; }
        Vec3 IWho.pos { get => pos; set => pos = value; }
        double IWho.yaw { get => yaw; set => yaw = value; }
        Vec3 IFireManOrK9UnitHandler.pos { get => pos; set => pos = value; }
        double IFireManOrK9UnitHandler.yaw { get => yaw; set => yaw = value; }
        Vec3 IFireManOrK9UnitHandlerOrMedic.pos { get => pos; set => pos = value; }
        double IFireManOrK9UnitHandlerOrMedic.yaw { get => yaw; set => yaw = value; }
        Vec3 IAny3.pos { get => pos; set => pos = value; }
        double IAny3.yaw { get => yaw; set => yaw = value; }
        Vec3 IBodiesPerson.pos { get => pos; set => pos = value; }
        double IBodiesPerson.yaw { get => yaw; set => yaw = value; }
        double? IBodiesPerson.up { get => up; set => up = value; }
        object IBodiesPerson.pose { get => default; set => Js.NoField("FireMan", "pose"); }
        XZ IStepRisingFindResultWho.pos { get => pos; set => pos = (Vec3)value; }
        double IStepRisingFindResultWho.yaw { get => yaw; set => yaw = value; }
        object IStepRisingFindResultWho.pose { get => default; set => Js.NoField("FireMan", "pose"); }
    }

    [OneOf(typeof(FireMan), typeof(Walker))]
    public interface IFireManOrWalker : ICopy, IAny, IAny2, ICivilianOrFireManOrWalker, IWho, IAny3, IBodiesPerson, IStepRisingFindResultWho
    {
        new Vec3 pos { get; set; }
        new double yaw { get; set; }
        new double? up { get; set; }
        double? ride { get; set; }
    }

    [OneOf(typeof(FireMan), typeof(Front))]
    public interface IFireManOrFront : ICopy
    {
        Vec3 pos { get; set; }
        double yaw { get; set; }
        string act { get; set; }
        List<object> path { get; set; }
        bool gone { get; set; }
    }

    public sealed partial class FireManRun : ICopy
    {
        public FireManRun() { }
        public FireManRun(FireManRun o)
        {
            if (o == null) return;
            v = o.v;
            dir = o.dir;
            t = o.t;
        }
        public object Copy() => new FireManRun(this);
    }

    public sealed partial class FireManAim : Vec3, IVec3OrXZ, ISimEventAtOrVec3OrXZ, IStagePieceOff, INoiseAt, IShape17
    {
        public FireManAim() { }
        public FireManAim(FireManAim o)
        {
            if (o == null) return;
            fire = o.fire;
            until = o.until;
            x = o.x;
            y = o.y;
            z = o.z;
        }
        public override object Copy() => new FireManAim(this);
        public FireManAim Assign(Vec3 o)
        {
            if (o == null) return this;
            x = o.x;
            y = o.y;
            z = o.z;
            return this;
        }
        double IVec3OrXZ.x { get => x; set => x = value; }
        double IVec3OrXZ.z { get => z; set => z = value; }
        double ISimEventAtOrVec3OrXZ.x { get => x; set => x = value; }
        double ISimEventAtOrVec3OrXZ.z { get => z; set => z = value; }
        double? IStagePieceOff.x { get => x; set => x = value.Value; }
        double? IStagePieceOff.y { get => y; set => y = value.Value; }
        double? IStagePieceOff.z { get => z; set => z = value.Value; }
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => y; set => y = value.Value; }
        double INoiseAt.z { get => z; set => z = value; }
        double? IShape17.x { get => x; set => x = value.Value; }
        double? IShape17.z { get => z; set => z = value.Value; }
    }

    public sealed partial class FireManSpin : ICopy
    {
        public FireManSpin() { }
        public FireManSpin(FireManSpin o)
        {
            if (o == null) return;
            from = o.from;
            yaw = o.yaw;
            dir = o.dir;
        }
        public object Copy() => new FireManSpin(this);
    }

    public sealed partial class FireCrew : ICopy
    {
        public FireCrew() { }
        public FireCrew(FireCrew o)
        {
            if (o == null) return;
            phase = o.phase;
            since = o.since;
            dueAt = o.dueAt;
            fire = o.fire;
            at = o.at;
            lane = o.lane;
            laneKnown = o.laneKnown;
            @base = o.@base;
            men = o.men;
            jets = o.jets;
            nextYell = o.nextYell;
            said = o.said;
            wet = o.wet;
            loose = o.loose;
            doused = o.doused;
            oops = o.oops;
            swapAt = o.swapAt;
            swapDir = o.swapDir;
            swapped = o.swapped;
            fellAt = o.fellAt;
            beaten = o.beaten;
            doomed = o.doomed;
            lost = o.lost;
            runAt = o.runAt;
            run = o.run;
            savedAt = o.savedAt;
            alight = o.alight;
            fight = o.fight;
            gun = o.gun;
        }
        public object Copy() => new FireCrew(this);
    }

    public sealed partial class FireCrewRulesShape : ICopy
    {
        public FireCrewRulesShape() { }
        public FireCrewRulesShape(FireCrewRulesShape o)
        {
            if (o == null) return;
            t = o.t;
            type = o.type;
            at = o.at;
            dir = o.dir;
        }
        public object Copy() => new FireCrewRulesShape(this);
    }

    public sealed partial class Front : ICopy, IFireManOrFront
    {
        public Front() { }
        public Front(Front o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            gone = o.gone;
            act = o.act;
            path = o.path;
        }
        public object Copy() => new Front(this);
        Vec3 IFireManOrFront.pos { get => pos; set => pos = value; }
        double IFireManOrFront.yaw { get => yaw; set => yaw = value; }
        string IFireManOrFront.act { get => act; set => act = value; }
        List<object> IFireManOrFront.path { get => path; set => path = value; }
        bool IFireManOrFront.gone { get => gone; set => gone = value; }
    }

    public sealed partial class UntilWallResult : ICopy
    {
        public UntilWallResult() { }
        public UntilWallResult(UntilWallResult o)
        {
            if (o == null) return;
            end = o.end;
            hit = o.hit;
        }
        public object Copy() => new UntilWallResult(this);
    }

    public sealed partial class Lines : ICopy
    {
        public Lines() { }
        public Lines(Lines o)
        {
            if (o == null) return;
            n = o.n;
            man = o.man;
            when = o.when;
            text = o.text;
        }
        public Lines(Yell o)
        {
            if (o == null) return;
            man = o.man;
            when = o.when;
            text = o.text;
        }
        public object Copy() => new Lines(this);
    }

    public sealed partial class Fit : ICopy
    {
        public Fit() { }
        public Fit(Fit o)
        {
            if (o == null) return;
            m = o.m;
            i = o.i;
        }
        public object Copy() => new Fit(this);
    }
}
