// From packages/sim/src/colliderGrid.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Grid : ICopy
    {
        public Grid() { }
        public Grid(Grid o)
        {
            if (o == null) return;
            big = o.big;
            cells = o.cells;
            minX = o.minX;
            minZ = o.minZ;
            nx = o.nx;
            nz = o.nz;
        }
        public object Copy() => new Grid(this);
    }
}
