// From packages/sim/src/shift.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ShiftCall : ICopy, ITold, IShiftCallOrWorld, IPatrolGapCalls
    {
        public ShiftCall() { }
        public ShiftCall(ShiftCall o)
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
            recording = o.recording;
            happened = o.happened;
            deed = o.deed;
            broughtUp = o.broughtUp;
            pinned = o.pinned;
            pursuit = o.pursuit;
            carId = o.carId;
        }
        public object Copy() => new ShiftCall(this);
        string ITold.kind { get => kind; set => kind = value; }
        string ITold.address { get => address; set => address = value; }
        double IShiftCallOrWorld.seed { get => seed; set => seed = value; }
        Site IShiftCallOrWorld.site { get => site; set => site = value; }
        object IShiftCallOrWorld.pursuit { get => pursuit; set => pursuit = (bool?)value; }
        object IShiftCallOrWorld.k9 { get => k9; set => k9 = (bool?)value; }
        object IShiftCallOrWorld.k9Asked { get => k9Asked; set => k9Asked = (bool?)value; }
        object IShiftCallOrWorld.told { get => told; set => told = (ITold)value; }
        string IPatrolGapCalls.kind { get => kind; set => kind = value; }
        string IPatrolGapCalls.state { get => state; set => state = value; }
        double? IPatrolGapCalls.startedAt { get => startedAt; set => startedAt = value; }
        double? IPatrolGapCalls.endedAt { get => endedAt; set => endedAt = value; }
    }

    public sealed partial class ShiftCallExchange : ICopy
    {
        public ShiftCallExchange() { }
        public ShiftCallExchange(ShiftCallExchange o)
        {
            if (o == null) return;
            key = o.key;
            at = o.at;
            replied = o.replied;
        }
        public object Copy() => new ShiftCallExchange(this);
    }

    public sealed partial class ShiftCallResult : ICopy
    {
        public ShiftCallResult() { }
        public ShiftCallResult(ShiftCallResult o)
        {
            if (o == null) return;
            grade = o.grade;
            score = o.score;
            outcome = o.outcome;
            ia = o.ia;
        }
        public object Copy() => new ShiftCallResult(this);
    }

    public sealed partial class ShiftCallResultIa : ICopy
    {
        public ShiftCallResultIa() { }
        public ShiftCallResultIa(ShiftCallResultIa o)
        {
            if (o == null) return;
            consequence = o.consequence;
            memo = o.memo;
            cover = o.cover;
        }
        public object Copy() => new ShiftCallResultIa(this);
    }

    public sealed partial class ShiftCallPinned : ICopy
    {
        public ShiftCallPinned() { }
        public ShiftCallPinned(ShiftCallPinned o)
        {
            if (o == null) return;
            personality = o.personality;
            record = o.record;
        }
        public object Copy() => new ShiftCallPinned(this);
    }

    public sealed partial class ShiftLine : ICopy
    {
        public ShiftLine() { }
        public ShiftLine(ShiftLine o)
        {
            if (o == null) return;
            t = o.t;
            who = o.who;
            text = o.text;
            name = o.name;
            at = o.at;
            slot = o.slot;
        }
        public object Copy() => new ShiftLine(this);
    }

    public sealed partial class ShiftOpts : ICopy, IWorldOpts, IShiftOptsOrWorldOpts, IHeardFromResult
    {
        public ShiftOpts() { }
        public ShiftOpts(ShiftOpts o)
        {
            if (o == null) return;
            seed = o.seed;
            incidents = o.incidents;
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
        public object Copy() => new ShiftOpts(this);
        double IWorldOpts.seed { get => seed; set => seed = value; }
        string IWorldOpts.time { get => time; set => time = value; }
        string IWorldOpts.driverMode { get => driverMode; set => driverMode = value; }
        RagdollStyle IWorldOpts.ragdoll { get => ragdoll; set => ragdoll = value; }
        object IWorldOpts.twists { get => twists; set => twists = value; }
        bool? IWorldOpts.k9 { get => default; set => Js.NoField("ShiftOpts", "k9"); }
        bool? IWorldOpts.k9Ask { get => default; set => Js.NoField("ShiftOpts", "k9Ask"); }
        Equipment IWorldOpts.equipment { get => equipment; set => equipment = value; }
        string IWorldOpts.site { get => default; set => Js.NoField("ShiftOpts", "site"); }
        Site IWorldOpts.siteDef { get => default; set => Js.NoField("ShiftOpts", "siteDef"); }
        bool? IWorldOpts.patrol { get => default; set => Js.NoField("ShiftOpts", "patrol"); }
        bool? IWorldOpts.freeRoam { get => freeRoam; set => freeRoam = value; }
        ActPick IWorldOpts.act { get => default; set => Js.NoField("ShiftOpts", "act"); }
        bool? IWorldOpts.horde { get => default; set => Js.NoField("ShiftOpts", "horde"); }
        bool? IWorldOpts.bigJump { get => default; set => Js.NoField("ShiftOpts", "bigJump"); }
        bool? IWorldOpts.inShift { get => default; set => Js.NoField("ShiftOpts", "inShift"); }
        bool? IWorldOpts.briefed { get => default; set => Js.NoField("ShiftOpts", "briefed"); }
        List<string> IWorldOpts.mods { get => mods; set => mods = value; }
        Table<string> IWorldOpts.storyVars { get => default; set => Js.NoField("ShiftOpts", "storyVars"); }
        HeardOf IWorldOpts.heardOf { get => default; set => Js.NoField("ShiftOpts", "heardOf"); }
        string IWorldOpts.temper { get => default; set => Js.NoField("ShiftOpts", "temper"); }
        string IWorldOpts.personality { get => default; set => Js.NoField("ShiftOpts", "personality"); }
        string IWorldOpts.record { get => default; set => Js.NoField("ShiftOpts", "record"); }
        bool? IWorldOpts.rideAlong { get => default; set => Js.NoField("ShiftOpts", "rideAlong"); }
        bool? IWorldOpts.legShots { get => default; set => Js.NoField("ShiftOpts", "legShots"); }
        bool? IWorldOpts.handsOn { get => default; set => Js.NoField("ShiftOpts", "handsOn"); }
        double? IWorldOpts.boom { get => default; set => Js.NoField("ShiftOpts", "boom"); }
        double IShiftOptsOrWorldOpts.seed { get => seed; set => seed = value; }
        string IShiftOptsOrWorldOpts.time { get => time; set => time = value; }
        string IShiftOptsOrWorldOpts.driverMode { get => driverMode; set => driverMode = value; }
        RagdollStyle IShiftOptsOrWorldOpts.ragdoll { get => ragdoll; set => ragdoll = value; }
        object IShiftOptsOrWorldOpts.twists { get => twists; set => twists = value; }
        Equipment IShiftOptsOrWorldOpts.equipment { get => equipment; set => equipment = value; }
        bool? IShiftOptsOrWorldOpts.freeRoam { get => freeRoam; set => freeRoam = value; }
        List<string> IShiftOptsOrWorldOpts.mods { get => mods; set => mods = value; }
        HeardOf IHeardFromResult.heardOf { get => default; set => Js.NoField("ShiftOpts", "heardOf"); }
    }

    public sealed partial class Shift : ICopy, IShiftOrWorld
    {
        public Shift() { }
        public Shift(Shift o)
        {
            if (o == null) return;
            t = o.t;
            tick = o.tick;
            seed = o.seed;
            rng = o.rng;
            level = o.level;
            opts = o.opts;
            time = o.time;
            length = o.length;
            patrol = o.patrol;
            call = o.call;
            calls = o.calls;
            nextCallAt = o.nextCallAt;
            nextOnViewAt = o.nextOnViewAt;
            speeder = o.speeder;
            sight = o.sight;
            nextSightAt = o.nextSightAt;
            sightsSeen = o.sightsSeen;
            sightsDone = o.sightsDone;
            street = o.street;
            radio = o.radio;
            ended = o.ended;
            endReason = o.endReason;
            chase = o.chase;
            chaseEnding = o.chaseEnding;
            wrapAt = o.wrapAt;
            home = o.home;
            bye = o.bye;
            gasFire = o.gasFire;
            skipHeld = o.skipHeld;
            dozer = o.dozer;
            fills = o.fills;
            banterDue = o.banterDue;
        }
        public Shift(Rest o)
        {
            if (o == null) return;
            t = o.t;
            tick = o.tick;
            seed = o.seed;
            opts = o.opts;
            time = o.time;
            length = o.length;
            calls = o.calls;
            nextCallAt = o.nextCallAt;
            nextOnViewAt = o.nextOnViewAt;
            speeder = o.speeder;
            sight = o.sight;
            nextSightAt = o.nextSightAt;
            sightsSeen = o.sightsSeen;
            sightsDone = o.sightsDone;
            street = o.street;
            radio = o.radio;
            ended = o.ended;
            endReason = o.endReason;
            chase = o.chase;
            chaseEnding = o.chaseEnding;
            wrapAt = o.wrapAt;
            home = o.home;
            bye = o.bye;
            gasFire = o.gasFire;
            skipHeld = o.skipHeld;
            dozer = o.dozer;
            fills = o.fills;
            banterDue = o.banterDue;
        }
        public object Copy() => new Shift(this);
        double IShiftOrWorld.t { get => t; set => t = value; }
        double IShiftOrWorld.tick { get => tick; set => tick = value; }
        string IShiftOrWorld.time { get => time; set => time = value; }
        double IShiftOrWorld.seed { get => seed; set => seed = value; }
        Rng IShiftOrWorld.rng { get => rng; set => rng = value; }
        Level IShiftOrWorld.level { get => level; set => level = value; }
        IShiftOptsOrWorldOpts IShiftOrWorld.opts { get => opts; set => opts = (ShiftOpts)value; }
        public object this[string k]
        {
            get
            {
                switch (k)
                {
                    case "t": return t;
                    case "tick": return tick;
                    case "seed": return seed;
                    case "rng": return rng;
                    case "level": return level;
                    case "opts": return opts;
                    case "time": return time;
                    case "length": return length;
                    case "patrol": return patrol;
                    case "call": return call;
                    case "calls": return calls;
                    case "nextCallAt": return nextCallAt;
                    case "nextOnViewAt": return nextOnViewAt;
                    case "speeder": return speeder;
                    case "sight": return sight;
                    case "nextSightAt": return nextSightAt;
                    case "sightsSeen": return sightsSeen;
                    case "sightsDone": return sightsDone;
                    case "street": return street;
                    case "radio": return radio;
                    case "ended": return ended;
                    case "endReason": return endReason;
                    case "chase": return chase;
                    case "chaseEnding": return chaseEnding;
                    case "wrapAt": return wrapAt;
                    case "home": return home;
                    case "bye": return bye;
                    case "gasFire": return gasFire;
                    case "skipHeld": return skipHeld;
                    case "dozer": return dozer;
                    case "fills": return fills;
                    case "banterDue": return banterDue;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "t": t = (double)value; break;
                    case "tick": tick = (double)value; break;
                    case "seed": seed = (double)value; break;
                    case "rng": rng = (Rng)value; break;
                    case "level": level = (Level)value; break;
                    case "opts": opts = (ShiftOpts)value; break;
                    case "time": time = (string)value; break;
                    case "length": length = (double)value; break;
                    case "patrol": patrol = (World)value; break;
                    case "call": call = (World)value; break;
                    case "calls": calls = (List<ShiftCall>)value; break;
                    case "nextCallAt": nextCallAt = (double)value; break;
                    case "nextOnViewAt": nextOnViewAt = (double)value; break;
                    case "speeder": speeder = (FireWaysHats)value; break;
                    case "sight": sight = (SightNow)value; break;
                    case "nextSightAt": nextSightAt = (double?)value; break;
                    case "sightsSeen": sightsSeen = (List<string>)value; break;
                    case "sightsDone": sightsDone = (double?)value; break;
                    case "street": street = (StreetState)value; break;
                    case "radio": radio = (List<ShiftLine>)value; break;
                    case "ended": ended = (bool)value; break;
                    case "endReason": endReason = (string)value; break;
                    case "chase": chase = (ChaseFacts)value; break;
                    case "chaseEnding": chaseEnding = (ChaseEnding)value; break;
                    case "wrapAt": wrapAt = (double?)value; break;
                    case "home": home = (Tased)value; break;
                    case "bye": bye = (FloorLastAsk)value; break;
                    case "gasFire": gasFire = (ShiftGasFire)value; break;
                    case "skipHeld": skipHeld = (double?)value; break;
                    case "dozer": dozer = (List<string>)value; break;
                    case "fills": fills = (double?)value; break;
                    case "banterDue": banterDue = (ShiftBanterDue)value; break;
                    default: throw new Exception("no field " + k + " on Shift");
                }
            }
        }
    }

    public sealed partial class ShiftGasFire : ICopy
    {
        public ShiftGasFire() { }
        public ShiftGasFire(ShiftGasFire o)
        {
            if (o == null) return;
            at = o.at;
            told = o.told;
            lit = o.lit;
        }
        public object Copy() => new ShiftGasFire(this);
    }

    public sealed partial class ShiftBanterDue : ICopy
    {
        public ShiftBanterDue() { }
        public ShiftBanterDue(ShiftBanterDue o)
        {
            if (o == null) return;
            text = o.text;
            until = o.until;
        }
        public object Copy() => new ShiftBanterDue(this);
    }

    public sealed partial class More : ICopy
    {
        public More() { }
        public More(More o)
        {
            if (o == null) return;
            cars = o.cars;
            people = o.people;
        }
        public object Copy() => new More(this);
    }

    public sealed partial class ByDist : ICopy
    {
        public ByDist() { }
        public ByDist(ByDist o)
        {
            if (o == null) return;
            p = o.p;
            d = o.d;
        }
        public object Copy() => new ByDist(this);
    }

    public sealed partial class Dist : ICopy, IFirstShiftShape
    {
        public Dist() { }
        public Dist(Dist o)
        {
            if (o == null) return;
            d = o.d;
            inc = o.inc;
            siteId = o.siteId;
        }
        public Dist(IPacingShape o)
        {
            if (o == null) return;
            inc = o.inc;
            siteId = o.siteId;
        }
        public object Copy() => new Dist(this);
        IIncident IFirstShiftShape.inc { get => inc; set => inc = value; }
        double IFirstShiftShape.d { get => d; set => d = value; }
    }

    public sealed partial class HeardFromResult : ICopy, IHeardFromResult
    {
        public HeardFromResult() { }
        public HeardFromResult(HeardFromResult o)
        {
            if (o == null) return;
            heardOf = o.heardOf;
        }
        public HeardFromResult(IHeardFromResult o)
        {
            if (o == null) return;
            heardOf = o.heardOf;
        }
        public object Copy() => new HeardFromResult(this);
        HeardOf IHeardFromResult.heardOf { get => heardOf; set => heardOf = value; }
    }
    [OneOf(typeof(HeardFromResult))]
    public interface IHeardFromResult : ICopy
    {
        HeardOf heardOf { get; set; }
    }

    public sealed partial class Shape19 : ICopy
    {
        public Shape19() { }
        public Shape19(Shape19 o)
        {
            if (o == null) return;
            id = o.id;
            pos = o.pos;
            yaw = o.yaw;
            speed = o.speed;
            steer = o.steer;
            lights = o.lights;
            siren = o.siren;
            radio = o.radio;
            seats = o.seats;
            police = o.police;
            color = o.color;
            ai = o.ai;
            input = o.input;
            drift = o.drift;
            ambulance = o.ambulance;
            crewed = o.crewed;
            loading = o.loading;
            engine = o.engine;
            suv = o.suv;
            rear = o.rear;
            leaves = o.leaves;
            fuse = o.fuse;
            wreck = o.wreck;
            news = o.news;
            stuck = o.stuck;
            pit = o.pit;
            glass = o.glass;
            flats = o.flats;
            flatT = o.flatT;
            dents = o.dents;
            blink = o.blink;
            mud = o.mud;
            slide = o.slide;
            wear = o.wear;
            strips = o.strips;
            trunkAt = o.trunkAt;
            rail = o.rail;
            route = o.route;
            window = o.window;
            windowTo = o.windowTo;
            by = o.by;
            hirail = o.hirail;
            half = o.half;
        }
        public Shape19(Vehicle o)
        {
            if (o == null) return;
            id = o.id;
            pos = o.pos;
            yaw = o.yaw;
            speed = o.speed;
            steer = o.steer;
            lights = o.lights;
            siren = o.siren;
            radio = o.radio;
            seats = o.seats;
            police = o.police;
            color = o.color;
            ai = o.ai;
            input = o.input;
            drift = o.drift;
            ambulance = o.ambulance;
            crewed = o.crewed;
            loading = o.loading;
            engine = o.engine;
            suv = o.suv;
            rear = o.rear;
            leaves = o.leaves;
            fuse = o.fuse;
            wreck = o.wreck;
            news = o.news;
            stuck = o.stuck;
            pit = o.pit;
            glass = o.glass;
            flats = o.flats;
            flatT = o.flatT;
            dents = o.dents;
            blink = o.blink;
            mud = o.mud;
            slide = o.slide;
            wear = o.wear;
            strips = o.strips;
            trunkAt = o.trunkAt;
            rail = o.rail;
            route = o.route;
            window = o.window;
            windowTo = o.windowTo;
            by = o.by;
            hirail = o.hirail;
            half = o.half;
        }
        public object Copy() => new Shape19(this);
    }
}
