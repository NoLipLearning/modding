// From packages/sim/src/grab.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Grab2 : ICopy
    {
        public Grab2() { }
        public Grab2(Grab2 o)
        {
            if (o == null) return;
            near = o.near;
            dwell = o.dwell;
            chance = o.chance;
            tell = o.tell;
            start = o.start;
            drain = o.drain;
            tap = o.tap;
            yankEvery = o.yankEvery;
            yank = o.yank;
            counterWindow = o.counterWindow;
            counter = o.counter;
            shove = o.shove;
            shoveCooldown = o.shoveCooldown;
            bangChance = o.bangChance;
            bangsMax = o.bangsMax;
        }
        public object Copy() => new Grab2(this);
    }

    public sealed partial class GrabState : ICopy
    {
        public GrabState() { }
        public GrabState(GrabState o)
        {
            if (o == null) return;
            phase = o.phase;
            at = o.at;
            len = o.len;
            bar = o.bar;
            tool = o.tool;
            oi = o.oi;
            held = o.held;
            nextYank = o.nextYank;
            lastYank = o.lastYank;
            shoveHeld = o.shoveHeld;
            shoveAt = o.shoveAt;
            bangs = o.bangs;
        }
        public object Copy() => new GrabState(this);
    }
}
