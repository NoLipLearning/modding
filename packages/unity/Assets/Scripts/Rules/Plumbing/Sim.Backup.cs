// From packages/sim/src/backup.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class BackupCall : ICopy
    {
        public BackupCall() { }
        public BackupCall(BackupCall o)
        {
            if (o == null) return;
            calledAt = o.calledAt;
            dueAt = o.dueAt;
            spawned = o.spawned;
            lane = o.lane;
            laneKnown = o.laneKnown;
        }
        public object Copy() => new BackupCall(this);
    }

    public sealed partial class BackupBrain : ICopy
    {
        public BackupBrain() { }
        public BackupBrain(BackupBrain o)
        {
            if (o == null) return;
            phase = o.phase;
            stop = o.stop;
            path = o.path;
            goal = o.goal;
            pathAt = o.pathAt;
            side = o.side;
            nextCmdAt = o.nextCmdAt;
            lastOrder = o.lastOrder;
            orderCount = o.orderCount;
            youOrdered = o.youOrdered;
            ownCmdAt = o.ownCmdAt;
            barks = o.barks;
            spawnedAt = o.spawnedAt;
            onSceneAt = o.onSceneAt;
            fireToggle = o.fireToggle;
            cover = o.cover;
            coverAt = o.coverAt;
        }
        public object Copy() => new BackupBrain(this);
    }

    public sealed partial class Lane : ICopy
    {
        public Lane() { }
        public Lane(Lane o)
        {
            if (o == null) return;
            start = o.start;
            stop = o.stop;
            yaw = o.yaw;
            length = o.length;
        }
        public Lane(Best o)
        {
            if (o == null) return;
            start = o.start;
            stop = o.stop;
            yaw = o.yaw;
            length = o.length;
        }
        public object Copy() => new Lane(this);
    }

    public sealed partial class Spots : ICopy
    {
        public Spots() { }
        public Spots(Spots o)
        {
            if (o == null) return;
            p = o.p;
            d = o.d;
        }
        public object Copy() => new Spots(this);
    }

    public sealed partial class Tries : ICopy
    {
        public Tries() { }
        public Tries(Tries o)
        {
            if (o == null) return;
            p = o.p;
            side = o.side;
        }
        public object Copy() => new Tries(this);
    }
}
