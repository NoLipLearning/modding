// From packages/sim/src/wardrobe.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Wear : ICopy, IMineWear
    {
        public Wear() { }
        public Wear(Wear o)
        {
            if (o == null) return;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
            outfit = o.outfit;
            build = o.build;
            hat = o.hat;
            glasses = o.glasses;
            hairdo = o.hairdo;
            old = o.old;
            barefoot = o.barefoot;
        }
        public object Copy() => new Wear(this);
        double? IMineWear.skin { get => default; set => Js.NoField("Wear", "skin"); }
        double? IMineWear.top { get => top; set => top = value; }
        double? IMineWear.bottom { get => bottom; set => bottom = value; }
        double? IMineWear.hair { get => hair; set => hair = value; }
        string IMineWear.outfit { get => outfit; set => outfit = value; }
        string IMineWear.build { get => build; set => build = value; }
        string IMineWear.hat { get => hat; set => hat = value; }
        bool? IMineWear.glasses { get => glasses; set => glasses = value; }
        string IMineWear.hairdo { get => hairdo; set => hairdo = value; }
        bool? IMineWear.old { get => old; set => old = value; }
        bool? IMineWear.barefoot { get => barefoot; set => barefoot = value; }
        string IMineWear.sex { get => default; set => Js.NoField("Wear", "sex"); }
    }
}
