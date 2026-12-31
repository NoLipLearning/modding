// From packages/sim/src/fleet.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FleetJob : ICopy
    {
        public FleetJob() { }
        public FleetJob(FleetJob o)
        {
            if (o == null) return;
            kind = o.kind;
            by = o.by;
            phase = o.phase;
            since = o.since;
            pos = o.pos;
            yaw = o.yaw;
            spot = o.spot;
        }
        public object Copy() => new FleetJob(this);
    }

    public sealed partial class AmmoCrate : ICopy
    {
        public AmmoCrate() { }
        public AmmoCrate(AmmoCrate o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            t = o.t;
            got = o.got;
        }
        public object Copy() => new AmmoCrate(this);
    }

    public sealed partial class Fleet : ICopy
    {
        public Fleet() { }
        public Fleet(Fleet o)
        {
            if (o == null) return;
            jobs = o.jobs;
            crate = o.crate;
        }
        public object Copy() => new Fleet(this);
    }

    public sealed partial class FrameFleet : ICopy
    {
        public FrameFleet() { }
        public FrameFleet(FrameFleet o)
        {
            if (o == null) return;
            crate = o.crate;
            drones = o.drones;
        }
        public object Copy() => new FrameFleet(this);
    }

    public sealed partial class FrameFleetDrones : ICopy
    {
        public FrameFleetDrones() { }
        public FrameFleetDrones(FrameFleetDrones o)
        {
            if (o == null) return;
            fixing = o.fixing;
            crate = o.crate;
            kind = o.kind;
            pos = o.pos;
            yaw = o.yaw;
        }
        public object Copy() => new FrameFleetDrones(this);
    }

    public sealed partial class FrameFleetCrate : ICopy
    {
        public FrameFleetCrate() { }
        public FrameFleetCrate(FrameFleetCrate o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            age = o.age;
        }
        public object Copy() => new FrameFleetCrate(this);
    }
}
