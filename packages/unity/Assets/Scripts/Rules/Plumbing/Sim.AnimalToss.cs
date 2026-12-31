// From packages/sim/src/animalToss.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CarThrowResult : ICopy
    {
        public CarThrowResult() { }
        public CarThrowResult(CarThrowResult o)
        {
            if (o == null) return;
            push = o.push;
            up = o.up;
        }
        public object Copy() => new CarThrowResult(this);
        public double? this[string k]
        {
            get
            {
                switch (k)
                {
                    case "push": return push;
                    case "up": return up;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "push": push = value.Value; break;
                    case "up": up = value.Value; break;
                    default: throw new Exception("no field " + k + " on CarThrowResult");
                }
            }
        }
    }
}
