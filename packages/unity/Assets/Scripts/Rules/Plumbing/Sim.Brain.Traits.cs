// From packages/sim/src/brain/traits.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class BrainEvent : ICopy
    {
        public BrainEvent() { }
        public BrainEvent(BrainEvent o)
        {
            if (o == null) return;
            kind = o.kind;
            t = o.t;
            who = o.who;
        }
        public object Copy() => new BrainEvent(this);
    }

    public sealed partial class Brain : ICopy
    {
        public Brain() { }
        public Brain(Brain o)
        {
            if (o == null) return;
            traits = o.traits;
            rng = o.rng;
            memory = o.memory;
        }
        public object Copy() => new Brain(this);
    }

    public sealed partial class BrainMemory2 : ICopy
    {
        public BrainMemory2() { }
        public BrainMemory2(BrainMemory2 o)
        {
            if (o == null) return;
            events = o.events;
        }
        public object Copy() => new BrainMemory2(this);
    }
}
