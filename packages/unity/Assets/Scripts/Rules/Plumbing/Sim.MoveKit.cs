// From packages/sim/src/moveKit.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class MoveDef : ICopy
    {
        public MoveDef() { }
        public MoveDef(MoveDef o)
        {
            if (o == null) return;
            keys = o.keys;
            live = o.live;
            turn = o.turn;
            eyes = o.eyes;
            rate = o.rate;
        }
        public object Copy() => new MoveDef(this);
    }
}
