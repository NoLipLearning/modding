// From packages/sim/src/chaos.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ChaosProblem : ICopy
    {
        public ChaosProblem() { }
        public ChaosProblem(ChaosProblem o)
        {
            if (o == null) return;
            kind = o.kind;
            call = o.call;
            seed = o.seed;
            at = o.at;
            detail = o.detail;
        }
        public object Copy() => new ChaosProblem(this);
    }

    public sealed partial class ChaosResult : ICopy
    {
        public ChaosResult() { }
        public ChaosResult(ChaosResult o)
        {
            if (o == null) return;
            call = o.call;
            seed = o.seed;
            ended = o.ended;
            endReason = o.endReason;
            seconds = o.seconds;
            grade = o.grade;
            outcome = o.outcome;
            firstTalk = o.firstTalk;
            quietest = o.quietest;
            problems = o.problems;
        }
        public object Copy() => new ChaosResult(this);
    }

    public sealed partial class ChaosOpts : ICopy
    {
        public ChaosOpts() { }
        public ChaosOpts(ChaosOpts o)
        {
            if (o == null) return;
            seed = o.seed;
            maxSeconds = o.maxSeconds;
            checkDeterminism = o.checkDeterminism;
            driverMode = o.driverMode;
            time = o.time;
        }
        public object Copy() => new ChaosOpts(this);
        public ChaosOpts Assign(ChaosOpts o)
        {
            if (o == null) return this;
            seed = o.seed;
            if (o.maxSeconds != null) maxSeconds = o.maxSeconds;
            if (o.checkDeterminism != null) checkDeterminism = o.checkDeterminism;
            if (o.driverMode != null) driverMode = o.driverMode;
            if (o.time != null) time = o.time;
            return this;
        }
    }

    public sealed partial class PlayResult : ICopy
    {
        public PlayResult() { }
        public PlayResult(PlayResult o)
        {
            if (o == null) return;
            x = o.x;
            ticks = o.ticks;
            hashes = o.hashes;
        }
        public object Copy() => new PlayResult(this);
    }

    public sealed partial class Shape10 : ICopy, IShape10OrSimEvent
    {
        public Shape10() { }
        public Shape10(Shape10 o)
        {
            if (o == null) return;
            t = o.t;
        }
        public object Copy() => new Shape10(this);
        double IShape10OrSimEvent.t { get => t; set => t = value; }
    }

    public sealed partial class People : ICopy
    {
        public People() { }
        public People(People o)
        {
            if (o == null) return;
            what = o.what;
            pos = o.pos;
            up = o.up;
        }
        public object Copy() => new People(this);
    }
}
