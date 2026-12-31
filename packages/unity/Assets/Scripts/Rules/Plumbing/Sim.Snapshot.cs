// From packages/sim/src/snapshot.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Snapshot : ICopy
    {
        public Snapshot() { }
        public Snapshot(Snapshot o)
        {
            if (o == null) return;
            version = o.version;
            levelId = o.levelId;
            incidentId = o.incidentId;
            siteId = o.siteId;
            rng = o.rng;
            rngFx = o.rngFx;
            state = o.state;
        }
        public object Copy() => new Snapshot(this);
    }

    public sealed partial class SnapshotOpts : ICopy
    {
        public SnapshotOpts() { }
        public SnapshotOpts(SnapshotOpts o)
        {
            if (o == null) return;
            frames = o.frames;
        }
        public object Copy() => new SnapshotOpts(this);
    }
}
