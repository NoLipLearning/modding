// From packages/director/src/adaptive.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class KeepPursuitsEvents : ICopy, IKeepPursuitsEvents
    {
        public KeepPursuitsEvents() { }
        public KeepPursuitsEvents(KeepPursuitsEvents o)
        {
            if (o == null) return;
            type = o.type;
            t = o.t;
        }
        public KeepPursuitsEvents(IKeepPursuitsEvents o)
        {
            if (o == null) return;
            type = o.type;
            t = o.t;
        }
        public object Copy() => new KeepPursuitsEvents(this);
        string IKeepPursuitsEvents.type { get => type; set => type = value; }
        double IKeepPursuitsEvents.t { get => t; set => t = value; }
    }
    [OneOf(typeof(KeepPursuitsEvents))]
    public interface IKeepPursuitsEvents : ICopy
    {
        string type { get; set; }
        double t { get; set; }
    }
}
