// From packages/sim/src/swarm.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Drone : ICopy, IMeetDroneC
    {
        public Drone() { }
        public Drone(Drone o)
        {
            if (o == null) return;
            id = o.id;
            kind = o.kind;
            x = o.x;
            y = o.y;
            z = o.z;
            vx = o.vx;
            vy = o.vy;
            vz = o.vz;
            hp = o.hp;
            st = o.st;
            at = o.at;
            until = o.until;
            tx = o.tx;
            ty = o.ty;
            tz = o.tz;
            on = o.on;
            passes = o.passes;
            dropAt = o.dropAt;
        }
        public object Copy() => new Drone(this);
        double IMeetDroneC.x { get => x; set => x = value; }
        double IMeetDroneC.y { get => y; set => y = value; }
        double IMeetDroneC.z { get => z; set => z = value; }
        double IMeetDroneC.kind { get => kind; set => kind = value; }
    }

    public sealed partial class Swarm : ICopy
    {
        public Swarm() { }
        public Swarm(Swarm o)
        {
            if (o == null) return;
            rng = o.rng;
            next = o.next;
            phase = o.phase;
            at = o.at;
            n = o.n;
            of = o.of;
            list = o.list;
            waiting = o.waiting;
            left = o.left;
            spawnAt = o.spawnAt;
            gate = o.gate;
            hp = o.hp;
            hits = o.hits;
            killed = o.killed;
            killedBy = o.killedBy;
            divesAt = o.divesAt;
            hurtAt = o.hurtAt;
            supplyAt = o.supplyAt;
            gens = o.gens;
            deluge = o.deluge;
            unplug = o.unplug;
            walkAt = o.walkAt;
        }
        public object Copy() => new Swarm(this);
    }

    public sealed partial class SwarmFrame : ICopy
    {
        public SwarmFrame() { }
        public SwarmFrame(SwarmFrame o)
        {
            if (o == null) return;
            phase = o.phase;
            at = o.at;
            n = o.n;
            of = o.of;
            left = o.left;
            hp = o.hp;
            hits = o.hits;
            list = o.list;
            gens = o.gens;
            deluge = o.deluge;
            unplug = o.unplug;
        }
        public object Copy() => new SwarmFrame(this);
    }
}
