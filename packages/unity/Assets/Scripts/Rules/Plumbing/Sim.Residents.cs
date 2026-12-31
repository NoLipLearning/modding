// From packages/sim/src/residents.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Resident : ICopy
    {
        public Resident() { }
        public Resident(Resident o)
        {
            if (o == null) return;
            look = o.look;
            voice = o.voice;
            hear = o.hear;
            lines = o.lines;
        }
        public object Copy() => new Resident(this);
    }

    public sealed partial class Jumpsuit : ICopy
    {
        public Jumpsuit() { }
        public Jumpsuit(Jumpsuit o)
        {
            if (o == null) return;
            outfit = o.outfit;
            top = o.top;
            bottom = o.bottom;
        }
        public object Copy() => new Jumpsuit(this);
    }

    public sealed partial class Post : ICopy
    {
        public Post() { }
        public Post(Post o)
        {
            if (o == null) return;
            id = o.id;
            off = o.off;
        }
        public object Copy() => new Post(this);
    }
}
