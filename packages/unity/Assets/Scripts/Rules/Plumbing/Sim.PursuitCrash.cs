// From packages/sim/src/pursuitCrash.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CrashTarget : ICopy
    {
        public CrashTarget() { }
        public CrashTarget(CrashTarget o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            at = o.at;
            into = o.into;
            depth = o.depth;
            line = o.line;
        }
        public object Copy() => new CrashTarget(this);
    }

    public sealed partial class CrashPlan : ICopy
    {
        public CrashPlan() { }
        public CrashPlan(CrashPlan o)
        {
            if (o == null) return;
            target = o.target;
            t0 = o.t0;
            dur = o.dur;
            x0 = o.x0;
            z0 = o.z0;
            yaw0 = o.yaw0;
            x3 = o.x3;
            z3 = o.z3;
            yaw3 = o.yaw3;
            v0 = o.v0;
            wob = o.wob;
        }
        public object Copy() => new CrashPlan(this);
    }

    public sealed partial class CurveResult : ICopy
    {
        public CurveResult() { }
        public CurveResult(CurveResult o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            tx = o.tx;
            tz = o.tz;
        }
        public object Copy() => new CurveResult(this);
    }

    public sealed partial class Found2 : ICopy
    {
        public Found2() { }
        public Found2(Found2 o)
        {
            if (o == null) return;
            plan = o.plan;
            ahead = o.ahead;
        }
        public object Copy() => new Found2(this);
    }

    public sealed partial class Pose : ICopy
    {
        public Pose() { }
        public Pose(Pose o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            speed = o.speed;
            done = o.done;
        }
        public object Copy() => new Pose(this);
    }
}
