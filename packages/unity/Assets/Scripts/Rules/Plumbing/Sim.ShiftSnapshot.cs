// From packages/sim/src/shiftSnapshot.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ShiftSnapshot : ICopy
    {
        public ShiftSnapshot() { }
        public ShiftSnapshot(ShiftSnapshot o)
        {
            if (o == null) return;
            version = o.version;
            levelId = o.levelId;
            incidentIds = o.incidentIds;
            rng = o.rng;
            state = o.state;
            patrol = o.patrol;
            call = o.call;
        }
        public object Copy() => new ShiftSnapshot(this);
    }

    public sealed partial class Shape22 : ICopy
    {
        public Shape22() { }
        public Shape22(Shape22 o)
        {
            if (o == null) return;
            n = o.n;
            incidentId = o.incidentId;
            siteId = o.siteId;
            site = o.site;
            kind = o.kind;
            k9 = o.k9;
            k9Asked = o.k9Asked;
            place = o.place;
            address = o.address;
            repeated = o.repeated;
            seed = o.seed;
            storyVars = o.storyVars;
            state = o.state;
            offeredAt = o.offeredAt;
            acceptedAt = o.acceptedAt;
            updates = o.updates;
            exchange = o.exchange;
            brief = o.brief;
            briefed = o.briefed;
            startedAt = o.startedAt;
            endedAt = o.endedAt;
            awaySince = o.awaySince;
            awayTold = o.awayTold;
            at = o.at;
            big = o.big;
            told = o.told;
            result = o.result;
            happened = o.happened;
            deed = o.deed;
            broughtUp = o.broughtUp;
            pinned = o.pinned;
            pursuit = o.pursuit;
            carId = o.carId;
        }
        public Shape22(ShiftCall o)
        {
            if (o == null) return;
            n = o.n;
            incidentId = o.incidentId;
            siteId = o.siteId;
            site = o.site;
            kind = o.kind;
            k9 = o.k9;
            k9Asked = o.k9Asked;
            place = o.place;
            address = o.address;
            repeated = o.repeated;
            seed = o.seed;
            storyVars = o.storyVars;
            state = o.state;
            offeredAt = o.offeredAt;
            acceptedAt = o.acceptedAt;
            updates = o.updates;
            exchange = o.exchange;
            brief = o.brief;
            briefed = o.briefed;
            startedAt = o.startedAt;
            endedAt = o.endedAt;
            awaySince = o.awaySince;
            awayTold = o.awayTold;
            at = o.at;
            big = o.big;
            told = o.told;
            result = o.result;
            happened = o.happened;
            deed = o.deed;
            broughtUp = o.broughtUp;
            pinned = o.pinned;
            pursuit = o.pursuit;
            carId = o.carId;
        }
        public object Copy() => new Shape22(this);
    }

    public sealed partial class Shape23 : ICopy
    {
        public Shape23() { }
        public Shape23(Shape23 o)
        {
            if (o == null) return;
            seed = o.seed;
            length = o.length;
            firstShift = o.firstShift;
            early = o.early;
            names = o.names;
            driverMode = o.driverMode;
            twists = o.twists;
            equipment = o.equipment;
            ragdoll = o.ragdoll;
            mods = o.mods;
            daily = o.daily;
            time = o.time;
            tutorial = o.tutorial;
            spike = o.spike;
            pursuitRun = o.pursuitRun;
            freeRoam = o.freeRoam;
        }
        public Shape23(ShiftOpts o)
        {
            if (o == null) return;
            seed = o.seed;
            length = o.length;
            firstShift = o.firstShift;
            early = o.early;
            names = o.names;
            driverMode = o.driverMode;
            twists = o.twists;
            equipment = o.equipment;
            ragdoll = o.ragdoll;
            mods = o.mods;
            daily = o.daily;
            time = o.time;
            tutorial = o.tutorial;
            spike = o.spike;
            pursuitRun = o.pursuitRun;
            freeRoam = o.freeRoam;
        }
        public object Copy() => new Shape23(this);
    }
}
