// From packages/director/src/timeline.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Marker : ICopy
    {
        public Marker() { }
        public Marker(Marker o)
        {
            if (o == null) return;
            t = o.t;
            kind = o.kind;
            label = o.label;
        }
        public object Copy() => new Marker(this);
    }

    public sealed partial class Chapter : ICopy
    {
        public Chapter() { }
        public Chapter(Chapter o)
        {
            if (o == null) return;
            name = o.name;
            t = o.t;
        }
        public object Copy() => new Chapter(this);
    }

    public sealed partial class BuildTimelineResult : ICopy
    {
        public BuildTimelineResult() { }
        public BuildTimelineResult(BuildTimelineResult o)
        {
            if (o == null) return;
            markers = o.markers;
            chapters = o.chapters;
        }
        public object Copy() => new BuildTimelineResult(this);
    }
}
