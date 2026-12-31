// From packages/shared/src/terrain.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Seas : ICopy
    {
        public Seas() { }
        public Seas(Seas o)
        {
            if (o == null) return;
            water = o.water;
            piers = o.piers;
        }
        public object Copy() => new Seas(this);
    }

    public sealed partial class CarOnGroundResult : ICopy
    {
        public CarOnGroundResult() { }
        public CarOnGroundResult(CarOnGroundResult o)
        {
            if (o == null) return;
            y = o.y;
            nose = o.nose;
            left = o.left;
        }
        public object Copy() => new CarOnGroundResult(this);
    }
}
