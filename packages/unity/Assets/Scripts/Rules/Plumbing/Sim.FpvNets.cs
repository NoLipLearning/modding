// From packages/sim/src/fpvNets.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class NetShot : ICopy
    {
        public NetShot() { }
        public NetShot(NetShot o)
        {
            if (o == null) return;
            pos = o.pos;
            vel = o.vel;
            at = o.at;
        }
        public object Copy() => new NetShot(this);
    }
}
