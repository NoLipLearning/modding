// From packages/sim/src/acting.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class MoveInfoResult : ICopy
    {
        public MoveInfoResult() { }
        public MoveInfoResult(MoveInfoResult o)
        {
            if (o == null) return;
            turn = o.turn;
            eyes = o.eyes;
            rate = o.rate;
            lasts = o.lasts;
        }
        public object Copy() => new MoveInfoResult(this);
    }
}
