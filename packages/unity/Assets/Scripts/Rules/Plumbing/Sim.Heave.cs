// From packages/sim/src/heave.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Heave : ICopy
    {
        public Heave() { }
        public Heave(Heave o)
        {
            if (o == null) return;
            wait = o.wait;
            reach = o.reach;
            edge = o.edge;
            slack = o.slack;
            rest = o.rest;
        }
        public object Copy() => new Heave(this);
    }

    public sealed partial class HeaveRulesHeave : ICopy
    {
        public HeaveRulesHeave() { }
        public HeaveRulesHeave(HeaveRulesHeave o)
        {
            if (o == null) return;
            next = o.next;
            on = o.on;
            since = o.since;
            owed = o.owed;
        }
        public object Copy() => new HeaveRulesHeave(this);
    }

    public sealed partial class HeaveRulesSpot : Vec3, IVec3OrXZ, ISimEventAtOrVec3OrXZ, IStagePieceOff, INoiseAt, IShape19
    {
        public HeaveRulesSpot() { }
        public HeaveRulesSpot(HeaveRulesSpot o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            r = o.r;
        }
        public HeaveRulesSpot(Vec3 o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
        }
        public override object Copy() => new HeaveRulesSpot(this);
        public HeaveRulesSpot Assign(WideResult o)
        {
            if (o == null) return this;
            if (o.r != null) r = o.r;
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
        double? IShape19.x { get => x; set => x = value.Value; }
        double? IShape19.z { get => z; set => z = value.Value; }
    }

    public sealed partial class WideResult : ICopy
    {
        public WideResult() { }
        public WideResult(WideResult o)
        {
            if (o == null) return;
            r = o.r;
        }
        public object Copy() => new WideResult(this);
    }
}
