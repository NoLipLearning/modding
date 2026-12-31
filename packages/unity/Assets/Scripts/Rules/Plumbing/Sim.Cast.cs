// From packages/sim/src/cast.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CastType : ICopy
    {
        public CastType() { }
        public CastType(CastType o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            wear = o.wear;
            sex = o.sex;
            swing = o.swing;
            hurt = o.hurt;
            taunt = o.taunt;
        }
        public object Copy() => new CastType(this);
        public object this[string k]
        {
            get
            {
                switch (k)
                {
                    case "id": return id;
                    case "name": return name;
                    case "wear": return wear;
                    case "sex": return sex;
                    case "swing": return swing;
                    case "hurt": return hurt;
                    case "taunt": return taunt;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "id": id = (string)value; break;
                    case "name": name = (string)value; break;
                    case "wear": wear = (CastTypeWear)value; break;
                    case "sex": sex = (string)value; break;
                    case "swing": swing = (List<string>)value; break;
                    case "hurt": hurt = (List<string>)value; break;
                    case "taunt": taunt = (List<string>)value; break;
                    default: throw new Exception("no field " + k + " on CastType");
                }
            }
        }
    }

    public sealed partial class CastTypeWear : ICopy
    {
        public CastTypeWear() { }
        public CastTypeWear(CastTypeWear o)
        {
            if (o == null) return;
            outfit = o.outfit;
            hat = o.hat;
            build = o.build;
            glasses = o.glasses;
            tops = o.tops;
            bottoms = o.bottoms;
        }
        public object Copy() => new CastTypeWear(this);
    }
}
