// From packages/sim/src/rooms.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class RoomState : ICopy
    {
        public RoomState() { }
        public RoomState(RoomState o)
        {
            if (o == null) return;
            id = o.id;
            seen = o.seen;
            cleared = o.cleared;
        }
        public object Copy() => new RoomState(this);
    }

    public sealed partial class RoomSamples : ICopy
    {
        public RoomSamples() { }
        public RoomSamples(RoomSamples o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            points = o.points;
        }
        public object Copy() => new RoomSamples(this);
    }
}
