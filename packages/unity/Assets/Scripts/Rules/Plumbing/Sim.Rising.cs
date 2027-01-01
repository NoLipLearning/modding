// From packages/sim/src/rising.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Rising : ICopy
    {
        public Rising() { }
        public Rising(Rising o)
        {
            if (o == null) return;
            secs = o.secs;
            crawl = o.crawl;
            knee = o.knee;
        }
        public object Copy() => new Rising(this);
    }

    public sealed partial class RisingRulesRising : ICopy
    {
        public RisingRulesRising() { }
        public RisingRulesRising(RisingRulesRising o)
        {
            if (o == null) return;
            at = o.at;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
        }
        public object Copy() => new RisingRulesRising(this);
    }

    public sealed partial class Somebody : ICopy, ISomebody
    {
        public Somebody() { }
        public Somebody(Somebody o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
        }
        public Somebody(ISomebody o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
        }
        public object Copy() => new Somebody(this);
        XZ ISomebody.pos { get => pos; set => pos = value; }
        double ISomebody.yaw { get => yaw; set => yaw = value; }
    }
    [OneOf(typeof(Somebody))]
    public interface ISomebody : ICopy
    {
        XZ pos { get; set; }
        double yaw { get; set; }
    }

    public sealed partial class StepRisingFindResult : ICopy, IStepRisingFindResult
    {
        public StepRisingFindResult() { }
        public StepRisingFindResult(StepRisingFindResult o)
        {
            if (o == null) return;
            who = o.who;
            down = o.down;
        }
        public StepRisingFindResult(IStepRisingFindResult o)
        {
            if (o == null) return;
            who = o.who;
            down = o.down;
        }
        public object Copy() => new StepRisingFindResult(this);
        IStepRisingFindResultWho IStepRisingFindResult.who { get => who; set => who = value; }
        bool IStepRisingFindResult.down { get => down; set => down = value; }
    }
    [OneOf(typeof(StepRisingFindResult))]
    public interface IStepRisingFindResult : ICopy
    {
        IStepRisingFindResultWho who { get; set; }
        bool down { get; set; }
    }
}
