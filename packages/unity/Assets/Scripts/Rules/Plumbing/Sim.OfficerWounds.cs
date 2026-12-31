// From packages/sim/src/officerWounds.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class OfficerWound : ICopy
    {
        public OfficerWound() { }
        public OfficerWound(OfficerWound o)
        {
            if (o == null) return;
            arm = o.arm;
            leg = o.leg;
            torso = o.torso;
            bleed = o.bleed;
            bandage = o.bandage;
        }
        public object Copy() => new OfficerWound(this);
        public double? this[string k]
        {
            get
            {
                switch (k)
                {
                    case "arm": return arm;
                    case "leg": return leg;
                    case "torso": return torso;
                    case "bleed": return bleed;
                    case "bandage": return bandage;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "arm": arm = value.Value; break;
                    case "leg": leg = value.Value; break;
                    case "torso": torso = value.Value; break;
                    case "bleed": bleed = value.Value; break;
                    case "bandage": bandage = value.Value; break;
                    default: throw new Exception("no field " + k + " on OfficerWound");
                }
            }
        }
    }
}
