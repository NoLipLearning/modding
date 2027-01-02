// From packages/sim/src/emsCrew.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Medic : ICopy, IPlaced, IWho, IFireManOrK9UnitHandlerOrMedic, IAny3, IBodiesPerson, IStepRisingFindResultWho
    {
        public Medic() { }
        public Medic(Medic o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            pose = o.pose;
            blend = o.blend;
            path = o.path;
            goal = o.goal;
            face = o.face;
            act = o.act;
            since = o.since;
            todo = o.todo;
            busy = o.busy;
            runPhase = o.runPhase;
            bag = o.bag;
            up = o.up;
            climbFrom = o.climbFrom;
            seat = o.seat;
            @out = o.@out;
            hop = o.hop;
            door = o.door;
            cot = o.cot;
            jam = o.jam;
            slow = o.slow;
            over = o.over;
            before = o.before;
            beforeAt = o.beforeAt;
            going = o.going;
            beside = o.beside;
            besideAt = o.besideAt;
            gone = o.gone;
            down = o.down;
        }
        public object Copy() => new Medic(this);
        public Medic Assign(IStandUpWas o)
        {
            if (o == null) return this;
            pos = o.pos;
            yaw = o.yaw;
            return this;
        }
        Vec3 IPlaced.pos { get => pos; set => pos = value; }
        double IPlaced.yaw { get => yaw; set => yaw = value; }
        List<Vec3> IPlaced.path { get => path; set => path = value; }
        IPlacedStage IPlaced.stage { get => default; set => Js.NoField("Medic", "stage"); }
        Vec3 IWho.pos { get => pos; set => pos = value; }
        double IWho.yaw { get => yaw; set => yaw = value; }
        Vec3 IFireManOrK9UnitHandlerOrMedic.pos { get => pos; set => pos = value; }
        double IFireManOrK9UnitHandlerOrMedic.yaw { get => yaw; set => yaw = value; }
        Vec3 IAny3.pos { get => pos; set => pos = value; }
        double IAny3.yaw { get => yaw; set => yaw = value; }
        Vec3 IBodiesPerson.pos { get => pos; set => pos = value; }
        double IBodiesPerson.yaw { get => yaw; set => yaw = value; }
        double? IBodiesPerson.up { get => up; set => up = value; }
        object IBodiesPerson.pose { get => pose; set => pose = Js.ListOf<double>(value); }
        XZ IStepRisingFindResultWho.pos { get => pos; set => pos = (Vec3)value; }
        double IStepRisingFindResultWho.yaw { get => yaw; set => yaw = value; }
        object IStepRisingFindResultWho.pose { get => pose; set => pose = Js.ListOf<double>(value); }
    }

    [OneOf(typeof(Medic), typeof(Civilian), typeof(K9UnitHandler), typeof(FireMan), typeof(Walker))]
    public interface IWho : ICopy, IBodiesPerson, IStepRisingFindResultWho
    {
        new Vec3 pos { get; set; }
        new double yaw { get; set; }
    }

    [OneOf(typeof(Medic), typeof(K9UnitHandler), typeof(FireMan))]
    public interface IFireManOrK9UnitHandlerOrMedic : ICopy, IWho, IAny3, IBodiesPerson, IStepRisingFindResultWho
    {
        new Vec3 pos { get; set; }
        new double yaw { get; set; }
    }

    [OneOf(typeof(Medic), typeof(K9UnitHandler), typeof(FireMan), typeof(Walker))]
    public interface IAny3 : ICopy, IWho, IBodiesPerson, IStepRisingFindResultWho
    {
        new Vec3 pos { get; set; }
        new double yaw { get; set; }
    }

    public sealed partial class MedicGoal : ICopy
    {
        public MedicGoal() { }
        public MedicGoal(MedicGoal o)
        {
            if (o == null) return;
            to = o.to;
            at = o.at;
            moved = o.moved;
        }
        public object Copy() => new MedicGoal(this);
    }

    public sealed partial class MedicGoalMoved : ICopy
    {
        public MedicGoalMoved() { }
        public MedicGoalMoved(MedicGoalMoved o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            t = o.t;
            stuck = o.stuck;
        }
        public object Copy() => new MedicGoalMoved(this);
    }

    public sealed partial class MedicSeat : XZ, IVec3OrXZ, ISimEventAtOrVec3OrXZ, INoiseAt, IStandSpot
    {
        public MedicSeat() { }
        public MedicSeat(MedicSeat o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            turn = o.turn;
        }
        public MedicSeat(XZ o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
        }
        public override object Copy() => new MedicSeat(this);
        double IVec3OrXZ.x { get => x; set => x = value; }
        double IVec3OrXZ.z { get => z; set => z = value; }
        double ISimEventAtOrVec3OrXZ.x { get => x; set => x = value; }
        double ISimEventAtOrVec3OrXZ.z { get => z; set => z = value; }
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => default; set => Js.NoField("MedicSeat", "y"); }
        double INoiseAt.z { get => z; set => z = value; }
        double IStandSpot.x { get => x; set => x = value; }
        double IStandSpot.z { get => z; set => z = value; }
        double? IStandSpot.turn { get => turn; set => turn = value.Value; }
    }

    public sealed partial class MedicOut : ICopy
    {
        public MedicOut() { }
        public MedicOut(MedicOut o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            land = o.land;
        }
        public object Copy() => new MedicOut(this);
    }

    public sealed partial class MedicHop : ICopy
    {
        public MedicHop() { }
        public MedicHop(MedicHop o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            up = o.up;
            at = o.at;
        }
        public object Copy() => new MedicHop(this);
    }

    public sealed partial class MedicDoor : ICopy
    {
        public MedicDoor() { }
        public MedicDoor(MedicDoor o)
        {
            if (o == null) return;
            side = o.side;
            way = o.way;
            at = o.at;
            sat = o.sat;
        }
        public object Copy() => new MedicDoor(this);
    }

    public sealed partial class MedicCot : ICopy
    {
        public MedicCot() { }
        public MedicCot(MedicCot o)
        {
            if (o == null) return;
            goal = o.goal;
            look = o.look;
            until = o.until;
            way = o.way;
            part = o.part;
        }
        public object Copy() => new MedicCot(this);
    }

    public sealed partial class MedicJam : ICopy
    {
        public MedicJam() { }
        public MedicJam(MedicJam o)
        {
            if (o == null) return;
            s = o.s;
            free = o.free;
            n = o.n;
        }
        public object Copy() => new MedicJam(this);
    }

    public sealed partial class MedicSlow : ICopy
    {
        public MedicSlow() { }
        public MedicSlow(MedicSlow o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            t = o.t;
            go = o.go;
        }
        public object Copy() => new MedicSlow(this);
    }

    public sealed partial class InGurneyG : ICopy, IInGurneyG
    {
        public InGurneyG() { }
        public InGurneyG(InGurneyG o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            tilt = o.tilt;
        }
        public InGurneyG(IInGurneyG o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            tilt = o.tilt;
        }
        public object Copy() => new InGurneyG(this);
        Vec3 IInGurneyG.pos { get => pos; set => pos = value; }
        double IInGurneyG.yaw { get => yaw; set => yaw = value; }
        double? IInGurneyG.tilt { get => tilt; set => tilt = value; }
    }
    [OneOf(typeof(InGurneyG))]
    public interface IInGurneyG : ICopy
    {
        Vec3 pos { get; set; }
        double yaw { get; set; }
        double? tilt { get; set; }
    }
}
