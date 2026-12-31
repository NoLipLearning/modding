// From packages/sim/src/nav.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class NavGrid : ICopy
    {
        public NavGrid() { }
        public NavGrid(NavGrid o)
        {
            if (o == null) return;
            minX = o.minX;
            minZ = o.minZ;
            w = o.w;
            h = o.h;
            free = o.free;
            area = o.area;
            g = o.g;
            came = o.came;
            seen = o.seen;
            closed = o.closed;
            stamp = o.stamp;
            heap = o.heap;
        }
        public object Copy() => new NavGrid(this);
    }

    public sealed partial class CellOfResult : ICopy
    {
        public CellOfResult() { }
        public CellOfResult(CellOfResult o)
        {
            if (o == null) return;
            i = o.i;
            j = o.j;
        }
        public object Copy() => new CellOfResult(this);
    }
}
