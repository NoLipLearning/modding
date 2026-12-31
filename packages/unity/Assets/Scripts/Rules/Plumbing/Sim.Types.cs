// From packages/sim/src/types.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class LongGun : ICopy
    {
        public LongGun() { }
        public LongGun(LongGun o)
        {
            if (o == null) return;
            id = o.id;
            mag = o.mag;
            spare = o.spare;
            loadAt = o.loadAt;
        }
        public object Copy() => new LongGun(this);
    }

    public sealed partial class PlayerInput : ICopy
    {
        public PlayerInput() { }
        public PlayerInput(PlayerInput o)
        {
            if (o == null) return;
            move = o.move;
            yaw = o.yaw;
            pitch = o.pitch;
            sprint = o.sprint;
            crouchToggle = o.crouchToggle;
            aim = o.aim;
            fire = o.fire;
            weapon = o.weapon;
            reload = o.reload;
            flashlightToggle = o.flashlightToggle;
            command = o.command;
            ask = o.ask;
            spokenAsk = o.spokenAsk;
            firm = o.firm;
            interact = o.interact;
            aid = o.aid;
            clear = o.clear;
            lean = o.lean;
            peek = o.peek;
            kick = o.kick;
            answer = o.answer;
            siren = o.siren;
            carRadio = o.carRadio;
            notes = o.notes;
            skipStep = o.skipStep;
            trunkGun = o.trunkGun;
            bandage = o.bandage;
            shove = o.shove;
            jump = o.jump;
        }
        public PlayerInput(Shape13 o)
        {
            if (o == null) return;
            move = o.move;
            yaw = o.yaw;
            pitch = o.pitch;
            sprint = o.sprint;
            crouchToggle = o.crouchToggle;
            aim = o.aim;
            fire = o.fire;
            reload = o.reload;
            flashlightToggle = o.flashlightToggle;
            command = o.command;
            ask = o.ask;
            spokenAsk = o.spokenAsk;
            firm = o.firm;
            interact = o.interact;
            aid = o.aid;
            clear = o.clear;
            lean = o.lean;
            peek = o.peek;
            kick = o.kick;
            answer = o.answer;
            siren = o.siren;
            carRadio = o.carRadio;
            notes = o.notes;
            skipStep = o.skipStep;
            bandage = o.bandage;
            shove = o.shove;
            jump = o.jump;
        }
        public object Copy() => new PlayerInput(this);
    }

    public sealed partial class OfficerFists : ICopy
    {
        public OfficerFists() { }
        public OfficerFists(OfficerFists o)
        {
            if (o == null) return;
            windAt = o.windAt;
            hand = o.hand;
            nextAt = o.nextAt;
            nextShoveAt = o.nextShoveAt;
            lastFire = o.lastFire;
            lastShove = o.lastShove;
            reel = o.reel;
        }
        public object Copy() => new OfficerFists(this);
    }

    public sealed partial class DriverFists : ICopy
    {
        public DriverFists() { }
        public DriverFists(DriverFists o)
        {
            if (o == null) return;
            windAt = o.windAt;
            hand = o.hand;
            from = o.from;
            cd = o.cd;
            follow = o.follow;
            windLen = o.windLen;
            missed = o.missed;
            landed = o.landed;
            stagger = o.stagger;
        }
        public object Copy() => new DriverFists(this);
    }

    public sealed partial class LostLimb : ICopy
    {
        public LostLimb() { }
        public LostLimb(LostLimb o)
        {
            if (o == null) return;
            limb = o.limb;
            at = o.at;
            ry = o.ry;
        }
        public object Copy() => new LostLimb(this);
    }

    public sealed partial class WorldOpts : ICopy, IShiftOptsOrWorldOpts, IHeardFromResult, IWorldOpts
    {
        public WorldOpts() { }
        public WorldOpts(WorldOpts o)
        {
            if (o == null) return;
            seed = o.seed;
            time = o.time;
            driverMode = o.driverMode;
            ragdoll = o.ragdoll;
            twists = o.twists;
            k9 = o.k9;
            k9Ask = o.k9Ask;
            equipment = o.equipment;
            site = o.site;
            siteDef = o.siteDef;
            patrol = o.patrol;
            freeRoam = o.freeRoam;
            act = o.act;
            horde = o.horde;
            bigJump = o.bigJump;
            inShift = o.inShift;
            briefed = o.briefed;
            mods = o.mods;
            storyVars = o.storyVars;
            heardOf = o.heardOf;
            temper = o.temper;
            personality = o.personality;
            record = o.record;
            rideAlong = o.rideAlong;
            legShots = o.legShots;
            handsOn = o.handsOn;
            boom = o.boom;
        }
        public WorldOpts(IWorldOpts o)
        {
            if (o == null) return;
            seed = o.seed;
            time = o.time;
            driverMode = o.driverMode;
            ragdoll = o.ragdoll;
            twists = o.twists;
            k9 = o.k9;
            k9Ask = o.k9Ask;
            equipment = o.equipment;
            site = o.site;
            siteDef = o.siteDef;
            patrol = o.patrol;
            freeRoam = o.freeRoam;
            act = o.act;
            horde = o.horde;
            bigJump = o.bigJump;
            inShift = o.inShift;
            briefed = o.briefed;
            mods = o.mods;
            storyVars = o.storyVars;
            heardOf = o.heardOf;
            temper = o.temper;
            personality = o.personality;
            record = o.record;
            rideAlong = o.rideAlong;
            legShots = o.legShots;
            handsOn = o.handsOn;
            boom = o.boom;
        }
        public object Copy() => new WorldOpts(this);
        public WorldOpts Assign(IHeardFromResult o)
        {
            if (o == null) return this;
            if (o.heardOf != null) heardOf = o.heardOf;
            return this;
        }
        double IShiftOptsOrWorldOpts.seed { get => seed; set => seed = value; }
        string IShiftOptsOrWorldOpts.time { get => time; set => time = value; }
        string IShiftOptsOrWorldOpts.driverMode { get => driverMode; set => driverMode = value; }
        RagdollStyle IShiftOptsOrWorldOpts.ragdoll { get => ragdoll; set => ragdoll = value; }
        object IShiftOptsOrWorldOpts.twists { get => twists; set => twists = value; }
        Equipment IShiftOptsOrWorldOpts.equipment { get => equipment; set => equipment = value; }
        bool? IShiftOptsOrWorldOpts.freeRoam { get => freeRoam; set => freeRoam = value; }
        List<string> IShiftOptsOrWorldOpts.mods { get => mods; set => mods = value; }
        HeardOf IHeardFromResult.heardOf { get => heardOf; set => heardOf = value; }
        double IWorldOpts.seed { get => seed; set => seed = value; }
        string IWorldOpts.time { get => time; set => time = value; }
        string IWorldOpts.driverMode { get => driverMode; set => driverMode = value; }
        RagdollStyle IWorldOpts.ragdoll { get => ragdoll; set => ragdoll = value; }
        object IWorldOpts.twists { get => twists; set => twists = value; }
        bool? IWorldOpts.k9 { get => k9; set => k9 = value; }
        bool? IWorldOpts.k9Ask { get => k9Ask; set => k9Ask = value; }
        Equipment IWorldOpts.equipment { get => equipment; set => equipment = value; }
        string IWorldOpts.site { get => site; set => site = value; }
        Site IWorldOpts.siteDef { get => siteDef; set => siteDef = value; }
        bool? IWorldOpts.patrol { get => patrol; set => patrol = value; }
        bool? IWorldOpts.freeRoam { get => freeRoam; set => freeRoam = value; }
        ActPick IWorldOpts.act { get => act; set => act = value; }
        bool? IWorldOpts.horde { get => horde; set => horde = value; }
        bool? IWorldOpts.bigJump { get => bigJump; set => bigJump = value; }
        bool? IWorldOpts.inShift { get => inShift; set => inShift = value; }
        bool? IWorldOpts.briefed { get => briefed; set => briefed = value; }
        List<string> IWorldOpts.mods { get => mods; set => mods = value; }
        Table<string> IWorldOpts.storyVars { get => storyVars; set => storyVars = value; }
        HeardOf IWorldOpts.heardOf { get => heardOf; set => heardOf = value; }
        string IWorldOpts.temper { get => temper; set => temper = value; }
        string IWorldOpts.personality { get => personality; set => personality = value; }
        string IWorldOpts.record { get => record; set => record = value; }
        bool? IWorldOpts.rideAlong { get => rideAlong; set => rideAlong = value; }
        bool? IWorldOpts.legShots { get => legShots; set => legShots = value; }
        bool? IWorldOpts.handsOn { get => handsOn; set => handsOn = value; }
        double? IWorldOpts.boom { get => boom; set => boom = value; }
    }
    [OneOf(typeof(WorldOpts))]
    public interface IWorldOpts : ICopy, IHeardFromResult
    {
        double seed { get; set; }
        string time { get; set; }
        string driverMode { get; set; }
        RagdollStyle ragdoll { get; set; }
        object twists { get; set; }
        bool? k9 { get; set; }
        bool? k9Ask { get; set; }
        Equipment equipment { get; set; }
        string site { get; set; }
        Site siteDef { get; set; }
        bool? patrol { get; set; }
        bool? freeRoam { get; set; }
        ActPick act { get; set; }
        bool? horde { get; set; }
        bool? bigJump { get; set; }
        bool? inShift { get; set; }
        bool? briefed { get; set; }
        List<string> mods { get; set; }
        Table<string> storyVars { get; set; }
        new HeardOf heardOf { get; set; }
        string temper { get; set; }
        string personality { get; set; }
        string record { get; set; }
        bool? rideAlong { get; set; }
        bool? legShots { get; set; }
        bool? handsOn { get; set; }
        double? boom { get; set; }
    }

    [OneOf(typeof(WorldOpts), typeof(ShiftOpts))]
    public interface IShiftOptsOrWorldOpts : ICopy, IWorldOpts, IHeardFromResult
    {
        new double seed { get; set; }
        new string time { get; set; }
        new string driverMode { get; set; }
        new RagdollStyle ragdoll { get; set; }
        new object twists { get; set; }
        new Equipment equipment { get; set; }
        new bool? freeRoam { get; set; }
        new List<string> mods { get; set; }
    }

    public sealed partial class Mood : ICopy, IJsonPersonalitiesPersonalitiesMood
    {
        public Mood() { }
        public Mood(Mood o)
        {
            if (o == null) return;
            fear = o.fear;
            anger = o.anger;
            panic = o.panic;
            deception = o.deception;
        }
        public object Copy() => new Mood(this);
        double IJsonPersonalitiesPersonalitiesMood.fear { get => fear; set => fear = value; }
        object IJsonPersonalitiesPersonalitiesMood.panic { get => panic; set => panic = (double)value; }
        object IJsonPersonalitiesPersonalitiesMood.anger { get => anger; set => anger = (double)value; }
        object IJsonPersonalitiesPersonalitiesMood.deception { get => deception; set => deception = (double)value; }
        public double? this[string k]
        {
            get
            {
                switch (k)
                {
                    case "fear": return fear;
                    case "anger": return anger;
                    case "panic": return panic;
                    case "deception": return deception;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "fear": fear = value.Value; break;
                    case "anger": anger = value.Value; break;
                    case "panic": panic = value.Value; break;
                    case "deception": deception = value.Value; break;
                    default: throw new Exception("no field " + k + " on Mood");
                }
            }
        }
    }

    public sealed partial class Procedure : ICopy
    {
        public Procedure() { }
        public Procedure(Procedure o)
        {
            if (o == null) return;
            explained = o.explained;
            askedWeapons = o.askedWeapons;
            searchedAt = o.searchedAt;
            deescalated = o.deescalated;
            aggression = o.aggression;
            emsCalled = o.emsCalled;
            backupCalled = o.backupCalled;
            lastAggroAt = o.lastAggroAt;
            aimAggroT = o.aimAggroT;
            lastOrder = o.lastOrder;
            lastOrderAt = o.lastOrderAt;
            orderStreak = o.orderStreak;
            said = o.said;
            asked = o.asked;
            followUps = o.followUps;
            followUntil = o.followUntil;
            licenseRun = o.licenseRun;
            sobrietyRun = o.sobrietyRun;
            sobrietyDone = o.sobrietyDone;
        }
        public object Copy() => new Procedure(this);
    }

    public sealed partial class ProcedureSaidEntry : ICopy
    {
        public ProcedureSaidEntry() { }
        public ProcedureSaidEntry(ProcedureSaidEntry o)
        {
            if (o == null) return;
            at = o.at;
            take = o.take;
            n = o.n;
        }
        public object Copy() => new ProcedureSaidEntry(this);
    }

    public sealed partial class ProcedureLicenseRun : ICopy
    {
        public ProcedureLicenseRun() { }
        public ProcedureLicenseRun(ProcedureLicenseRun o)
        {
            if (o == null) return;
            at = o.at;
            how = o.how;
        }
        public object Copy() => new ProcedureLicenseRun(this);
    }

    public sealed partial class ProcedureSobrietyRun : ICopy
    {
        public ProcedureSobrietyRun() { }
        public ProcedureSobrietyRun(ProcedureSobrietyRun o)
        {
            if (o == null) return;
            steps = o.steps;
            pass = o.pass;
        }
        public object Copy() => new ProcedureSobrietyRun(this);
    }

    public sealed partial class Officer : ICopy, ISeen, ICivilianOrDriverOrOfficer, IStandUpWas, IAny2, IDropPushIntoWallO, IOfficerOrWalker, IThingsO, IBodiesPerson, IStepRisingFindResultWho
    {
        public Officer() { }
        public Officer(Officer o)
        {
            if (o == null) return;
            muck = o.muck;
            fist = o.fist;
            jump = o.jump;
            carry = o.carry;
            disarmed = o.disarmed;
            name = o.name;
            pos = o.pos;
            vel = o.vel;
            yaw = o.yaw;
            pitch = o.pitch;
            crouch = o.crouch;
            hp = o.hp;
            alive = o.alive;
            weapon = o.weapon;
            ammo = o.ammo;
            mags = o.mags;
            taser = o.taser;
            taserSpares = o.taserSpares;
            pepper = o.pepper;
            aimBlend = o.aimBlend;
            recoil = o.recoil;
            nextShot = o.nextShot;
            reloadUntil = o.reloadUntil;
            reloadDoneAt = o.reloadDoneAt;
            taserDoneAt = o.taserDoneAt;
            fl = o.fl;
            cuffProg = o.cuffProg;
            taserLink = o.taserLink;
            deathT = o.deathT;
            lastFire = o.lastFire;
            lastInteract = o.lastInteract;
            kickReadyAt = o.kickReadyAt;
            autoCuff = o.autoCuff;
            lean = o.lean;
            seated = o.seated;
            perch = o.perch;
            ai = o.ai;
            brain = o.brain;
            strip = o.strip;
            hose = o.hose;
            ext = o.ext;
            down = o.down;
            revived = o.revived;
            away = o.away;
            longGun = o.longGun;
            refused = o.refused;
            wound = o.wound;
        }
        public object Copy() => new Officer(this);
        Vec3 ISeen.pos { get => pos; set => pos = value; }
        double ISeen.yaw { get => yaw; set => yaw = value; }
        double? ISeen.up { get => default; set => Js.NoField("Officer", "up"); }
        Vec3 ICivilianOrDriverOrOfficer.pos { get => pos; set => pos = value; }
        double ICivilianOrDriverOrOfficer.yaw { get => yaw; set => yaw = value; }
        double ICivilianOrDriverOrOfficer.hp { get => hp; set => hp = value; }
        Brain ICivilianOrDriverOrOfficer.brain { get => brain; set => brain = value; }
        Vec3 IStandUpWas.pos { get => pos; set => pos = value; }
        double IStandUpWas.yaw { get => yaw; set => yaw = value; }
        Vec3 IAny2.pos { get => pos; set => pos = value; }
        double IAny2.yaw { get => yaw; set => yaw = value; }
        Vec3 IDropPushIntoWallO.pos { get => pos; set => pos = value; }
        Vec3 IDropPushIntoWallO.vel { get => vel; set => vel = value; }
        Vec3 IOfficerOrWalker.pos { get => pos; set => pos = value; }
        double IOfficerOrWalker.yaw { get => yaw; set => yaw = value; }
        Brain IOfficerOrWalker.brain { get => brain; set => brain = value; }
        object IOfficerOrWalker.down { get => down; set => down = (OfficerDown2)value; }
        XZ IThingsO.pos { get => pos; set => pos = (Vec3)value; }
        Vec3 IBodiesPerson.pos { get => pos; set => pos = value; }
        double IBodiesPerson.yaw { get => yaw; set => yaw = value; }
        double? IBodiesPerson.up { get => default; set => Js.NoField("Officer", "up"); }
        object IBodiesPerson.pose { get => default; set => Js.NoField("Officer", "pose"); }
        XZ IStepRisingFindResultWho.pos { get => pos; set => pos = (Vec3)value; }
        double IStepRisingFindResultWho.yaw { get => yaw; set => yaw = value; }
        object IStepRisingFindResultWho.pose { get => default; set => Js.NoField("Officer", "pose"); }
    }

    [OneOf(typeof(Officer), typeof(Driver), typeof(Civilian))]
    public interface ICivilianOrDriverOrOfficer : ICopy, IAny2
    {
        new Vec3 pos { get; set; }
        new double yaw { get; set; }
        double hp { get; set; }
        Brain brain { get; set; }
    }

    [OneOf(typeof(Officer), typeof(Driver), typeof(Civilian), typeof(FireMan), typeof(Walker))]
    public interface IAny2 : ICopy
    {
        Vec3 pos { get; set; }
        double yaw { get; set; }
    }

    [OneOf(typeof(Officer), typeof(Walker))]
    public interface IOfficerOrWalker : ICopy, IAny2, IThingsO, IBodiesPerson, IStepRisingFindResultWho
    {
        new Vec3 pos { get; set; }
        new double yaw { get; set; }
        Brain brain { get; set; }
        object down { get; set; }
    }

    public sealed partial class OfficerCarry : ICopy
    {
        public OfficerCarry() { }
        public OfficerCarry(OfficerCarry o)
        {
            if (o == null) return;
            id = o.id;
            hits = o.hits;
        }
        public object Copy() => new OfficerCarry(this);
    }

    public sealed partial class OfficerDown2 : ICopy
    {
        public OfficerDown2() { }
        public OfficerDown2(OfficerDown2 o)
        {
            if (o == null) return;
            at = o.at;
            until = o.until;
            prog = o.prog;
            heldAt = o.heldAt;
            tased = o.tased;
            winded = o.winded;
        }
        public object Copy() => new OfficerDown2(this);
    }

    public sealed partial class OfficerRefused : ICopy
    {
        public OfficerRefused() { }
        public OfficerRefused(OfficerRefused o)
        {
            if (o == null) return;
            t = o.t;
            why = o.why;
        }
        public object Copy() => new OfficerRefused(this);
    }

    public sealed partial class Driver : ICopy, ICivilianOrDriver, IPerson, IPlaced, ICivilianOrDriverOrOfficer, ISwayToP, ICivilianOrDriverOrOther, IZappedD, ISeatHeadingD, ICivilianOrDriverOrWalker, IAny, IAny2, IAlightP
    {
        public Driver() { }
        public Driver(Driver o)
        {
            if (o == null) return;
            stage = o.stage;
            reaction = o.reaction;
            shooter = o.shooter;
            reachGun = o.reachGun;
            dashTo = o.dashTo;
            runTo = o.runTo;
            hide = o.hide;
            trail = o.trail;
            unseen = o.unseen;
            fist = o.fist;
            fight = o.fight;
            extra = o.extra;
            windup = o.windup;
            windupDone = o.windupDone;
            toldAt = o.toldAt;
            firedAt = o.firedAt;
            state = o.state;
            t = o.t;
            pos = o.pos;
            yaw = o.yaw;
            hp = o.hp;
            intent = o.intent;
            compliance = o.compliance;
            lastCmd = o.lastCmd;
            cmdCount = o.cmdCount;
            beatAt = o.beatAt;
            beatDone = o.beatDone;
            beatExt = o.beatExt;
            lastBeatCompliance = o.lastBeatCompliance;
            gunOut = o.gunOut;
            big = o.big;
            burst = o.burst;
            knifeOut = o.knifeOut;
            phoneOut = o.phoneOut;
            fireCd = o.fireCd;
            path = o.path;
            pathAt = o.pathAt;
            firstShot = o.firstShot;
            wounded = o.wounded;
            legHits = o.legHits;
            pantsDown = o.pantsDown;
            wounds = o.wounds;
            lost = o.lost;
            bleed = o.bleed;
            dripAt = o.dripAt;
            drips = o.drips;
            bleedClock = o.bleedClock;
            staggerUntil = o.staggerUntil;
            fledOnce = o.fledOnce;
            legDrop = o.legDrop;
            boltFrom = o.boltFrom;
            forgot = o.forgot;
            metOne = o.metOne;
            wayOut = o.wayOut;
            wayOutKnown = o.wayOutKnown;
            escaped = o.escaped;
            pulled = o.pulled;
            loaded = o.loaded;
            speakAt = o.speakAt;
            exitAt = o.exitAt;
            aided = o.aided;
            runPhase = o.runPhase;
            stride = o.stride;
            sway = o.sway;
            sore = o.sore;
            flinch = o.flinch;
            deadLogged = o.deadLogged;
            bledOut = o.bledOut;
            pose = o.pose;
            blend = o.blend;
            doorAngle = o.doorAngle;
            ragdoll = o.ragdoll;
            ragdolled = o.ragdolled;
            rise = o.rise;
            grab = o.grab;
            tasedCount = o.tasedCount;
            screamAt = o.screamAt;
            zapped = o.zapped;
            floored = o.floored;
            inCuffs = o.inCuffs;
            fallOut = o.fallOut;
            settledLogged = o.settledLogged;
            prevPose = o.prevPose;
            prevPos = o.prevPos;
            prevYaw = o.prevYaw;
            mood = o.mood;
            stayKneel = o.stayKneel;
            facingAway = o.facingAway;
            walkBack = o.walkBack;
            story = o.story;
            askedQ = o.askedQ;
            followQ = o.followQ;
            followQUntil = o.followQUntil;
            personality = o.personality;
            tell = o.tell;
            pending = o.pending;
            handsBehind = o.handsBehind;
            givesUp = o.givesUp;
            onFeet = o.onFeet;
            waistGun = o.waistGun;
            drawAt = o.drawAt;
            surrenderAt = o.surrenderAt;
            stallOuts = o.stallOuts;
            jumpMode = o.jumpMode;
            jumpDelay = o.jumpDelay;
            atWindowAt = o.atWindowAt;
            liedAboutCar = o.liedAboutCar;
            slump = o.slump;
            reviveAt = o.reviveAt;
            brawl = o.brawl;
            brawlSeenAt = o.brawlSeenAt;
            punchT = o.punchT;
            temper = o.temper;
            brain = o.brain;
        }
        public object Copy() => new Driver(this);
        IStageBody ICivilianOrDriver.stage { get => stage; set => stage = value; }
        string ICivilianOrDriver.state { get => state; set => state = value; }
        double ICivilianOrDriver.t { get => t; set => t = value; }
        Vec3 ICivilianOrDriver.pos { get => pos; set => pos = value; }
        double ICivilianOrDriver.yaw { get => yaw; set => yaw = value; }
        double ICivilianOrDriver.hp { get => hp; set => hp = value; }
        bool ICivilianOrDriver.phoneOut { get => phoneOut; set => phoneOut = value; }
        List<Vec3> ICivilianOrDriver.path { get => path; set => path = value; }
        double ICivilianOrDriver.speakAt { get => speakAt; set => speakAt = value; }
        double ICivilianOrDriver.runPhase { get => runPhase; set => runPhase = value; }
        Stride ICivilianOrDriver.stride { get => stride; set => stride = value; }
        double? ICivilianOrDriver.sway { get => sway; set => sway = value; }
        string ICivilianOrDriver.sore { get => sore; set => sore = value; }
        List<double> ICivilianOrDriver.pose { get => pose; set => pose = value; }
        List<double> ICivilianOrDriver.blend { get => blend; set => blend = value; }
        Brain ICivilianOrDriver.brain { get => brain; set => brain = value; }
        Mood IPerson.mood { get => mood; set => mood = value; }
        IExpressionCue IPerson.reaction { get => reaction; set => reaction = value; }
        Brain IPerson.brain { get => brain; set => brain = value; }
        Vec3 IPlaced.pos { get => pos; set => pos = value; }
        double IPlaced.yaw { get => yaw; set => yaw = value; }
        List<Vec3> IPlaced.path { get => path; set => path = value; }
        IPlacedStage IPlaced.stage { get => (IPlacedStage)stage; set => stage = (IStageBody)value; }
        Vec3 ICivilianOrDriverOrOfficer.pos { get => pos; set => pos = value; }
        double ICivilianOrDriverOrOfficer.yaw { get => yaw; set => yaw = value; }
        double ICivilianOrDriverOrOfficer.hp { get => hp; set => hp = value; }
        Brain ICivilianOrDriverOrOfficer.brain { get => brain; set => brain = value; }
        double? ISwayToP.sway { get => sway; set => sway = value; }
        Vec3 ICivilianOrDriverOrOther.pos { get => pos; set => pos = value; }
        Tased IZappedD.zapped { get => zapped; set => zapped = value; }
        bool? ISeatHeadingD.loaded { get => loaded; set => loaded = value; }
        Vec3 ICivilianOrDriverOrWalker.pos { get => pos; set => pos = value; }
        double ICivilianOrDriverOrWalker.yaw { get => yaw; set => yaw = value; }
        object ICivilianOrDriverOrWalker.pose { get => pose; set => pose = Js.ListOf<double>(value); }
        Brain ICivilianOrDriverOrWalker.brain { get => brain; set => brain = value; }
        Vec3 IAny.pos { get => pos; set => pos = value; }
        double IAny.yaw { get => yaw; set => yaw = value; }
        Vec3 IAny2.pos { get => pos; set => pos = value; }
        double IAny2.yaw { get => yaw; set => yaw = value; }
        IAlightPStage IAlightP.stage { get => (IAlightPStage)stage; set => stage = (IStageBody)value; }
    }

    [OneOf(typeof(Person), typeof(Driver), typeof(Civilian))]
    public interface ICivilianOrDriver : ICopy
    {
        IStageBody stage { get; set; }
        string state { get; set; }
        double t { get; set; }
        Vec3 pos { get; set; }
        double yaw { get; set; }
        double hp { get; set; }
        bool phoneOut { get; set; }
        List<Vec3> path { get; set; }
        double speakAt { get; set; }
        double runPhase { get; set; }
        Stride stride { get; set; }
        double? sway { get; set; }
        string sore { get; set; }
        List<double> pose { get; set; }
        List<double> blend { get; set; }
        Brain brain { get; set; }
    }

    [OneOf(typeof(Driver), typeof(Civilian), typeof(Other))]
    public interface ICivilianOrDriverOrOther : ICopy
    {
        Vec3 pos { get; set; }
    }

    [OneOf(typeof(Driver), typeof(Civilian), typeof(Walker))]
    public interface ICivilianOrDriverOrWalker : ICopy, IAny, IAny2
    {
        new Vec3 pos { get; set; }
        new double yaw { get; set; }
        object pose { get; set; }
        Brain brain { get; set; }
    }

    [OneOf(typeof(Driver), typeof(Civilian), typeof(FireMan), typeof(Walker))]
    public interface IAny : ICopy, IAny2
    {
        new Vec3 pos { get; set; }
        new double yaw { get; set; }
    }

    public sealed partial class DriverExtra : ICopy
    {
        public DriverExtra() { }
        public DriverExtra(DriverExtra o)
        {
            if (o == null) return;
            label = o.label;
            unarmed = o.unarmed;
            fleeTo = o.fleeTo;
            style = o.style;
            gun = o.gun;
        }
        public object Copy() => new DriverExtra(this);
    }

    public sealed partial class DriverBurst : ICopy
    {
        public DriverBurst() { }
        public DriverBurst(DriverBurst o)
        {
            if (o == null) return;
            left = o.left;
            at = o.at;
        }
        public object Copy() => new DriverBurst(this);
    }

    public sealed partial class Civilian : ICopy, ICivilianOrDriver, IPlaced, ICivilianOrDriverOrOfficer, ISwayToP, IShotAtWheelWho, ICivilianOrDriverOrOther, ICivilianOrDriverOrWalker, IAny, IAny2, ICivilianOrFireManOrWalker, ICivilianOrWalker, IAlightP, IWho, IBodiesPerson, IStepRisingFindResultWho
    {
        public Civilian() { }
        public Civilian(Civilian o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            behavior = o.behavior;
            state = o.state;
            t = o.t;
            pos = o.pos;
            yaw = o.yaw;
            hp = o.hp;
            pose = o.pose;
            blend = o.blend;
            path = o.path;
            goal = o.goal;
            left = o.left;
            leaving = o.leaving;
            told = o.told;
            scared = o.scared;
            sent = o.sent;
            phoneOut = o.phoneOut;
            speakAt = o.speakAt;
            runPhase = o.runPhase;
            stride = o.stride;
            sway = o.sway;
            sore = o.sore;
            stagger = o.stagger;
            fighter = o.fighter;
            brain = o.brain;
            react = o.react;
            stage = o.stage;
        }
        public object Copy() => new Civilian(this);
        IStageBody ICivilianOrDriver.stage { get => stage; set => stage = value; }
        string ICivilianOrDriver.state { get => state; set => state = value; }
        double ICivilianOrDriver.t { get => t; set => t = value; }
        Vec3 ICivilianOrDriver.pos { get => pos; set => pos = value; }
        double ICivilianOrDriver.yaw { get => yaw; set => yaw = value; }
        double ICivilianOrDriver.hp { get => hp; set => hp = value; }
        bool ICivilianOrDriver.phoneOut { get => phoneOut; set => phoneOut = value; }
        List<Vec3> ICivilianOrDriver.path { get => path; set => path = value; }
        double ICivilianOrDriver.speakAt { get => speakAt; set => speakAt = value; }
        double ICivilianOrDriver.runPhase { get => runPhase; set => runPhase = value; }
        Stride ICivilianOrDriver.stride { get => stride; set => stride = value; }
        double? ICivilianOrDriver.sway { get => sway; set => sway = value; }
        string ICivilianOrDriver.sore { get => sore; set => sore = value; }
        List<double> ICivilianOrDriver.pose { get => pose; set => pose = value; }
        List<double> ICivilianOrDriver.blend { get => blend; set => blend = value; }
        Brain ICivilianOrDriver.brain { get => brain; set => brain = value; }
        Vec3 IPlaced.pos { get => pos; set => pos = value; }
        double IPlaced.yaw { get => yaw; set => yaw = value; }
        List<Vec3> IPlaced.path { get => path; set => path = value; }
        IPlacedStage IPlaced.stage { get => (IPlacedStage)stage; set => stage = (IStageBody)value; }
        Vec3 ICivilianOrDriverOrOfficer.pos { get => pos; set => pos = value; }
        double ICivilianOrDriverOrOfficer.yaw { get => yaw; set => yaw = value; }
        double ICivilianOrDriverOrOfficer.hp { get => hp; set => hp = value; }
        Brain ICivilianOrDriverOrOfficer.brain { get => brain; set => brain = value; }
        double? ISwayToP.sway { get => sway; set => sway = value; }
        string IShotAtWheelWho.id { get => id; set => id = value; }
        Vec3 IShotAtWheelWho.pos { get => pos; set => pos = value; }
        Vec3 ICivilianOrDriverOrOther.pos { get => pos; set => pos = value; }
        Vec3 ICivilianOrDriverOrWalker.pos { get => pos; set => pos = value; }
        double ICivilianOrDriverOrWalker.yaw { get => yaw; set => yaw = value; }
        object ICivilianOrDriverOrWalker.pose { get => pose; set => pose = Js.ListOf<double>(value); }
        Brain ICivilianOrDriverOrWalker.brain { get => brain; set => brain = value; }
        Vec3 IAny.pos { get => pos; set => pos = value; }
        double IAny.yaw { get => yaw; set => yaw = value; }
        Vec3 IAny2.pos { get => pos; set => pos = value; }
        double IAny2.yaw { get => yaw; set => yaw = value; }
        Vec3 ICivilianOrFireManOrWalker.pos { get => pos; set => pos = value; }
        double ICivilianOrFireManOrWalker.yaw { get => yaw; set => yaw = value; }
        Vec3 ICivilianOrWalker.pos { get => pos; set => pos = value; }
        double ICivilianOrWalker.yaw { get => yaw; set => yaw = value; }
        object ICivilianOrWalker.pose { get => pose; set => pose = Js.ListOf<double>(value); }
        Brain ICivilianOrWalker.brain { get => brain; set => brain = value; }
        Reaction ICivilianOrWalker.react { get => react; set => react = value; }
        IAlightPStage IAlightP.stage { get => (IAlightPStage)stage; set => stage = (IStageBody)value; }
        Vec3 IWho.pos { get => pos; set => pos = value; }
        double IWho.yaw { get => yaw; set => yaw = value; }
        Vec3 IBodiesPerson.pos { get => pos; set => pos = value; }
        double IBodiesPerson.yaw { get => yaw; set => yaw = value; }
        double? IBodiesPerson.up { get => default; set => Js.NoField("Civilian", "up"); }
        object IBodiesPerson.pose { get => pose; set => pose = Js.ListOf<double>(value); }
        XZ IStepRisingFindResultWho.pos { get => pos; set => pos = (Vec3)value; }
        double IStepRisingFindResultWho.yaw { get => yaw; set => yaw = value; }
        object IStepRisingFindResultWho.pose { get => pose; set => pose = Js.ListOf<double>(value); }
    }

    [OneOf(typeof(Civilian), typeof(FireMan), typeof(Walker))]
    public interface ICivilianOrFireManOrWalker : ICopy, IAny, IAny2, IWho, IBodiesPerson, IStepRisingFindResultWho
    {
        new Vec3 pos { get; set; }
        new double yaw { get; set; }
    }

    [OneOf(typeof(Civilian), typeof(Walker))]
    public interface ICivilianOrWalker : ICopy, ICivilianOrDriverOrWalker, IAny, IAny2, ICivilianOrFireManOrWalker, IWho, IBodiesPerson, IStepRisingFindResultWho
    {
        new Vec3 pos { get; set; }
        new double yaw { get; set; }
        new object pose { get; set; }
        new Brain brain { get; set; }
        Reaction react { get; set; }
    }

    public sealed partial class CivilianLeaving : ICopy
    {
        public CivilianLeaving() { }
        public CivilianLeaving(CivilianLeaving o)
        {
            if (o == null) return;
            best = o.best;
            at = o.at;
        }
        public object Copy() => new CivilianLeaving(this);
    }

    public sealed partial class GroundGun : ICopy
    {
        public GroundGun() { }
        public GroundGun(GroundGun o)
        {
            if (o == null) return;
            visible = o.visible;
            pos = o.pos;
            ry = o.ry;
            item = o.item;
            big = o.big;
        }
        public object Copy() => new GroundGun(this);
        public GroundGun Assign(IBig o)
        {
            if (o == null) return this;
            if (o.big != null) big = o.big;
            return this;
        }
    }

    public sealed partial class Mission : ICopy
    {
        public Mission() { }
        public Mission(Mission o)
        {
            if (o == null) return;
            ended = o.ended;
            endAt = o.endAt;
            firstForce = o.firstForce;
            cmdTotal = o.cmdTotal;
            cmdReadyAt = o.cmdReadyAt;
            dispatchIdx = o.dispatchIdx;
            endReason = o.endReason;
            objectives = o.objectives;
            triggersFired = o.triggersFired;
            flags = o.flags;
            due = o.due;
            finalized = o.finalized;
            nudge = o.nudge;
            closing = o.closing;
            shots = o.shots;
            refused = o.refused;
            tut = o.tut;
        }
        public object Copy() => new Mission(this);
    }

    public sealed partial class MissionFirstForce : ICopy
    {
        public MissionFirstForce() { }
        public MissionFirstForce(MissionFirstForce o)
        {
            if (o == null) return;
            t = o.t;
            kind = o.kind;
            afterCmd = o.afterCmd;
        }
        public object Copy() => new MissionFirstForce(this);
    }

    public sealed partial class MissionDue : ICopy
    {
        public MissionDue() { }
        public MissionDue(MissionDue o)
        {
            if (o == null) return;
            flag = o.flag;
            at = o.at;
        }
        public object Copy() => new MissionDue(this);
    }

    public sealed partial class MissionNudge : ICopy
    {
        public MissionNudge() { }
        public MissionNudge(MissionNudge o)
        {
            if (o == null) return;
            since = o.since;
            level = o.level;
            seen = o.seen;
        }
        public object Copy() => new MissionNudge(this);
    }

    public sealed partial class MissionTut : ICopy
    {
        public MissionTut() { }
        public MissionTut(MissionTut o)
        {
            if (o == null) return;
            step = o.step;
            at = o.at;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
        }
        public object Copy() => new MissionTut(this);
    }

    public sealed partial class TypesFrame : ICopy
    {
        public TypesFrame() { }
        public TypesFrame(TypesFrame o)
        {
            if (o == null) return;
            atShot = o.atShot;
            t = o.t;
            officer = o.officer;
            cars = o.cars;
            glass = o.glass;
            strips = o.strips;
            fleet = o.fleet;
            crashes = o.crashes;
            roadwork = o.roadwork;
            mess = o.mess;
            ram = o.ram;
            reels = o.reels;
            limps = o.limps;
            arms = o.arms;
            walkers = o.walkers;
            driver = o.driver;
            groundGun = o.groundGun;
            doors = o.doors;
            wedged = o.wedged;
            lifted = o.lifted;
            others = o.others;
            civilians = o.civilians;
            pieces = o.pieces;
            litter = o.litter;
            extras = o.extras;
            acting = o.acting;
            k9 = o.k9;
            critters = o.critters;
            swarm = o.swarm;
            fpv = o.fpv;
            ems = o.ems;
            fires = o.fires;
            fireWays = o.fireWays;
            fireLines = o.fireLines;
            fireCrew = o.fireCrew;
        }
        public object Copy() => new TypesFrame(this);
        public TypesFrame Assign(ReelFrameResult o)
        {
            if (o == null) return this;
            if (o.reels != null) reels = o.reels;
            if (o.limps != null) limps = o.limps;
            if (o.arms != null) arms = o.arms;
            return this;
        }
    }

    public sealed partial class FrameAtShot : ICopy
    {
        public FrameAtShot() { }
        public FrameAtShot(FrameAtShot o)
        {
            if (o == null) return;
            si = o.si;
            driver = o.driver;
            groundGun = o.groundGun;
        }
        public object Copy() => new FrameAtShot(this);
    }

    public sealed partial class FrameCars : ICopy
    {
        public FrameCars() { }
        public FrameCars(FrameCars o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            lights = o.lights;
            siren = o.siren;
            speed = o.speed;
            police = o.police;
            color = o.color;
            ambulance = o.ambulance;
            engine = o.engine;
            flats = o.flats;
            wear = o.wear;
            dents = o.dents;
            drift = o.drift;
            hand = o.hand;
            blink = o.blink;
            mud = o.mud;
            pit = o.pit;
            glass = o.glass;
            stopped = o.stopped;
            window = o.window;
            hirail = o.hirail;
            suv = o.suv;
            rear = o.rear;
            leaves = o.leaves;
            wreck = o.wreck;
            trunkAt = o.trunkAt;
            strips = o.strips;
        }
        public object Copy() => new FrameCars(this);
    }

    public sealed partial class FrameStrips : ICopy
    {
        public FrameStrips() { }
        public FrameStrips(FrameStrips o)
        {
            if (o == null) return;
            a = o.a;
            b = o.b;
        }
        public object Copy() => new FrameStrips(this);
    }

    public sealed partial class FrameCrashes : ICopy
    {
        public FrameCrashes() { }
        public FrameCrashes(FrameCrashes o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            age = o.age;
        }
        public object Copy() => new FrameCrashes(this);
    }

    public sealed partial class FrameRam : ICopy
    {
        public FrameRam() { }
        public FrameRam(FrameRam o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            age = o.age;
            car = o.car;
        }
        public object Copy() => new FrameRam(this);
    }

    public sealed partial class FrameWalkers : ICopy, ISeen, IListAll, IWho2
    {
        public FrameWalkers() { }
        public FrameWalkers(FrameWalkers o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            phase = o.phase;
            down = o.down;
            pose = o.pose;
            cuffs = o.cuffs;
            job = o.job;
            ride = o.ride;
            who = o.who;
            up = o.up;
            body = o.body;
        }
        public object Copy() => new FrameWalkers(this);
        public FrameWalkers Assign(BodyFrameResult o)
        {
            if (o == null) return this;
            if (o.body != null) body = o.body;
            return this;
        }
        Vec3 ISeen.pos { get => pos; set => pos = value; }
        double ISeen.yaw { get => yaw; set => yaw = value; }
        double? ISeen.up { get => up; set => up = value; }
        List<double> IListAll.body { get => body; set => body = value; }
        List<double> IListAll.ragdoll { get => default; set => Js.NoField("FrameWalkers", "ragdoll"); }
        Vec3 IWho2.pos { get => pos; set => pos = value; }
        List<double> IWho2.body { get => body; set => body = value; }
        List<double> IWho2.ragdoll { get => default; set => Js.NoField("FrameWalkers", "ragdoll"); }
    }

    public sealed partial class BodyListening : ICopy
    {
        public BodyListening() { }
        public BodyListening(BodyListening o)
        {
            if (o == null) return;
            since = o.since;
            officer = o.officer;
        }
        public object Copy() => new BodyListening(this);
    }

    public sealed partial class FrameLifted : ICopy
    {
        public FrameLifted() { }
        public FrameLifted(FrameLifted o)
        {
            if (o == null) return;
            i = o.i;
            this.k = o.k;
            side = o.side;
        }
        public object Copy() => new FrameLifted(this);
    }

    public sealed partial class FrameK9 : ICopy
    {
        public FrameK9() { }
        public FrameK9(FrameK9 o)
        {
            if (o == null) return;
            dog = o.dog;
            handler = o.handler;
        }
        public object Copy() => new FrameK9(this);
    }

    public sealed partial class FrameK9Dog : ICopy
    {
        public FrameK9Dog() { }
        public FrameK9Dog(FrameK9Dog o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            mode = o.mode;
            item = o.item;
            up = o.up;
        }
        public object Copy() => new FrameK9Dog(this);
    }

    public sealed partial class FrameK9Handler : ICopy, ISeen, IListAll
    {
        public FrameK9Handler() { }
        public FrameK9Handler(FrameK9Handler o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            down = o.down;
            body = o.body;
            item = o.item;
            pose = o.pose;
        }
        public object Copy() => new FrameK9Handler(this);
        public FrameK9Handler Assign(BodyFrameResult o)
        {
            if (o == null) return this;
            if (o.body != null) body = o.body;
            return this;
        }
        Vec3 ISeen.pos { get => pos; set => pos = value; }
        double ISeen.yaw { get => yaw; set => yaw = value; }
        double? ISeen.up { get => default; set => Js.NoField("FrameK9Handler", "up"); }
        List<double> IListAll.body { get => body; set => body = value; }
        List<double> IListAll.ragdoll { get => default; set => Js.NoField("FrameK9Handler", "ragdoll"); }
    }

    public sealed partial class FrameCritters : ICopy
    {
        public FrameCritters() { }
        public FrameCritters(FrameCritters o)
        {
            if (o == null) return;
            up = o.up;
            dead = o.dead;
        }
        public object Copy() => new FrameCritters(this);
    }

    public sealed partial class FrameEms : ICopy
    {
        public FrameEms() { }
        public FrameEms(FrameEms o)
        {
            if (o == null) return;
            medics = o.medics;
            gurney = o.gurney;
            kit = o.kit;
            on = o.on;
            covered = o.covered;
        }
        public object Copy() => new FrameEms(this);
    }

    public sealed partial class FrameEmsMedics : ICopy, ISeen, IListAll, IWho2
    {
        public FrameEmsMedics() { }
        public FrameEmsMedics(FrameEmsMedics o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            pose = o.pose;
            i = o.i;
            item = o.item;
            up = o.up;
            down = o.down;
            body = o.body;
        }
        public object Copy() => new FrameEmsMedics(this);
        public FrameEmsMedics Assign(BodyFrameResult o)
        {
            if (o == null) return this;
            if (o.body != null) body = o.body;
            return this;
        }
        Vec3 ISeen.pos { get => pos; set => pos = value; }
        double ISeen.yaw { get => yaw; set => yaw = value; }
        double? ISeen.up { get => up; set => up = value; }
        List<double> IListAll.body { get => body; set => body = value; }
        List<double> IListAll.ragdoll { get => default; set => Js.NoField("FrameEmsMedics", "ragdoll"); }
        Vec3 IWho2.pos { get => pos; set => pos = value; }
        List<double> IWho2.body { get => body; set => body = value; }
        List<double> IWho2.ragdoll { get => default; set => Js.NoField("FrameEmsMedics", "ragdoll"); }
    }

    public sealed partial class FrameEmsGurney : ICopy, ISeen
    {
        public FrameEmsGurney() { }
        public FrameEmsGurney(FrameEmsGurney o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            up = o.up;
            tilt = o.tilt;
            deck = o.deck;
            load = o.load;
        }
        public object Copy() => new FrameEmsGurney(this);
        Vec3 ISeen.pos { get => pos; set => pos = value; }
        double ISeen.yaw { get => yaw; set => yaw = value; }
        double? ISeen.up { get => up; set => up = value; }
    }

    public sealed partial class FrameEmsKit : ICopy
    {
        public FrameEmsKit() { }
        public FrameEmsKit(FrameEmsKit o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            defib = o.defib;
        }
        public object Copy() => new FrameEmsKit(this);
    }

    public sealed partial class FrameEmsOn : ICopy
    {
        public FrameEmsOn() { }
        public FrameEmsOn(FrameEmsOn o)
        {
            if (o == null) return;
            id = o.id;
            mask = o.mask;
            pads = o.pads;
            bandage = o.bandage;
        }
        public object Copy() => new FrameEmsOn(this);
    }

    public sealed partial class FrameFires : ICopy
    {
        public FrameFires() { }
        public FrameFires(FrameFires o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            size = o.size;
            heat = o.heat;
            steam = o.steam;
            age = o.age;
            @out = o.@out;
            own = o.own;
        }
        public object Copy() => new FrameFires(this);
    }

    public sealed partial class FrameFireCrew : ICopy
    {
        public FrameFireCrew() { }
        public FrameFireCrew(FrameFireCrew o)
        {
            if (o == null) return;
            crew = o.crew;
            men = o.men;
            jets = o.jets;
            held = o.held;
        }
        public object Copy() => new FrameFireCrew(this);
        public FrameFireCrew Assign(HoseFrameResult o)
        {
            if (o == null) return this;
            if (o.held != null) held = o.held;
            return this;
        }
    }

    public sealed partial class FrameFireCrewMen : ICopy
    {
        public FrameFireCrewMen() { }
        public FrameFireCrewMen(FrameFireCrewMen o)
        {
            if (o == null) return;
            i = o.i;
            x = o.x;
            z = o.z;
            yaw = o.yaw;
            act = o.act;
            @for = o.@for;
            ride = o.ride;
            y = o.y;
            body = o.body;
        }
        public object Copy() => new FrameFireCrewMen(this);
        public FrameFireCrewMen Assign(BodyFrameResult o)
        {
            if (o == null) return this;
            if (o.body != null) body = o.body;
            return this;
        }
    }

    public sealed partial class Vehicle : ICopy, ISomebody, ISeen, ISceneCastIncCivilians, ICarSolidCar, IStandUpWas, IGapCar, IShape24, IThingsO
    {
        public Vehicle() { }
        public Vehicle(Vehicle o)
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
            guns = o.guns;
            rail = o.rail;
            route = o.route;
            window = o.window;
            windowTo = o.windowTo;
            by = o.by;
            hirail = o.hirail;
            half = o.half;
        }
        public Vehicle(Shape19 o)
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
        public object Copy() => new Vehicle(this);
        XZ ISomebody.pos { get => pos; set => pos = (Vec3)value; }
        double ISomebody.yaw { get => yaw; set => yaw = value; }
        Vec3 ISeen.pos { get => pos; set => pos = value; }
        double ISeen.yaw { get => yaw; set => yaw = value; }
        double? ISeen.up { get => default; set => Js.NoField("Vehicle", "up"); }
        string ISceneCastIncCivilians.id { get => id; set => id = value; }
        XZ ICarSolidCar.half { get => half; set => half = value; }
        bool? ICarSolidCar.suv { get => suv; set => suv = value; }
        bool? ICarSolidCar.ambulance { get => ambulance; set => ambulance = value; }
        bool? ICarSolidCar.engine { get => engine; set => engine = value; }
        Vec3 ICarSolidCar.pos { get => pos; set => pos = value; }
        double ICarSolidCar.yaw { get => yaw; set => yaw = value; }
        double ICarSolidCar.speed { get => speed; set => speed = value; }
        Vec3 IStandUpWas.pos { get => pos; set => pos = value; }
        double IStandUpWas.yaw { get => yaw; set => yaw = value; }
        XZ IGapCar.half { get => half; set => half = value; }
        Vec3 IGapCar.pos { get => pos; set => pos = value; }
        double IGapCar.yaw { get => yaw; set => yaw = value; }
        string IShape24.id { get => id; set => id = value; }
        Vec3 IShape24.pos { get => pos; set => pos = value; }
        double IShape24.yaw { get => yaw; set => yaw = value; }
        bool IShape24.lights { get => lights; set => lights = value; }
        bool IShape24.siren { get => siren; set => siren = value; }
        double IShape24.speed { get => speed; set => speed = value; }
        bool IShape24.police { get => police; set => police = value; }
        double? IShape24.color { get => color; set => color = value; }
        bool? IShape24.ambulance { get => ambulance; set => ambulance = value; }
        bool? IShape24.engine { get => engine; set => engine = value; }
        double? IShape24.flats { get => flats; set => flats = value; }
        double? IShape24.wear { get => wear; set => wear = value; }
        List<VehicleDents> IShape24.dents { get => dents; set => dents = value; }
        double? IShape24.drift { get => drift; set => drift = value; }
        bool? IShape24.hand { get => default; set => Js.NoField("Vehicle", "hand"); }
        double? IShape24.blink { get => blink; set => blink = value; }
        bool? IShape24.mud { get => mud; set => mud = value; }
        double? IShape24.pit { get => default; set => Js.NoField("Vehicle", "pit"); }
        double? IShape24.glass { get => glass; set => glass = value; }
        bool? IShape24.stopped { get => default; set => Js.NoField("Vehicle", "stopped"); }
        double? IShape24.window { get => window; set => window = value; }
        bool? IShape24.hirail { get => hirail; set => hirail = value; }
        bool? IShape24.suv { get => suv; set => suv = value; }
        double? IShape24.rear { get => rear; set => rear = value; }
        List<double> IShape24.leaves { get => leaves; set => leaves = value; }
        double? IShape24.wreck { get => wreck; set => wreck = value; }
        double? IShape24.trunkAt { get => trunkAt; set => trunkAt = value; }
        double? IShape24.strips { get => strips; set => strips = value; }
        XZ IThingsO.pos { get => pos; set => pos = (Vec3)value; }
    }

    public sealed partial class VehicleInput : ICopy
    {
        public VehicleInput() { }
        public VehicleInput(VehicleInput o)
        {
            if (o == null) return;
            throttle = o.throttle;
            steer = o.steer;
            handbrake = o.handbrake;
        }
        public object Copy() => new VehicleInput(this);
    }

    public sealed partial class VehicleFuse : ICopy
    {
        public VehicleFuse() { }
        public VehicleFuse(VehicleFuse o)
        {
            if (o == null) return;
            at = o.at;
            from = o.from;
            call = o.call;
            patient = o.patient;
            say = o.say;
            end = o.end;
        }
        public object Copy() => new VehicleFuse(this);
    }

    public sealed partial class VehiclePit : ICopy
    {
        public VehiclePit() { }
        public VehiclePit(VehiclePit o)
        {
            if (o == null) return;
            end = o.end;
            deep = o.deep;
            pull = o.pull;
            @out = o.@out;
        }
        public object Copy() => new VehiclePit(this);
    }

    public sealed partial class VehicleDents : ICopy
    {
        public VehicleDents() { }
        public VehicleDents(VehicleDents o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            deep = o.deep;
        }
        public object Copy() => new VehicleDents(this);
    }

    public sealed partial class Pursuit : ICopy
    {
        public Pursuit() { }
        public Pursuit(Pursuit o)
        {
            if (o == null) return;
            point = o.point;
            seed = o.seed;
            startedAt = o.startedAt;
            hitAt = o.hitAt;
            enterAt = o.enterAt;
            phase = o.phase;
            what = o.what;
            color = o.color;
            units = o.units;
            style = o.style;
            said = o.said;
            cues = o.cues;
            leg = o.leg;
            stop = o.stop;
            outcome = o.outcome;
            endedAt = o.endedAt;
            crash = o.crash;
            crashed = o.crashed;
            ram = o.ram;
            overAt = o.overAt;
        }
        public object Copy() => new Pursuit(this);
    }

    public sealed partial class PursuitStop : ICopy
    {
        public PursuitStop() { }
        public PursuitStop(PursuitStop o)
        {
            if (o == null) return;
            at = o.at;
            cars = o.cars;
        }
        public object Copy() => new PursuitStop(this);
    }

    public sealed partial class PursuitStopCars : ICopy
    {
        public PursuitStopCars() { }
        public PursuitStopCars(PursuitStopCars o)
        {
            if (o == null) return;
            s0 = o.s0;
            v0 = o.v0;
            a = o.a;
        }
        public object Copy() => new PursuitStopCars(this);
    }

    public sealed partial class PursuitRam : ICopy
    {
        public PursuitRam() { }
        public PursuitRam(PursuitRam o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            t = o.t;
            into = o.into;
        }
        public object Copy() => new PursuitRam(this);
    }

    public sealed partial class Strip : ICopy
    {
        public Strip() { }
        public Strip(Strip o)
        {
            if (o == null) return;
            a = o.a;
            b = o.b;
            by = o.by;
            t = o.t;
        }
        public object Copy() => new Strip(this);
    }

    public sealed partial class TrafficAi : ICopy
    {
        public TrafficAi() { }
        public TrafficAi(TrafficAi o)
        {
            if (o == null) return;
            route = o.route;
            next = o.next;
            mode = o.mode;
            violator = o.violator;
            behindT = o.behindT;
            stopAt = o.stopAt;
            off = o.off;
            blockedT = o.blockedT;
            honkCool = o.honkCool;
            rageT = o.rageT;
            scareT = o.scareT;
        }
        public object Copy() => new TrafficAi(this);
    }

    public sealed partial class TrafficState : ICopy
    {
        public TrafficState() { }
        public TrafficState(TrafficState o)
        {
            if (o == null) return;
            rng = o.rng;
            lastRage = o.lastRage;
            lastHonk = o.lastHonk;
        }
        public object Copy() => new TrafficState(this);
    }

    public sealed partial class Walker : ICopy, ICivilianOrDriverOrWalker, IAny, IAny2, ICivilianOrFireManOrWalker, ICivilianOrWalker, IFireManOrWalker, IWho, IAny3, IOfficerOrWalker, IThingsO, IBodiesPerson, IStepRisingFindResultWho
    {
        public Walker() { }
        public Walker(Walker o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            walk = o.walk;
            next = o.next;
            speed = o.speed;
            phase = o.phase;
            down = o.down;
            waitT = o.waitT;
            pose = o.pose;
            ride = o.ride;
            waitCool = o.waitCool;
            brain = o.brain;
            react = o.react;
            life = o.life;
            job = o.job;
            post = o.post;
            up = o.up;
            stop = o.stop;
        }
        public object Copy() => new Walker(this);
        Vec3 ICivilianOrDriverOrWalker.pos { get => pos; set => pos = value; }
        double ICivilianOrDriverOrWalker.yaw { get => yaw; set => yaw = value; }
        object ICivilianOrDriverOrWalker.pose { get => pose; set => pose = (string)value; }
        Brain ICivilianOrDriverOrWalker.brain { get => brain; set => brain = value; }
        Vec3 IAny.pos { get => pos; set => pos = value; }
        double IAny.yaw { get => yaw; set => yaw = value; }
        Vec3 IAny2.pos { get => pos; set => pos = value; }
        double IAny2.yaw { get => yaw; set => yaw = value; }
        Vec3 ICivilianOrFireManOrWalker.pos { get => pos; set => pos = value; }
        double ICivilianOrFireManOrWalker.yaw { get => yaw; set => yaw = value; }
        Vec3 ICivilianOrWalker.pos { get => pos; set => pos = value; }
        double ICivilianOrWalker.yaw { get => yaw; set => yaw = value; }
        object ICivilianOrWalker.pose { get => pose; set => pose = (string)value; }
        Brain ICivilianOrWalker.brain { get => brain; set => brain = value; }
        Reaction ICivilianOrWalker.react { get => react; set => react = value; }
        Vec3 IFireManOrWalker.pos { get => pos; set => pos = value; }
        double IFireManOrWalker.yaw { get => yaw; set => yaw = value; }
        double? IFireManOrWalker.up { get => up; set => up = value; }
        double? IFireManOrWalker.ride { get => ride; set => ride = value; }
        Vec3 IWho.pos { get => pos; set => pos = value; }
        double IWho.yaw { get => yaw; set => yaw = value; }
        Vec3 IAny3.pos { get => pos; set => pos = value; }
        double IAny3.yaw { get => yaw; set => yaw = value; }
        Vec3 IOfficerOrWalker.pos { get => pos; set => pos = value; }
        double IOfficerOrWalker.yaw { get => yaw; set => yaw = value; }
        Brain IOfficerOrWalker.brain { get => brain; set => brain = value; }
        object IOfficerOrWalker.down { get => down; set => down = (bool?)value; }
        XZ IThingsO.pos { get => pos; set => pos = (Vec3)value; }
        Vec3 IBodiesPerson.pos { get => pos; set => pos = value; }
        double IBodiesPerson.yaw { get => yaw; set => yaw = value; }
        double? IBodiesPerson.up { get => up; set => up = value; }
        object IBodiesPerson.pose { get => pose; set => pose = (string)value; }
        XZ IStepRisingFindResultWho.pos { get => pos; set => pos = (Vec3)value; }
        double IStepRisingFindResultWho.yaw { get => yaw; set => yaw = value; }
        object IStepRisingFindResultWho.pose { get => pose; set => pose = (string)value; }
    }

    public sealed partial class World : ICopy, ICarGlassPlace, IRaycastPlace, IGeometryNowWorld, IBrokenInWorld, IShiftOrWorld, IStopCarW, IParkedCarWorld, IShiftCallOrWorld
    {
        public World() { }
        public World(World o)
        {
            if (o == null) return;
            bodies = o.bodies;
            reels = o.reels;
            pile = o.pile;
            pull = o.pull;
            crew = o.crew;
            strangers = o.strangers;
            domino = o.domino;
            limps = o.limps;
            arms = o.arms;
            bleeds = o.bleeds;
            thumps = o.thumps;
            tases = o.tases;
            going = o.going;
            rising = o.rising;
            shown = o.shown;
            acting = o.acting;
            jolts = o.jolts;
            pieces = o.pieces;
            litter = o.litter;
            stood = o.stood;
            tight = o.tight;
            noPullover = o.noPullover;
            traffic = o.traffic;
            crowd = o.crowd;
            horde = o.horde;
            act = o.act;
            t = o.t;
            tick = o.tick;
            time = o.time;
            secretT = o.secretT;
            longGunSeen = o.longGunSeen;
            longGunRadioed = o.longGunRadioed;
            seed = o.seed;
            rng = o.rng;
            rngFx = o.rngFx;
            level = o.level;
            site = o.site;
            incident = o.incident;
            opts = o.opts;
            cars = o.cars;
            walkers = o.walkers;
            stopsMade = o.stopsMade;
            booked = o.booked;
            stopSays = o.stopSays;
            brainAt = o.brainAt;
            strips = o.strips;
            fleet = o.fleet;
            pursuit = o.pursuit;
            glass = o.glass;
            crashes = o.crashes;
            roadwork = o.roadwork;
            backupRevived = o.backupRevived;
            tries = o.tries;
            equipment = o.equipment;
            intent0 = o.intent0;
            slump0 = o.slump0;
            officer = o.officer;
            officers = o.officers;
            driver = o.driver;
            extras = o.extras;
            si = o.si;
            oiTag = o.oiTag;
            floor = o.floor;
            groundGun = o.groundGun;
            events = o.events;
            mission = o.mission;
            frames = o.frames;
            twists = o.twists;
            twistsFired = o.twistsFired;
            wildcard = o.wildcard;
            scene = o.scene;
            trip = o.trip;
            heat = o.heat;
            grab = o.grab;
            grabDone = o.grabDone;
            grabClose = o.grabClose;
            proc = o.proc;
            doors = o.doors;
            civilians = o.civilians;
            rooms = o.rooms;
            backup = o.backup;
            ems = o.ems;
            fires = o.fires;
            fireLines = o.fireLines;
            fireWays = o.fireWays;
            fireWatch = o.fireWatch;
            fireCrew = o.fireCrew;
            smoke = o.smoke;
            critters = o.critters;
            swarm = o.swarm;
            fpv = o.fpv;
            k9 = o.k9;
            k9Known = o.k9Known;
            k9Asked = o.k9Asked;
            told = o.told;
            mess = o.mess;
            mayorCallsAt = o.mayorCallsAt;
            drove = o.drove;
            tossed = o.tossed;
        }
        public World(Rest2 o)
        {
            if (o == null) return;
            bodies = o.bodies;
            reels = o.reels;
            pile = o.pile;
            pull = o.pull;
            crew = o.crew;
            strangers = o.strangers;
            domino = o.domino;
            limps = o.limps;
            arms = o.arms;
            bleeds = o.bleeds;
            thumps = o.thumps;
            tases = o.tases;
            going = o.going;
            rising = o.rising;
            shown = o.shown;
            acting = o.acting;
            jolts = o.jolts;
            pieces = o.pieces;
            litter = o.litter;
            stood = o.stood;
            tight = o.tight;
            noPullover = o.noPullover;
            traffic = o.traffic;
            crowd = o.crowd;
            horde = o.horde;
            act = o.act;
            t = o.t;
            tick = o.tick;
            time = o.time;
            secretT = o.secretT;
            longGunSeen = o.longGunSeen;
            longGunRadioed = o.longGunRadioed;
            seed = o.seed;
            opts = o.opts;
            cars = o.cars;
            walkers = o.walkers;
            stopsMade = o.stopsMade;
            booked = o.booked;
            stopSays = o.stopSays;
            brainAt = o.brainAt;
            strips = o.strips;
            fleet = o.fleet;
            pursuit = o.pursuit;
            glass = o.glass;
            crashes = o.crashes;
            roadwork = o.roadwork;
            backupRevived = o.backupRevived;
            tries = o.tries;
            equipment = o.equipment;
            intent0 = o.intent0;
            slump0 = o.slump0;
            officer = o.officer;
            officers = o.officers;
            driver = o.driver;
            extras = o.extras;
            si = o.si;
            oiTag = o.oiTag;
            floor = o.floor;
            groundGun = o.groundGun;
            events = o.events;
            mission = o.mission;
            frames = o.frames;
            twists = o.twists;
            twistsFired = o.twistsFired;
            wildcard = o.wildcard;
            scene = o.scene;
            trip = o.trip;
            heat = o.heat;
            grab = o.grab;
            grabDone = o.grabDone;
            grabClose = o.grabClose;
            proc = o.proc;
            doors = o.doors;
            civilians = o.civilians;
            rooms = o.rooms;
            backup = o.backup;
            ems = o.ems;
            fires = o.fires;
            fireLines = o.fireLines;
            fireWays = o.fireWays;
            fireWatch = o.fireWatch;
            fireCrew = o.fireCrew;
            smoke = o.smoke;
            critters = o.critters;
            swarm = o.swarm;
            fpv = o.fpv;
            k9 = o.k9;
            k9Known = o.k9Known;
            k9Asked = o.k9Asked;
            told = o.told;
            mess = o.mess;
            mayorCallsAt = o.mayorCallsAt;
            drove = o.drove;
            tossed = o.tossed;
        }
        public object Copy() => new World(this);
        Level ICarGlassPlace.level { get => level; set => level = value; }
        List<Vehicle> ICarGlassPlace.cars { get => cars; set => cars = value; }
        Table<double?> ICarGlassPlace.glass { get => glass; set => glass = value; }
        Site IRaycastPlace.site { get => site; set => site = value; }
        List<DoorState> IRaycastPlace.doors { get => doors; set => doors = value; }
        Level IRaycastPlace.level { get => level; set => level = value; }
        List<Vehicle> IRaycastPlace.cars { get => cars; set => cars = value; }
        Table<double?> IRaycastPlace.glass { get => glass; set => glass = value; }
        Site IGeometryNowWorld.site { get => site; set => site = value; }
        Level IGeometryNowWorld.level { get => level; set => level = value; }
        List<Vehicle> IGeometryNowWorld.cars { get => cars; set => cars = value; }
        Table<double?> IBrokenInWorld.glass { get => glass; set => glass = value; }
        double IShiftOrWorld.t { get => t; set => t = value; }
        double IShiftOrWorld.tick { get => tick; set => tick = value; }
        string IShiftOrWorld.time { get => time; set => time = value; }
        double IShiftOrWorld.seed { get => seed; set => seed = value; }
        Rng IShiftOrWorld.rng { get => rng; set => rng = value; }
        Level IShiftOrWorld.level { get => level; set => level = value; }
        IShiftOptsOrWorldOpts IShiftOrWorld.opts { get => (IShiftOptsOrWorldOpts)opts; set => opts = (IWorldOpts)value; }
        List<Vehicle> IStopCarW.cars { get => cars; set => cars = value; }
        Site IParkedCarWorld.site { get => site; set => site = value; }
        Level IParkedCarWorld.level { get => level; set => level = value; }
        double IShiftCallOrWorld.seed { get => seed; set => seed = value; }
        Site IShiftCallOrWorld.site { get => site; set => site = value; }
        object IShiftCallOrWorld.pursuit { get => pursuit; set => pursuit = (Pursuit)value; }
        object IShiftCallOrWorld.k9 { get => k9; set => k9 = (K9Unit)value; }
        object IShiftCallOrWorld.k9Asked { get => k9Asked; set => k9Asked = (string)value; }
        object IShiftCallOrWorld.told { get => told; set => told = Js.ListOf<string>(value); }
        public object this[string k]
        {
            get
            {
                switch (k)
                {
                    case "bodies": return bodies;
                    case "reels": return reels;
                    case "pile": return pile;
                    case "pull": return pull;
                    case "crew": return crew;
                    case "strangers": return strangers;
                    case "domino": return domino;
                    case "limps": return limps;
                    case "arms": return arms;
                    case "bleeds": return bleeds;
                    case "thumps": return thumps;
                    case "tases": return tases;
                    case "going": return going;
                    case "rising": return rising;
                    case "shown": return shown;
                    case "acting": return acting;
                    case "jolts": return jolts;
                    case "pieces": return pieces;
                    case "litter": return litter;
                    case "stood": return stood;
                    case "tight": return tight;
                    case "noPullover": return noPullover;
                    case "traffic": return traffic;
                    case "crowd": return crowd;
                    case "horde": return horde;
                    case "act": return act;
                    case "t": return t;
                    case "tick": return tick;
                    case "time": return time;
                    case "secretT": return secretT;
                    case "longGunSeen": return longGunSeen;
                    case "longGunRadioed": return longGunRadioed;
                    case "seed": return seed;
                    case "rng": return rng;
                    case "rngFx": return rngFx;
                    case "level": return level;
                    case "site": return site;
                    case "incident": return incident;
                    case "opts": return opts;
                    case "cars": return cars;
                    case "walkers": return walkers;
                    case "stopsMade": return stopsMade;
                    case "booked": return booked;
                    case "stopSays": return stopSays;
                    case "brainAt": return brainAt;
                    case "strips": return strips;
                    case "fleet": return fleet;
                    case "pursuit": return pursuit;
                    case "glass": return glass;
                    case "crashes": return crashes;
                    case "roadwork": return roadwork;
                    case "backupRevived": return backupRevived;
                    case "tries": return tries;
                    case "equipment": return equipment;
                    case "intent0": return intent0;
                    case "slump0": return slump0;
                    case "officer": return officer;
                    case "officers": return officers;
                    case "driver": return driver;
                    case "extras": return extras;
                    case "si": return si;
                    case "oiTag": return oiTag;
                    case "floor": return floor;
                    case "groundGun": return groundGun;
                    case "events": return events;
                    case "mission": return mission;
                    case "frames": return frames;
                    case "twists": return twists;
                    case "twistsFired": return twistsFired;
                    case "wildcard": return wildcard;
                    case "scene": return scene;
                    case "trip": return trip;
                    case "heat": return heat;
                    case "grab": return grab;
                    case "grabDone": return grabDone;
                    case "grabClose": return grabClose;
                    case "proc": return proc;
                    case "doors": return doors;
                    case "civilians": return civilians;
                    case "rooms": return rooms;
                    case "backup": return backup;
                    case "ems": return ems;
                    case "fires": return fires;
                    case "fireLines": return fireLines;
                    case "fireWays": return fireWays;
                    case "fireWatch": return fireWatch;
                    case "fireCrew": return fireCrew;
                    case "smoke": return smoke;
                    case "critters": return critters;
                    case "swarm": return swarm;
                    case "fpv": return fpv;
                    case "k9": return k9;
                    case "k9Known": return k9Known;
                    case "k9Asked": return k9Asked;
                    case "told": return told;
                    case "mess": return mess;
                    case "mayorCallsAt": return mayorCallsAt;
                    case "drove": return drove;
                    case "tossed": return tossed;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "bodies": bodies = (Table<Fallen>)value; break;
                    case "reels": reels = (Table<Reel>)value; break;
                    case "pile": pile = (DriverPilePile)value; break;
                    case "pull": pull = (DriverPullPull)value; break;
                    case "crew": crew = (CrewRulesCrew)value; break;
                    case "strangers": strangers = (List<double>)value; break;
                    case "domino": domino = (WorldDomino)value; break;
                    case "limps": limps = (Table<WorldLimps>)value; break;
                    case "arms": arms = (Table<string>)value; break;
                    case "bleeds": bleeds = (Table<Bleeding>)value; break;
                    case "thumps": thumps = (Table<double?>)value; break;
                    case "tases": tases = (double?)value; break;
                    case "going": going = (Table<Going>)value; break;
                    case "rising": rising = (Table<RisingRulesRising>)value; break;
                    case "shown": shown = (Table<ShownRulesShown>)value; break;
                    case "acting": acting = (Table<OtherBody>)value; break;
                    case "jolts": jolts = (Jolts)value; break;
                    case "pieces": pieces = (Table<PieceState>)value; break;
                    case "litter": litter = (List<Litter>)value; break;
                    case "stood": stood = (Table<XZ>)value; break;
                    case "tight": tight = (Table<double?>)value; break;
                    case "noPullover": noPullover = (bool?)value; break;
                    case "traffic": traffic = (TrafficState)value; break;
                    case "crowd": crowd = (CrowdState)value; break;
                    case "horde": horde = (HordeState)value; break;
                    case "act": act = (ActState)value; break;
                    case "t": t = (double)value; break;
                    case "tick": tick = (double)value; break;
                    case "time": time = (string)value; break;
                    case "secretT": secretT = (Table<double?>)value; break;
                    case "longGunSeen": longGunSeen = (bool?)value; break;
                    case "longGunRadioed": longGunRadioed = (bool?)value; break;
                    case "seed": seed = (double)value; break;
                    case "rng": rng = (Rng)value; break;
                    case "rngFx": rngFx = (Rng)value; break;
                    case "level": level = (Level)value; break;
                    case "site": site = (Site)value; break;
                    case "incident": incident = (IIncident)value; break;
                    case "opts": opts = (IWorldOpts)value; break;
                    case "cars": cars = (List<Vehicle>)value; break;
                    case "walkers": walkers = (List<Walker>)value; break;
                    case "stopsMade": stopsMade = (double?)value; break;
                    case "booked": booked = (double?)value; break;
                    case "stopSays": stopSays = (List<WorldStopSays>)value; break;
                    case "brainAt": brainAt = (double?)value; break;
                    case "strips": strips = (List<Strip>)value; break;
                    case "fleet": fleet = (Fleet)value; break;
                    case "pursuit": pursuit = (Pursuit)value; break;
                    case "glass": glass = (Table<double?>)value; break;
                    case "crashes": crashes = (List<WorldCrashes>)value; break;
                    case "roadwork": roadwork = (Roadwork)value; break;
                    case "backupRevived": backupRevived = (bool?)value; break;
                    case "tries": tries = (List<string>)value; break;
                    case "equipment": equipment = (Equipment)value; break;
                    case "intent0": intent0 = (string)value; break;
                    case "slump0": slump0 = (string)value; break;
                    case "officer": officer = (Officer)value; break;
                    case "officers": officers = (List<Officer>)value; break;
                    case "driver": driver = (Driver)value; break;
                    case "extras": extras = (List<Driver>)value; break;
                    case "si": si = (double)value; break;
                    case "oiTag": oiTag = (double)value; break;
                    case "floor": floor = (DialogueFloorFloor)value; break;
                    case "groundGun": groundGun = (GroundGun)value; break;
                    case "events": events = (List<SimEvent>)value; break;
                    case "mission": mission = (Mission)value; break;
                    case "frames": frames = (List<TypesFrame>)value; break;
                    case "twists": twists = (List<string>)value; break;
                    case "twistsFired": twistsFired = (List<string>)value; break;
                    case "wildcard": wildcard = (Wildcard)value; break;
                    case "scene": scene = (SceneState)value; break;
                    case "trip": trip = (TripState)value; break;
                    case "heat": heat = (HeatState)value; break;
                    case "grab": grab = (GrabState)value; break;
                    case "grabDone": grabDone = (bool?)value; break;
                    case "grabClose": grabClose = (List<double>)value; break;
                    case "proc": proc = (Procedure)value; break;
                    case "doors": doors = (List<DoorState>)value; break;
                    case "civilians": civilians = (List<Civilian>)value; break;
                    case "rooms": rooms = (List<RoomState>)value; break;
                    case "backup": backup = (BackupCall)value; break;
                    case "ems": ems = (EmsCall)value; break;
                    case "fires": fires = (List<Fire>)value; break;
                    case "fireLines": fireLines = (List<FireLine>)value; break;
                    case "fireWays": fireWays = (FireWays)value; break;
                    case "fireWatch": fireWatch = (FireWatch)value; break;
                    case "fireCrew": fireCrew = (FireCrew)value; break;
                    case "smoke": smoke = (Smoke)value; break;
                    case "critters": critters = (Critters)value; break;
                    case "swarm": swarm = (Swarm)value; break;
                    case "fpv": fpv = (Fpv)value; break;
                    case "k9": k9 = (K9Unit)value; break;
                    case "k9Known": k9Known = (bool?)value; break;
                    case "k9Asked": k9Asked = (string)value; break;
                    case "told": told = (List<string>)value; break;
                    case "mess": mess = (MessRulesMess)value; break;
                    case "mayorCallsAt": mayorCallsAt = (double?)value; break;
                    case "drove": drove = (bool?)value; break;
                    case "tossed": tossed = (Tossed)value; break;
                    default: throw new Exception("no field " + k + " on World");
                }
            }
        }
    }

    [OneOf(typeof(World), typeof(Shift))]
    public interface IShiftOrWorld : ICopy
    {
        double t { get; set; }
        double tick { get; set; }
        string time { get; set; }
        double seed { get; set; }
        Rng rng { get; set; }
        Level level { get; set; }
        IShiftOptsOrWorldOpts opts { get; set; }
    }

    [OneOf(typeof(World), typeof(ShiftCall))]
    public interface IShiftCallOrWorld : ICopy
    {
        double seed { get; set; }
        Site site { get; set; }
        object pursuit { get; set; }
        object k9 { get; set; }
        object k9Asked { get; set; }
        object told { get; set; }
    }

    public sealed partial class WorldDomino : ICopy
    {
        public WorldDomino() { }
        public WorldDomino(WorldDomino o)
        {
            if (o == null) return;
            n = o.n;
            until = o.until;
        }
        public object Copy() => new WorldDomino(this);
    }

    public sealed partial class WorldLimps : ICopy
    {
        public WorldLimps() { }
        public WorldLimps(WorldLimps o)
        {
            if (o == null) return;
            leg = o.leg;
            until = o.until;
        }
        public object Copy() => new WorldLimps(this);
    }

    public sealed partial class WorldStopSays : ICopy
    {
        public WorldStopSays() { }
        public WorldStopSays(WorldStopSays o)
        {
            if (o == null) return;
            wi = o.wi;
            cue = o.cue;
            t = o.t;
        }
        public object Copy() => new WorldStopSays(this);
    }

    public sealed partial class WorldCrashes : ICopy
    {
        public WorldCrashes() { }
        public WorldCrashes(WorldCrashes o)
        {
            if (o == null) return;
            target = o.target;
            at = o.at;
            yaw = o.yaw;
            t = o.t;
        }
        public object Copy() => new WorldCrashes(this);
    }

    public sealed partial class DoorState : ICopy, IShape23
    {
        public DoorState() { }
        public DoorState(DoorState o)
        {
            if (o == null) return;
            open = o.open;
            angle = o.angle;
            peek = o.peek;
            locked = o.locked;
            fast = o.fast;
            dir = o.dir;
            sticky = o.sticky;
            wedgeUntil = o.wedgeUntil;
            letGo = o.letGo;
            slammed = o.slammed;
            off = o.off;
            offSide = o.offSide;
        }
        public object Copy() => new DoorState(this);
        double IShape23.angle { get => angle; set => angle = value; }
    }
}
