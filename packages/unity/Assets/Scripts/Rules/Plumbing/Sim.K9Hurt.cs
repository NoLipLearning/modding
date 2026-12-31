// From packages/sim/src/k9Hurt.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class K9Down : ICopy
    {
        public K9Down() { }
        public K9Down(K9Down o)
        {
            if (o == null) return;
            at = o.at;
            until = o.until;
            vx = o.vx;
            vz = o.vz;
            y = o.y;
            vy = o.vy;
            shake = o.shake;
        }
        public object Copy() => new K9Down(this);
        public K9Down Assign(K9Down o)
        {
            if (o == null) return this;
            at = o.at;
            if (o.until != null) until = o.until;
            vx = o.vx;
            vz = o.vz;
            if (o.y != null) y = o.y;
            if (o.vy != null) vy = o.vy;
            if (o.shake != null) shake = o.shake;
            return this;
        }
    }

    public sealed partial class K9Outcry : ICopy
    {
        public K9Outcry() { }
        public K9Outcry(K9Outcry o)
        {
            if (o == null) return;
            at = o.at;
            dead = o.dead;
            told = o.told;
            asked = o.asked;
            booer = o.booer;
            leave = o.leave;
        }
        public object Copy() => new K9Outcry(this);
    }
}
