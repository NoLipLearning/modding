// From packages/sim/src/shown.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Shown : ICopy
    {
        public Shown() { }
        public Shown(Shown o)
        {
            if (o == null) return;
            turn = o.turn;
            least = o.least;
            gain = o.gain;
            slide = o.slide;
            lift = o.lift;
            push = o.push;
            behind = o.behind;
            aimedAt = o.aimedAt;
            cut = o.cut;
        }
        public object Copy() => new Shown(this);
    }

    public sealed partial class ShownRulesShown : ICopy
    {
        public ShownRulesShown() { }
        public ShownRulesShown(ShownRulesShown o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            yaw = o.yaw;
            t = o.t;
            px = o.px;
            pz = o.pz;
            dx = o.dx;
            dz = o.dz;
            vx = o.vx;
            vz = o.vz;
        }
        public object Copy() => new ShownRulesShown(this);
    }

    public sealed partial class Seen : ICopy, ISeen
    {
        public Seen() { }
        public Seen(Seen o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            up = o.up;
        }
        public Seen(ISeen o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            up = o.up;
        }
        public object Copy() => new Seen(this);
        Vec3 ISeen.pos { get => pos; set => pos = value; }
        double ISeen.yaw { get => yaw; set => yaw = value; }
        double? ISeen.up { get => up; set => up = value; }
    }
    [OneOf(typeof(Seen))]
    public interface ISeen : ICopy
    {
        Vec3 pos { get; set; }
        double yaw { get; set; }
        double? up { get; set; }
    }
}
