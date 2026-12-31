// From packages/sim/src/critters.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Critter : XZ, IVec3OrXZ, ISimEventAtOrVec3OrXZ, INoiseAt, IShape19
    {
        public Critter() { }
        public Critter(Critter o)
        {
            if (o == null) return;
            id = o.id;
            x = o.x;
            y = o.y;
            z = o.z;
            yaw = o.yaw;
            vx = o.vx;
            vz = o.vz;
            vy = o.vy;
            st = o.st;
            at = o.at;
            until = o.until;
            tx = o.tx;
            tz = o.tz;
            hp = o.hp;
            size = o.size;
            big = o.big;
            burst = o.burst;
            lame = o.lame;
            dizzy = o.dizzy;
            biteAt = o.biteAt;
            side = o.side;
            on = o.on;
            nibble = o.nibble;
            round = o.round;
        }
        public override object Copy() => new Critter(this);
        public Critter Assign(ILoose o)
        {
            if (o == null) return this;
            x = o.x;
            y = o.y;
            z = o.z;
            vx = o.vx;
            vz = o.vz;
            vy = o.vy;
            return this;
        }
        double IVec3OrXZ.x { get => x; set => x = value; }
        double IVec3OrXZ.z { get => z; set => z = value; }
        double ISimEventAtOrVec3OrXZ.x { get => x; set => x = value; }
        double ISimEventAtOrVec3OrXZ.z { get => z; set => z = value; }
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => y; set => y = value.Value; }
        double INoiseAt.z { get => z; set => z = value; }
        double? IShape19.x { get => x; set => x = value.Value; }
        double? IShape19.z { get => z; set => z = value.Value; }
    }

    public sealed partial class Critters : ICopy
    {
        public Critters() { }
        public Critters(Critters o)
        {
            if (o == null) return;
            rng = o.rng;
            next = o.next;
            list = o.list;
            waiting = o.waiting;
            total = o.total;
            killed = o.killed;
            killedBy = o.killedBy;
            flood = o.flood;
            floodAt = o.floodAt;
            spawnAt = o.spawnAt;
            wave = o.wave;
            food = o.food;
            foodAt = o.foodAt;
            spooked = o.spooked;
            bitten = o.bitten;
            bites = o.bites;
            supplyAt = o.supplyAt;
            cleared = o.cleared;
            clingAt = o.clingAt;
            left = o.left;
            goneAt = o.goneAt;
        }
        public object Copy() => new Critters(this);
    }

    public sealed partial class CrittersFood : ICopy
    {
        public CrittersFood() { }
        public CrittersFood(CrittersFood o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            until = o.until;
        }
        public object Copy() => new CrittersFood(this);
    }

    public sealed partial class Cling : ICopy
    {
        public Cling() { }
        public Cling(Cling o)
        {
            if (o == null) return;
            more = o.more;
            up = o.up;
            most = o.most;
            first = o.first;
            every = o.every;
            lasts = o.lasts;
            bite = o.bite;
            biteEvery = o.biteEvery;
            reach = o.reach;
            @out = o.@out;
            y = o.y;
        }
        public object Copy() => new Cling(this);
    }

    public sealed partial class Drawn2 : ICopy
    {
        public Drawn2() { }
        public Drawn2(Drawn2 o)
        {
            if (o == null) return;
            tick = o.tick;
            frame = o.frame;
            dead = o.dead;
        }
        public object Copy() => new Drawn2(this);
    }
}
