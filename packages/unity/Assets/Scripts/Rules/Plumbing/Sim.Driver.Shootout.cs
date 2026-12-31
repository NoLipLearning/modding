// From packages/sim/src/driver/shootout.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Shoot : ICopy
    {
        public Shoot() { }
        public Shoot(Shoot o)
        {
            if (o == null) return;
            hide = o.hide;
            peekTell = o.peekTell;
            burst = o.burst;
            gap = o.gap;
            mags = o.mags;
            magSize = o.magSize;
            reload = o.reload;
            nerve = o.nerve;
            friendDown = o.friendDown;
            hit = o.hit;
            flanked = o.flanked;
            flankAngle = o.flankAngle;
            flankNear = o.flankNear;
            coverRange = o.coverRange;
            advanceAfter = o.advanceAfter;
            stale = o.stale;
            apart = o.apart;
            run = o.run;
        }
        public object Copy() => new Shoot(this);
    }

    public sealed partial class Shooter : ICopy
    {
        public Shooter() { }
        public Shooter(Shooter o)
        {
            if (o == null) return;
            phase = o.phase;
            until = o.until;
            cover = o.cover;
            peekAt = o.peekAt;
            rounds = o.rounds;
            mags = o.mags;
            left = o.left;
            nerve = o.nerve;
            hp = o.hp;
            peekT = o.peekT;
            friendsDown = o.friendsDown;
            lost = o.lost;
            flanked = o.flanked;
        }
        public object Copy() => new Shooter(this);
    }

    public sealed partial class ShooterOut : ICopy
    {
        public ShooterOut() { }
        public ShooterOut(ShooterOut o)
        {
            if (o == null) return;
            pose = o.pose;
            yaw = o.yaw;
            moved = o.moved;
        }
        public object Copy() => new ShooterOut(this);
    }
}
