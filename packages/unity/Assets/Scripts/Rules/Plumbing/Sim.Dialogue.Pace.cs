// From packages/sim/src/dialogue/pace.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class PaceLine : ICopy
    {
        public PaceLine() { }
        public PaceLine(PaceLine o)
        {
            if (o == null) return;
            who = o.who;
            text = o.text;
            acting = o.acting;
        }
        public object Copy() => new PaceLine(this);
    }

    public sealed partial class IsPacedCall : ICopy, IIsPacedCall
    {
        public IsPacedCall() { }
        public IsPacedCall(IsPacedCall o)
        {
            if (o == null) return;
            real = o.real;
        }
        public IsPacedCall(IIsPacedCall o)
        {
            if (o == null) return;
            real = o.real;
        }
        public object Copy() => new IsPacedCall(this);
        object IIsPacedCall.real { get => real; set => real = value; }
    }
    [OneOf(typeof(IsPacedCall))]
    public interface IIsPacedCall : ICopy
    {
        object real { get; set; }
    }
}
