// From packages/sim/src/trip.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class TripState : ICopy
    {
        public TripState() { }
        public TripState(TripState o)
        {
            if (o == null) return;
            near = o.near;
            windAt = o.windAt;
            oi = o.oi;
            threwAt = o.threwAt;
            hitAt = o.hitAt;
            said = o.said;
        }
        public object Copy() => new TripState(this);
    }
}
