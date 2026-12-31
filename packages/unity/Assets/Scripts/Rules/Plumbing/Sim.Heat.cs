// From packages/sim/src/heat.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Heat2 : ICopy
    {
        public Heat2() { }
        public Heat2(Heat2 o)
        {
            if (o == null) return;
            round = o.round;
            kill = o.kill;
            earshot = o.earshot;
            perHeat = o.perHeat;
            maxChance = o.maxChance;
            maxInterveners = o.maxInterveners;
            fetch = o.fetch;
            fetchChance = o.fetchChance;
        }
        public object Copy() => new Heat2(this);
    }

    public sealed partial class HeatState : ICopy, IHeatStateOrHordeState
    {
        public HeatState() { }
        public HeatState(HeatState o)
        {
            if (o == null) return;
            n = o.n;
            interveners = o.interveners;
            landed = o.landed;
            rolled = o.rolled;
            fetching = o.fetching;
        }
        public object Copy() => new HeatState(this);
        double IHeatStateOrHordeState.landed { get => landed; set => landed = value; }
    }

    public sealed partial class HeatStateFetching : ICopy
    {
        public HeatStateFetching() { }
        public HeatStateFetching(HeatStateFetching o)
        {
            if (o == null) return;
            id = o.id;
            at = o.at;
            weapon = o.weapon;
        }
        public object Copy() => new HeatStateFetching(this);
    }
}
