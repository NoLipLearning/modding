// From packages/sim/src/tased.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Tased2 : ICopy
    {
        public Tased2() { }
        public Tased2(Tased2 o)
        {
            if (o == null) return;
            cycle = o.cycle;
        }
        public object Copy() => new Tased2(this);
    }

    public sealed partial class Tased : ICopy
    {
        public Tased() { }
        public Tased(Tased o)
        {
            if (o == null) return;
            at = o.at;
        }
        public object Copy() => new Tased(this);
    }

    public sealed partial class TasedFrame : ICopy
    {
        public TasedFrame() { }
        public TasedFrame(TasedFrame o)
        {
            if (o == null) return;
            @for = o.@for;
        }
        public object Copy() => new TasedFrame(this);
    }

    public sealed partial class ZappedD : ICopy, IZappedD
    {
        public ZappedD() { }
        public ZappedD(ZappedD o)
        {
            if (o == null) return;
            zapped = o.zapped;
        }
        public ZappedD(IZappedD o)
        {
            if (o == null) return;
            zapped = o.zapped;
        }
        public object Copy() => new ZappedD(this);
        Tased IZappedD.zapped { get => zapped; set => zapped = value; }
    }
    [OneOf(typeof(ZappedD))]
    public interface IZappedD : ICopy
    {
        Tased zapped { get; set; }
    }

    public sealed partial class TasedFrameResult : ICopy, ITasedFrameResult
    {
        public TasedFrameResult() { }
        public TasedFrameResult(TasedFrameResult o)
        {
            if (o == null) return;
            tased = o.tased;
        }
        public TasedFrameResult(ITasedFrameResult o)
        {
            if (o == null) return;
            tased = o.tased;
        }
        public object Copy() => new TasedFrameResult(this);
        TasedFrame ITasedFrameResult.tased { get => tased; set => tased = value; }
    }
    [OneOf(typeof(TasedFrameResult))]
    public interface ITasedFrameResult : ICopy
    {
        TasedFrame tased { get; set; }
    }
}
