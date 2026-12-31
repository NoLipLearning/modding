// From packages/sim/src/roadwork.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class WorksBit : ICopy, IShape17
    {
        public WorksBit() { }
        public WorksBit(WorksBit o)
        {
            if (o == null) return;
            kind = o.kind;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            tip = o.tip;
            vx = o.vx;
            vz = o.vz;
            spin = o.spin;
            down = o.down;
        }
        public object Copy() => new WorksBit(this);
        public WorksBit Assign(XZ o)
        {
            if (o == null) return this;
            x = o.x;
            z = o.z;
            return this;
        }
        public WorksBit Assign(IShape17 o)
        {
            if (o == null) return this;
            if (o.x != null) x = o.x.Value;
            if (o.z != null) z = o.z.Value;
            return this;
        }
        double? IShape17.x { get => x; set => x = value.Value; }
        double? IShape17.z { get => z; set => z = value.Value; }
    }

    public sealed partial class Roadwork : ICopy, IRoadworkRulesPlace
    {
        public Roadwork() { }
        public Roadwork(Roadwork o)
        {
            if (o == null) return;
            id = o.id;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            half = o.half;
            bits = o.bits;
            seen = o.seen;
            told = o.told;
            noise = o.noise;
        }
        public object Copy() => new Roadwork(this);
        double IRoadworkRulesPlace.x { get => x; set => x = value; }
        double IRoadworkRulesPlace.z { get => z; set => z = value; }
        double IRoadworkRulesPlace.half { get => half; set => half = value; }
        double IRoadworkRulesPlace.yaw { get => yaw; set => yaw = value; }
    }

    public sealed partial class Hole : ICopy
    {
        public Hole() { }
        public Hole(Hole o)
        {
            if (o == null) return;
            r = o.r;
            edge = o.edge;
        }
        public object Copy() => new Hole(this);
    }

    public sealed partial class Stretches : ICopy, IRoadworkRulesPlace
    {
        public Stretches() { }
        public Stretches(Stretches o)
        {
            if (o == null) return;
            id = o.id;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            half = o.half;
        }
        public object Copy() => new Stretches(this);
        double IRoadworkRulesPlace.x { get => x; set => x = value; }
        double IRoadworkRulesPlace.z { get => z; set => z = value; }
        double IRoadworkRulesPlace.half { get => half; set => half = value; }
        double IRoadworkRulesPlace.yaw { get => yaw; set => yaw = value; }
    }

    public sealed partial class RoadworkRulesPlace : ICopy, IRoadworkRulesPlace
    {
        public RoadworkRulesPlace() { }
        public RoadworkRulesPlace(RoadworkRulesPlace o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            half = o.half;
            yaw = o.yaw;
        }
        public RoadworkRulesPlace(IRoadworkRulesPlace o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            half = o.half;
            yaw = o.yaw;
        }
        public object Copy() => new RoadworkRulesPlace(this);
        double IRoadworkRulesPlace.x { get => x; set => x = value; }
        double IRoadworkRulesPlace.z { get => z; set => z = value; }
        double IRoadworkRulesPlace.half { get => half; set => half = value; }
        double IRoadworkRulesPlace.yaw { get => yaw; set => yaw = value; }
    }
    [OneOf(typeof(RoadworkRulesPlace))]
    public interface IRoadworkRulesPlace : ICopy
    {
        double x { get; set; }
        double z { get; set; }
        double half { get; set; }
        double yaw { get; set; }
    }

    public sealed partial class LocalResult : ICopy
    {
        public LocalResult() { }
        public LocalResult(LocalResult o)
        {
            if (o == null) return;
            across = o.across;
            along = o.along;
        }
        public object Copy() => new LocalResult(this);
    }

    public sealed partial class Workers : ICopy
    {
        public Workers() { }
        public Workers(Workers o)
        {
            if (o == null) return;
            voice = o.voice;
            across = o.across;
            along = o.along;
            pose = o.pose;
        }
        public object Copy() => new Workers(this);
    }

    public sealed partial class Out2 : ICopy
    {
        public Out2() { }
        public Out2(Out2 o)
        {
            if (o == null) return;
            v = o.v;
            s = o.s;
        }
        public object Copy() => new Out2(this);
    }

    public sealed partial class FrameRoadwork : ICopy
    {
        public FrameRoadwork() { }
        public FrameRoadwork(FrameRoadwork o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            half = o.half;
            bits = o.bits;
        }
        public object Copy() => new FrameRoadwork(this);
    }
}
