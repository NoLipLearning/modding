// From packages/sim/src/limpCars.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class LimpAmongResult : ICopy
    {
        public LimpAmongResult() { }
        public LimpAmongResult(LimpAmongResult o)
        {
            if (o == null) return;
            colliders = o.colliders;
            cars = o.cars;
        }
        public object Copy() => new LimpAmongResult(this);
    }
}
