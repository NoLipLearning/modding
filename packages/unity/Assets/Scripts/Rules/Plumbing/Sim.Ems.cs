// From packages/sim/src/ems.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class EmsCall : ICopy
    {
        public EmsCall() { }
        public EmsCall(EmsCall o)
        {
            if (o == null) return;
            calledAt = o.calledAt;
            dueAt = o.dueAt;
            phase = o.phase;
            since = o.since;
            lane = o.lane;
            laneKnown = o.laneKnown;
            medics = o.medics;
            gurney = o.gurney;
            grip = o.grip;
            patient = o.patient;
            outcome = o.outcome;
            held = o.held;
            lifted = o.lifted;
            seen = o.seen;
            taken = o.taken;
            covered = o.covered;
            done = o.done;
            kit = o.kit;
            on = o.on;
            @base = o.@base;
            staged = o.staged;
            squeezed = o.squeezed;
            plannedAt = o.plannedAt;
            replanned = o.replanned;
            plan = o.plan;
            part = o.part;
            partAt = o.partAt;
            lift = o.lift;
            @out = o.@out;
            clear = o.clear;
            knocked = o.knocked;
            barred = o.barred;
            again = o.again;
            strayAt = o.strayAt;
            onFoot = o.onFoot;
            exit = o.exit;
            blown = o.blown;
        }
        public object Copy() => new EmsCall(this);
    }

    public sealed partial class EmsCallGurney : ICopy, IInGurneyG
    {
        public EmsCallGurney() { }
        public EmsCallGurney(EmsCallGurney o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            visible = o.visible;
            up = o.up;
            deck = o.deck;
            tilt = o.tilt;
            stay = o.stay;
            said = o.said;
        }
        public object Copy() => new EmsCallGurney(this);
        Vec3 IInGurneyG.pos { get => pos; set => pos = value; }
        double IInGurneyG.yaw { get => yaw; set => yaw = value; }
        double? IInGurneyG.tilt { get => tilt; set => tilt = value; }
    }

    public sealed partial class EmsCallLift : ICopy
    {
        public EmsCallLift() { }
        public EmsCallLift(EmsCallLift o)
        {
            if (o == null) return;
            from = o.from;
            a = o.a;
            b = o.b;
            was = o.was;
        }
        public object Copy() => new EmsCallLift(this);
    }

    public sealed partial class EmsCallLiftWas : ICopy, IEmsCallLiftWas
    {
        public EmsCallLiftWas() { }
        public EmsCallLiftWas(EmsCallLiftWas o)
        {
            if (o == null) return;
            yaw = o.yaw;
            pose = o.pose;
        }
        public EmsCallLiftWas(IEmsCallLiftWas o)
        {
            if (o == null) return;
            yaw = o.yaw;
            pose = o.pose;
        }
        public object Copy() => new EmsCallLiftWas(this);
        double IEmsCallLiftWas.yaw { get => yaw; set => yaw = value; }
        List<double> IEmsCallLiftWas.pose { get => pose; set => pose = value; }
    }
    [OneOf(typeof(EmsCallLiftWas))]
    public interface IEmsCallLiftWas : ICopy
    {
        double yaw { get; set; }
        List<double> pose { get; set; }
    }

    public sealed partial class EmsCallBlown : ICopy
    {
        public EmsCallBlown() { }
        public EmsCallBlown(EmsCallBlown o)
        {
            if (o == null) return;
            at = o.at;
            say = o.say;
            said = o.said;
        }
        public object Copy() => new EmsCallBlown(this);
    }
}
