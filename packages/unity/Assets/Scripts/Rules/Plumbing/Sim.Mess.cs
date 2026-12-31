// From packages/sim/src/mess.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Kerbside : XZ, IVec3OrXZ, ISimEventAtOrVec3OrXZ, INoiseAt, IShape17
    {
        public Kerbside() { }
        public Kerbside(Kerbside o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            kind = o.kind;
            yaw = o.yaw;
        }
        public override object Copy() => new Kerbside(this);
        public Kerbside Assign(CotSpot o)
        {
            if (o == null) return this;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            return this;
        }
        double IVec3OrXZ.x { get => x; set => x = value; }
        double IVec3OrXZ.z { get => z; set => z = value; }
        double ISimEventAtOrVec3OrXZ.x { get => x; set => x = value; }
        double ISimEventAtOrVec3OrXZ.z { get => z; set => z = value; }
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => default; set => Js.NoField("Kerbside", "y"); }
        double INoiseAt.z { get => z; set => z = value; }
        double? IShape17.x { get => x; set => x = value.Value; }
        double? IShape17.z { get => z; set => z = value.Value; }
    }

    public sealed partial class Knocked : ICopy
    {
        public Knocked() { }
        public Knocked(Knocked o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            kind = o.kind;
            yaw = o.yaw;
            at = o.at;
            vx = o.vx;
            vz = o.vz;
        }
        public Knocked(Kerbside o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            kind = o.kind;
            yaw = o.yaw;
        }
        public object Copy() => new Knocked(this);
    }

    public sealed partial class MessRulesMess : ICopy
    {
        public MessRulesMess() { }
        public MessRulesMess(MessRulesMess o)
        {
            if (o == null) return;
            knocked = o.knocked;
            slid = o.slid;
            ours = o.ours;
            callAt = o.callAt;
            told = o.told;
        }
        public object Copy() => new MessRulesMess(this);
    }

    public sealed partial class Slide : ICopy
    {
        public Slide() { }
        public Slide(Slide o)
        {
            if (o == null) return;
            at = o.at;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            on = o.on;
            over = o.over;
            turn = o.turn;
            secs = o.secs;
            sits = o.sits;
        }
        public object Copy() => new Slide(this);
    }

    public sealed partial class Mess : ICopy
    {
        public Mess() { }
        public Mess(Mess o)
        {
            if (o == null) return;
            spouts = o.spouts;
            dries = o.dries;
            fruit = o.fruit;
            @out = o.@out;
            wide = o.wide;
            spreads = o.spreads;
            slides = o.slides;
            grip = o.grip;
            knock = o.knock;
        }
        public object Copy() => new Mess(this);
    }

    public sealed partial class MessLines : ICopy
    {
        public MessLines() { }
        public MessLines(MessLines o)
        {
            if (o == null) return;
            ours = o.ours;
            theirs = o.theirs;
        }
        public object Copy() => new MessLines(this);
    }

    public sealed partial class Shape15 : ICopy
    {
        public Shape15() { }
        public Shape15(Shape15 o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            kind = o.kind;
            yaw = o.yaw;
            vx = o.vx;
            vz = o.vz;
        }
        public Shape15(Knocked o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            kind = o.kind;
            yaw = o.yaw;
            vx = o.vx;
            vz = o.vz;
        }
        public object Copy() => new Shape15(this);
    }
}
