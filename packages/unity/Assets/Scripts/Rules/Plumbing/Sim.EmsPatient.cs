// From packages/sim/src/emsPatient.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Suspects2 : ICopy
    {
        public Suspects2() { }
        public Suspects2(Suspects2 o)
        {
            if (o == null) return;
            d = o.d;
            id = o.id;
        }
        public object Copy() => new Suspects2(this);
    }

    public sealed partial class Stations : ICopy
    {
        public Stations() { }
        public Stations(Stations o)
        {
            if (o == null) return;
            treat = o.treat;
            treatFace = o.treatFace;
            push = o.push;
            gurneyYaw = o.gurneyYaw;
            head = o.head;
        }
        public object Copy() => new Stations(this);
    }

    public sealed partial class CotSpotResult : ICopy
    {
        public CotSpotResult() { }
        public CotSpotResult(CotSpotResult o)
        {
            if (o == null) return;
            push = o.push;
            yaw = o.yaw;
        }
        public object Copy() => new CotSpotResult(this);
    }

    public sealed partial class Layouts : ICopy
    {
        public Layouts() { }
        public Layouts(Layouts o)
        {
            if (o == null) return;
            perp = o.perp;
            gap = o.gap;
            kneel = o.kneel;
        }
        public object Copy() => new Layouts(this);
    }

    public sealed partial class Shape14 : ICopy
    {
        public Shape14() { }
        public Shape14(Shape14 o)
        {
            if (o == null) return;
            polite = o.polite;
            perp = o.perp;
            gap = o.gap;
            kneel = o.kneel;
        }
        public Shape14(Layouts o)
        {
            if (o == null) return;
            perp = o.perp;
            gap = o.gap;
            kneel = o.kneel;
        }
        public object Copy() => new Shape14(this);
    }
}
