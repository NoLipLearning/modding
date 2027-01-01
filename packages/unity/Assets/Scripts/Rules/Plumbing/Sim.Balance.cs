// From packages/sim/src/balance.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class BalanceResult : ICopy
    {
        public BalanceResult() { }
        public BalanceResult(BalanceResult o)
        {
            if (o == null) return;
            call = o.call;
            seed = o.seed;
            gun = o.gun;
            warranted = o.warranted;
            ended = o.ended;
            score = o.score;
            raw = o.raw;
            grade = o.grade;
            stuck = o.stuck;
            downed = o.downed;
            secs = o.secs;
            style = o.style;
        }
        public object Copy() => new BalanceResult(this);
    }

    public sealed partial class BalanceCallOpts : ICopy
    {
        public BalanceCallOpts() { }
        public BalanceCallOpts(BalanceCallOpts o)
        {
            if (o == null) return;
            seed = o.seed;
            gun = o.gun;
            style = o.style;
        }
        public object Copy() => new BalanceCallOpts(this);
    }
}
