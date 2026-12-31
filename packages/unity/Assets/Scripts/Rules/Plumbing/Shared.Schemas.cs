// From packages/shared/src/schemas.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FrameMess : ICopy
    {
        public FrameMess() { }
        public FrameMess(FrameMess o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            kind = o.kind;
            yaw = o.yaw;
            age = o.age;
            vx = o.vx;
            vz = o.vz;
        }
        public FrameMess(Shape17 o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            kind = o.kind;
            yaw = o.yaw;
            vx = o.vx;
            vz = o.vz;
        }
        public object Copy() => new FrameMess(this);
    }

    public sealed partial class FrameCivilians : ICopy, ISeen, IListAll, IWho2
    {
        public FrameCivilians() { }
        public FrameCivilians(FrameCivilians o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            pose = o.pose;
            phone = o.phone;
            gone = o.gone;
            body = o.body;
            stride = o.stride;
            hold = o.hold;
            wear = o.wear;
            gaze = o.gaze;
            attends = o.attends;
            expression = o.expression;
            fingers = o.fingers;
            folded = o.folded;
        }
        public object Copy() => new FrameCivilians(this);
        public FrameCivilians Assign(BodyFrameResult o)
        {
            if (o == null) return this;
            if (o.body != null) body = o.body;
            return this;
        }
        public FrameCivilians Assign(StageFrame o)
        {
            if (o == null) return this;
            if (o.hold != null) hold = o.hold;
            if (o.wear != null) wear = o.wear;
            if (o.gaze != null) gaze = o.gaze;
            if (o.attends != null) attends = o.attends;
            if (o.expression != null) expression = o.expression;
            if (o.fingers != null) fingers = o.fingers;
            if (o.folded != null) folded = o.folded;
            return this;
        }
        Vec3 ISeen.pos { get => pos; set => pos = value; }
        double ISeen.yaw { get => yaw; set => yaw = value; }
        double? ISeen.up { get => default; set => Js.NoField("FrameCivilians", "up"); }
        List<double> IListAll.body { get => body; set => body = value; }
        List<double> IListAll.ragdoll { get => default; set => Js.NoField("FrameCivilians", "ragdoll"); }
        Vec3 IWho2.pos { get => pos; set => pos = value; }
        List<double> IWho2.body { get => body; set => body = value; }
        List<double> IWho2.ragdoll { get => default; set => Js.NoField("FrameCivilians", "ragdoll"); }
    }

    public sealed partial class FrameFireCrewJets : ICopy
    {
        public FrameFireCrewJets() { }
        public FrameFireCrewJets(FrameFireCrewJets o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            vx = o.vx;
            vy = o.vy;
            vz = o.vz;
            man = o.man;
            t = o.t;
            hit = o.hit;
            by = o.by;
        }
        public FrameFireCrewJets(ILoose o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            vx = o.vx;
            vy = o.vy;
            vz = o.vz;
        }
        public object Copy() => new FrameFireCrewJets(this);
    }

    public sealed partial class FireWaysEmbers : ICopy, ILoose
    {
        public FireWaysEmbers() { }
        public FireWaysEmbers(FireWaysEmbers o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            vx = o.vx;
            vy = o.vy;
            vz = o.vz;
            from = o.from;
            t = o.t;
            of = o.of;
        }
        public FireWaysEmbers(ILoose o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            vx = o.vx;
            vy = o.vy;
            vz = o.vz;
        }
        public object Copy() => new FireWaysEmbers(this);
        double ILoose.x { get => x; set => x = value; }
        double ILoose.y { get => y; set => y = value; }
        double ILoose.z { get => z; set => z = value; }
        double ILoose.vx { get => vx; set => vx = value; }
        double ILoose.vy { get => vy; set => vy = value; }
        double ILoose.vz { get => vz; set => vz = value; }
    }

    public sealed partial class Shape2 : ICopy
    {
        public Shape2() { }
        public Shape2(Shape2 o)
        {
            if (o == null) return;
            @event = o.@event;
            where = o.where;
        }
        public object Copy() => new Shape2(this);
    }

    public sealed partial class Shape3 : ICopy
    {
        public Shape3() { }
        public Shape3(Shape3 o)
        {
            if (o == null) return;
            after = o.after;
            not = o.not;
        }
        public object Copy() => new Shape3(this);
    }

    public sealed partial class Shape7 : ICopy
    {
        public Shape7() { }
        public Shape7(Shape7 o)
        {
            if (o == null) return;
            act = o.act;
        }
        public object Copy() => new Shape7(this);
    }

    public sealed partial class CallDepthInc : ICopy, IIncident, ICallKeyInc, ISceneCastIncCivilians, ISceneCastInc, IIsPacedCall, IToneOfInc, IHordeShape
    {
        public CallDepthInc() { }
        public CallDepthInc(CallDepthInc o)
        {
            if (o == null) return;
            id = o.id;
            title = o.title;
            mission = o.mission;
            site = o.site;
            level = o.level;
            briefing = o.briefing;
            roles = o.roles;
            intents = o.intents;
            asHappened = o.asHappened;
            beats = o.beats;
            reachItem = o.reachItem;
            dispatch = o.dispatch;
            intro = o.intro;
            from = o.from;
            walkOns = o.walkOns;
            tutorial = o.tutorial;
            @case = o.@case;
            endings = o.endings;
            when = o.when;
            longGun = o.longGun;
            shootout = o.shootout;
            stage = o.stage;
            crew = o.crew;
            stopCar = o.stopCar;
            passing = o.passing;
            unitCar = o.unitCar;
            critters = o.critters;
            swarm = o.swarm;
            fpv = o.fpv;
            place = o.place;
            clock = o.clock;
            env = o.env;
            twists = o.twists;
            maxTwists = o.maxTwists;
            lockedDoors = o.lockedDoors;
            stickyDoors = o.stickyDoors;
            waysOut = o.waysOut;
            commandText = o.commandText;
            radioText = o.radioText;
            lines = o.lines;
            pain = o.pain;
            talk = o.talk;
            radio = o.radio;
            civilians = o.civilians;
            objectives = o.objectives;
            triggers = o.triggers;
            grading = o.grading;
            story = o.story;
            personalities = o.personalities;
            scenes = o.scenes;
            trip = o.trip;
            real = o.real;
            serious = o.serious;
            @base = o.@base;
        }
        public object Copy() => new CallDepthInc(this);
        string IIncident.id { get => id; set => id = value; }
        string IIncident.title { get => title; set => title = value; }
        double IIncident.mission { get => mission; set => mission = value; }
        IncidentSite IIncident.site { get => site; set => site = value; }
        string IIncident.level { get => level; set => level = value; }
        IncidentBriefing IIncident.briefing { get => briefing; set => briefing = value; }
        IncidentRoles IIncident.roles { get => roles; set => roles = value; }
        IncidentRolesExtrasIntents IIncident.intents { get => intents; set => intents = value; }
        IncidentAsHappened IIncident.asHappened { get => asHappened; set => asHappened = value; }
        List<IncidentBeats> IIncident.beats { get => beats; set => beats = value; }
        IncidentReachItem IIncident.reachItem { get => reachItem; set => reachItem = value; }
        List<IncidentDispatch> IIncident.dispatch { get => dispatch; set => dispatch = value; }
        string IIncident.intro { get => intro; set => intro = value; }
        string IIncident.from { get => from; set => from = value; }
        bool? IIncident.walkOns { get => walkOns; set => walkOns = value; }
        List<TutorialStep> IIncident.tutorial { get => tutorial; set => tutorial = value; }
        CaseDef IIncident.@case { get => @case; set => @case = value; }
        List<Ending> IIncident.endings { get => endings; set => endings = value; }
        List<string> IIncident.when { get => when; set => when = value; }
        string IIncident.longGun { get => longGun; set => longGun = value; }
        object IIncident.shootout { get => shootout; set => shootout = value; }
        Stage IIncident.stage { get => stage; set => stage = value; }
        IncidentCrew IIncident.crew { get => crew; set => crew = value; }
        IncidentStopCar IIncident.stopCar { get => stopCar; set => stopCar = value; }
        IncidentPassing IIncident.passing { get => passing; set => passing = value; }
        IncidentUnitCar IIncident.unitCar { get => unitCar; set => unitCar = value; }
        IncidentCritters IIncident.critters { get => critters; set => critters = value; }
        IncidentSwarm IIncident.swarm { get => swarm; set => swarm = value; }
        IncidentFpv IIncident.fpv { get => fpv; set => fpv = value; }
        string IIncident.place { get => place; set => place = value; }
        string IIncident.clock { get => clock; set => clock = value; }
        LevelEnv IIncident.env { get => env; set => env = value; }
        List<IncidentTwists> IIncident.twists { get => twists; set => twists = value; }
        double? IIncident.maxTwists { get => maxTwists; set => maxTwists = value; }
        List<string> IIncident.lockedDoors { get => lockedDoors; set => lockedDoors = value; }
        List<string> IIncident.stickyDoors { get => stickyDoors; set => stickyDoors = value; }
        List<string> IIncident.waysOut { get => waysOut; set => waysOut = value; }
        Table<string> IIncident.commandText { get => commandText; set => commandText = value; }
        Table<string> IIncident.radioText { get => radioText; set => radioText = value; }
        Table<List<string>> IIncident.lines { get => lines; set => lines = value; }
        Table<Table<List<string>>> IIncident.pain { get => pain; set => pain = value; }
        List<string> IIncident.talk { get => talk; set => talk = value; }
        List<string> IIncident.radio { get => radio; set => radio = value; }
        List<CivilianDef> IIncident.civilians { get => civilians; set => civilians = value; }
        List<Objective> IIncident.objectives { get => objectives; set => objectives = value; }
        List<Trigger> IIncident.triggers { get => triggers; set => triggers = value; }
        Grading IIncident.grading { get => grading; set => grading = value; }
        StoryDef IIncident.story { get => story; set => story = value; }
        bool? IIncident.personalities { get => personalities; set => personalities = value; }
        List<SceneScript> IIncident.scenes { get => scenes; set => scenes = value; }
        IncidentTrip IIncident.trip { get => trip; set => trip = value; }
        IncidentReal IIncident.real { get => real; set => real = value; }
        IncidentSerious IIncident.serious { get => serious; set => serious = value; }
        object IIncident.this[string k] { get => (object)this.GetField(k); set => this.SetField(k, value); }
        string ICallKeyInc.id { get => id; set => id = value; }
        string ICallKeyInc.from { get => from; set => from = value; }
        string ISceneCastIncCivilians.id { get => id; set => id = value; }
        List<ISceneCastIncCivilians> ISceneCastInc.civilians { get => civilians.ConvertAll<ISceneCastIncCivilians>(x5 => x5); set => civilians = value.ConvertAll(x6 => (CivilianDef)x6); }
        ISceneCastIncRoles ISceneCastInc.roles { get => roles; set => roles = (IncidentRoles)value; }
        object IIsPacedCall.real { get => real; set => real = (IncidentReal)value; }
        string IToneOfInc.id { get => id; set => id = value; }
        object IToneOfInc.@case { get => @case; set => @case = (CaseDef)value; }
        List<IRecordingCivilians> IHordeShape.civilians { get => civilians.ConvertAll<IRecordingCivilians>(x7 => x7); set => civilians = value.ConvertAll(x8 => (CivilianDef)x8); }
    }

    public sealed partial class CarSolidCar : ICopy, ICarSolidCar
    {
        public CarSolidCar() { }
        public CarSolidCar(CarSolidCar o)
        {
            if (o == null) return;
            half = o.half;
            suv = o.suv;
            ambulance = o.ambulance;
            engine = o.engine;
            pos = o.pos;
            yaw = o.yaw;
            speed = o.speed;
        }
        public CarSolidCar(ICarSolidCar o)
        {
            if (o == null) return;
            half = o.half;
            suv = o.suv;
            ambulance = o.ambulance;
            engine = o.engine;
            pos = o.pos;
            yaw = o.yaw;
            speed = o.speed;
        }
        public CarSolidCar(Vehicle o)
        {
            if (o == null) return;
            half = o.half;
            suv = o.suv;
            ambulance = o.ambulance;
            engine = o.engine;
            pos = o.pos;
            yaw = o.yaw;
            speed = o.speed;
        }
        public object Copy() => new CarSolidCar(this);
        XZ ICarSolidCar.half { get => half; set => half = value; }
        bool? ICarSolidCar.suv { get => suv; set => suv = value; }
        bool? ICarSolidCar.ambulance { get => ambulance; set => ambulance = value; }
        bool? ICarSolidCar.engine { get => engine; set => engine = value; }
        Vec3 ICarSolidCar.pos { get => pos; set => pos = value; }
        double ICarSolidCar.yaw { get => yaw; set => yaw = value; }
        double ICarSolidCar.speed { get => speed; set => speed = value; }
    }
    [OneOf(typeof(CarSolidCar))]
    public interface ICarSolidCar : ICopy
    {
        XZ half { get; set; }
        bool? suv { get; set; }
        bool? ambulance { get; set; }
        bool? engine { get; set; }
        Vec3 pos { get; set; }
        double yaw { get; set; }
        double speed { get; set; }
    }

    public sealed partial class Best : ICopy
    {
        public Best() { }
        public Best(Best o)
        {
            if (o == null) return;
            start = o.start;
            stop = o.stop;
            yaw = o.yaw;
            length = o.length;
            score = o.score;
        }
        public object Copy() => new Best(this);
    }

    public sealed partial class Bb : ICopy, IBb
    {
        public Bb() { }
        public Bb(Bb o)
        {
            if (o == null) return;
            shells = o.shells;
            spareShells = o.spareShells;
            fireInterval = o.fireInterval;
            shellTime = o.shellTime;
            spread = o.spread;
            range = o.range;
            knockDownRange = o.knockDownRange;
            downFor = o.downFor;
            headDamage = o.headDamage;
            pellets = o.pellets;
            cone = o.cone;
            damage = o.damage;
            falloff = o.falloff;
            farScale = o.farScale;
            limbRange = o.limbRange;
        }
        public Bb(IBb o)
        {
            if (o == null) return;
            shells = o.shells;
            spareShells = o.spareShells;
            fireInterval = o.fireInterval;
            shellTime = o.shellTime;
            spread = o.spread;
            range = o.range;
            knockDownRange = o.knockDownRange;
            downFor = o.downFor;
            headDamage = o.headDamage;
            pellets = o.pellets;
            cone = o.cone;
            damage = o.damage;
            falloff = o.falloff;
            farScale = o.farScale;
            limbRange = o.limbRange;
        }
        public object Copy() => new Bb(this);
        double IBb.shells { get => shells; set => shells = value; }
        double IBb.spareShells { get => spareShells; set => spareShells = value; }
        double IBb.fireInterval { get => fireInterval; set => fireInterval = value; }
        double IBb.shellTime { get => shellTime; set => shellTime = value; }
        double? IBb.spread { get => spread; set => spread = value; }
        double IBb.range { get => range; set => range = value; }
        double? IBb.knockDownRange { get => knockDownRange; set => knockDownRange = value; }
        double? IBb.downFor { get => downFor; set => downFor = value; }
        double? IBb.headDamage { get => headDamage; set => headDamage = value; }
        double? IBb.pellets { get => pellets; set => pellets = value; }
        double? IBb.cone { get => cone; set => cone = value; }
        EquipmentPistolDamage IBb.damage { get => damage; set => damage = value; }
        List<double> IBb.falloff { get => falloff; set => falloff = value; }
        double? IBb.farScale { get => farScale; set => farScale = value; }
        double? IBb.limbRange { get => limbRange; set => limbRange = value; }
    }
    [OneOf(typeof(Bb))]
    public interface IBb : ICopy
    {
        double shells { get; set; }
        double spareShells { get; set; }
        double fireInterval { get; set; }
        double shellTime { get; set; }
        double? spread { get; set; }
        double range { get; set; }
        double? knockDownRange { get; set; }
        double? downFor { get; set; }
        double? headDamage { get; set; }
        double? pellets { get; set; }
        double? cone { get; set; }
        EquipmentPistolDamage damage { get; set; }
        List<double> falloff { get; set; }
        double? farScale { get; set; }
        double? limbRange { get; set; }
    }

    public sealed partial class Tag : ICopy, IIv, ITalkKeysPressed, IBig, IShape18, ISceneRulesShape
    {
        public Tag() { }
        public Tag(Tag o)
        {
            if (o == null) return;
            oi = o.oi;
        }
        public object Copy() => new Tag(this);
        string IIv.intervener { get => default; set => Js.NoField("Tag", "intervener"); }
        string ITalkKeysPressed.command { get => default; set => Js.NoField("Tag", "command"); }
        string ITalkKeysPressed.ask { get => default; set => Js.NoField("Tag", "ask"); }
        bool? ITalkKeysPressed.spokenAsk { get => default; set => Js.NoField("Tag", "spokenAsk"); }
        bool? ITalkKeysPressed.firm { get => default; set => Js.NoField("Tag", "firm"); }
        string IBig.big { get => default; set => Js.NoField("Tag", "big"); }
        List<string> IShape18.fingers { get => default; set => Js.NoField("Tag", "fingers"); }
        string ISceneRulesShape.command { get => default; set => Js.NoField("Tag", "command"); }
        string ISceneRulesShape.ask { get => default; set => Js.NoField("Tag", "ask"); }
        public double? this[string k]
        {
            get
            {
                switch (k)
                {
                    case "oi": return oi;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "oi": oi = value; break;
                    default: throw new Exception("no field " + k + " on Tag");
                }
            }
        }
    }

    public sealed partial class ChaseEndings : ICopy
    {
        public ChaseEndings() { }
        public ChaseEndings(ChaseEndings o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            text = o.text;
            fits = o.fits;
        }
        public object Copy() => new ChaseEndings(this);
    }

    public sealed partial class Iv : ICopy, IIv
    {
        public Iv() { }
        public Iv(Iv o)
        {
            if (o == null) return;
            intervener = o.intervener;
        }
        public Iv(IIv o)
        {
            if (o == null) return;
            intervener = o.intervener;
        }
        public object Copy() => new Iv(this);
        string IIv.intervener { get => intervener; set => intervener = value; }
    }
    [OneOf(typeof(Iv))]
    public interface IIv : ICopy
    {
        string intervener { get; set; }
    }

    public sealed partial class Continuations : ICopy
    {
        public Continuations() { }
        public Continuations(Continuations o)
        {
            if (o == null) return;
            label = o.label;
            open = o.open;
            question = o.question;
            detail = o.detail;
            listen = o.listen;
            close = o.close;
            help = o.help;
            heard = o.heard;
            afterDetail = o.afterDetail;
            afterListen = o.afterListen;
            personality = o.personality;
        }
        public object Copy() => new Continuations(this);
        public string this[string k]
        {
            get
            {
                switch (k)
                {
                    case "label": return label;
                    case "open": return open;
                    case "question": return question;
                    case "detail": return detail;
                    case "listen": return listen;
                    case "close": return close;
                    case "help": return help;
                    case "heard": return heard;
                    case "afterDetail": return afterDetail;
                    case "afterListen": return afterListen;
                    case "personality": return personality;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "label": label = value; break;
                    case "open": open = value; break;
                    case "question": question = value; break;
                    case "detail": detail = value; break;
                    case "listen": listen = value; break;
                    case "close": close = value; break;
                    case "help": help = value; break;
                    case "heard": heard = value; break;
                    case "afterDetail": afterDetail = value; break;
                    case "afterListen": afterListen = value; break;
                    case "personality": personality = value; break;
                    default: throw new Exception("no field " + k + " on Continuations");
                }
            }
        }
    }

    public sealed partial class JsonHeardAnswers : ICopy
    {
        public JsonHeardAnswers() { }
        public JsonHeardAnswers(JsonHeardAnswers o)
        {
            if (o == null) return;
            label = o.label;
            say = o.say;
            fear = o.fear;
            replies = o.replies;
            hurt = o.hurt;
            anger = o.anger;
        }
        public object Copy() => new JsonHeardAnswers(this);
    }

    public sealed partial class JsonHeard : ICopy
    {
        public JsonHeard() { }
        public JsonHeard(JsonHeard o)
        {
            if (o == null) return;
            spots = o.spots;
            asks = o.asks;
            places = o.places;
            answers = o.answers;
        }
        public object Copy() => new JsonHeard(this);
    }

    public sealed partial class NextReactionTurn : ICopy
    {
        public NextReactionTurn() { }
        public NextReactionTurn(NextReactionTurn o)
        {
            if (o == null) return;
            ask = o.ask;
            line = o.line;
        }
        public object Copy() => new NextReactionTurn(this);
    }

    public sealed partial class JsonCommon : ICopy
    {
        public JsonCommon() { }
        public JsonCommon(JsonCommon o)
        {
            if (o == null) return;
            questions = o.questions;
            lines = o.lines;
            reactions = o.reactions;
            interruptions = o.interruptions;
            lostPlace = o.lostPlace;
            buttIn = o.buttIn;
            silence = o.silence;
            prompts = o.prompts;
            cuffed = o.cuffed;
            cuffing = o.cuffing;
            waiting = o.waiting;
            comments = o.comments;
            oneAtATime = o.oneAtATime;
            alreadyAsked = o.alreadyAsked;
            accuse = o.accuse;
            witness = o.witness;
            chat = o.chat;
        }
        public object Copy() => new JsonCommon(this);
    }

    public sealed partial class ToneOfInc : ICopy, IToneOfInc
    {
        public ToneOfInc() { }
        public ToneOfInc(ToneOfInc o)
        {
            if (o == null) return;
            id = o.id;
            @case = o.@case;
        }
        public ToneOfInc(IToneOfInc o)
        {
            if (o == null) return;
            id = o.id;
            @case = o.@case;
        }
        public object Copy() => new ToneOfInc(this);
        string IToneOfInc.id { get => id; set => id = value; }
        object IToneOfInc.@case { get => @case; set => @case = value; }
    }
    [OneOf(typeof(ToneOfInc))]
    public interface IToneOfInc : ICopy
    {
        string id { get; set; }
        object @case { get; set; }
    }

    public sealed partial class Big : ICopy, IBig
    {
        public Big() { }
        public Big(Big o)
        {
            if (o == null) return;
            big = o.big;
        }
        public Big(IBig o)
        {
            if (o == null) return;
            big = o.big;
        }
        public object Copy() => new Big(this);
        string IBig.big { get => big; set => big = value; }
    }
    [OneOf(typeof(Big))]
    public interface IBig : ICopy
    {
        string big { get; set; }
    }

    public sealed partial class JsonPersonalities : ICopy
    {
        public JsonPersonalities() { }
        public JsonPersonalities(JsonPersonalities o)
        {
            if (o == null) return;
            personalities = o.personalities;
        }
        public object Copy() => new JsonPersonalities(this);
    }

    public sealed partial class JsonHooks : ICopy
    {
        public JsonHooks() { }
        public JsonHooks(JsonHooks o)
        {
            if (o == null) return;
            hooks = o.hooks;
        }
        public object Copy() => new JsonHooks(this);
    }

    public sealed partial class Best4 : ICopy, IBest4
    {
        public Best4() { }
        public Best4(Best4 o)
        {
            if (o == null) return;
            kind = o.kind;
            i = o.i;
            dist = o.dist;
            p = o.p;
            oi = o.oi;
        }
        public Best4(IBest4 o)
        {
            if (o == null) return;
            kind = o.kind;
            i = o.i;
            dist = o.dist;
            p = o.p;
            oi = o.oi;
        }
        public object Copy() => new Best4(this);
        string IBest4.kind { get => kind; set => kind = value; }
        double? IBest4.i { get => i; set => i = value; }
        double IBest4.dist { get => dist; set => dist = value; }
        OnFoot IBest4.p { get => p; set => p = value; }
        double? IBest4.oi { get => oi; set => oi = value; }
    }
    [OneOf(typeof(Best4))]
    public interface IBest4 : ICopy
    {
        string kind { get; set; }
        double? i { get; set; }
        double dist { get; set; }
        OnFoot p { get; set; }
        double? oi { get; set; }
    }

    public sealed partial class Push2 : ICopy
    {
        public Push2() { }
        public Push2(Push2 o)
        {
            if (o == null) return;
            particle = o.particle;
            up = o.up;
            speed = o.speed;
            sweep = o.sweep;
        }
        public object Copy() => new Push2(this);
    }

    public sealed partial class P : ICopy
    {
        public P() { }
        public P(P o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            on = o.on;
        }
        public object Copy() => new P(this);
    }

    public sealed partial class Shape19 : ICopy, IShape19
    {
        public Shape19() { }
        public Shape19(Shape19 o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
        }
        public Shape19(IShape19 o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
        }
        public object Copy() => new Shape19(this);
        double? IShape19.x { get => x; set => x = value; }
        double? IShape19.z { get => z; set => z = value; }
    }
    [OneOf(typeof(Shape19))]
    public interface IShape19 : ICopy
    {
        double? x { get; set; }
        double? z { get; set; }
    }

    public sealed partial class Line2 : ICopy, ILine, ISpeakerOfE
    {
        public Line2() { }
        public Line2(Line2 o)
        {
            if (o == null) return;
            take = o.take;
            loud = o.loud;
            acting = o.acting;
            type = o.type;
            wait = o.wait;
            text = o.text;
            from = o.from;
            oi = o.oi;
            si = o.si;
            heard = o.heard;
            urgent = o.urgent;
            dur = o.dur;
            rate = o.rate;
            id = o.id;
            group = o.group;
            who = o.who;
            to = o.to;
            over = o.over;
            tag = o.tag;
            civ = o.civ;
            checkin = o.checkin;
            continuation = o.continuation;
            spoken = o.spoken;
        }
        public Line2(ILine o)
        {
            if (o == null) return;
            take = o.take;
            loud = o.loud;
            type = o.type;
            wait = o.wait;
            text = o.text;
            from = o.from;
            oi = o.oi;
            si = o.si;
            heard = o.heard;
            urgent = o.urgent;
            dur = o.dur;
            rate = o.rate;
            id = o.id;
            group = o.group;
            who = o.who;
            to = o.to;
            over = o.over;
            tag = o.tag;
            civ = o.civ;
            checkin = o.checkin;
            continuation = o.continuation;
            spoken = o.spoken;
        }
        public object Copy() => new Line2(this);
        public Line2 Assign(ISaid o)
        {
            if (o == null) return this;
            if (o.take != null) take = o.take;
            if (o.loud != null) loud = o.loud;
            if (o.acting != null) acting = o.acting;
            return this;
        }
        string ILine.type { get => type; set => type = value; }
        double? ILine.take { get => take; set => take = value; }
        double? ILine.loud { get => loud; set => loud = value; }
        double? ILine.wait { get => wait; set => wait = value; }
        string ILine.text { get => text; set => text = value; }
        string ILine.from { get => from; set => from = value; }
        double? ILine.oi { get => oi; set => oi = value; }
        double? ILine.si { get => si; set => si = value; }
        bool? ILine.heard { get => heard; set => heard = value; }
        bool? ILine.urgent { get => urgent; set => urgent = value; }
        double? ILine.dur { get => dur; set => dur = value; }
        double? ILine.rate { get => rate; set => rate = value; }
        string ILine.id { get => id; set => id = value; }
        string ILine.group { get => group; set => group = value; }
        string ILine.who { get => who; set => who = value; }
        string ILine.to { get => to; set => to = value; }
        bool? ILine.over { get => over; set => over = value; }
        string ILine.tag { get => tag; set => tag = value; }
        string ILine.civ { get => civ; set => civ = value; }
        bool? ILine.checkin { get => checkin; set => checkin = value; }
        double? ILine.continuation { get => continuation; set => continuation = value; }
        bool? ILine.spoken { get => spoken; set => spoken = value; }
        string ISpeakerOfE.who { get => who; set => who = value; }
        string ISpeakerOfE.civ { get => civ; set => civ = value; }
        double? ISpeakerOfE.si { get => si; set => si = value; }
    }

    public sealed partial class Feet : ICopy
    {
        public Feet() { }
        public Feet(Feet o)
        {
            if (o == null) return;
            @as = o.@as;
            h = o.h;
        }
        public object Copy() => new Feet(this);
    }

    public sealed partial class Shape28 : ICopy, IExpressionCue, IExpressionBeat
    {
        public Shape28() { }
        public Shape28(Shape28 o)
        {
            if (o == null) return;
            name = o.name;
            from = o.from;
            until = o.until;
            release = o.release;
            level = o.level;
            finish = o.finish;
            challenged = o.challenged;
            held = o.held;
            take = o.take;
        }
        public Shape28(IExpressionCue o)
        {
            if (o == null) return;
            name = o.name;
            from = o.from;
            until = o.until;
            release = o.release;
            level = o.level;
            finish = o.finish;
            challenged = o.challenged;
            held = o.held;
            take = o.take;
        }
        public object Copy() => new Shape28(this);
        string IExpressionCue.name { get => name; set => name = value; }
        double IExpressionCue.from { get => from.Value; set => from = value; }
        double IExpressionCue.until { get => until.Value; set => until = value; }
        double? IExpressionCue.release { get => release; set => release = value; }
        double? IExpressionCue.level { get => level; set => level = value; }
        string IExpressionCue.finish { get => finish; set => finish = value; }
        bool? IExpressionCue.challenged { get => challenged; set => challenged = value; }
        bool? IExpressionCue.held { get => held; set => held = value; }
        string IExpressionCue.take { get => take; set => take = value; }
        IExpressionBeat IExpressionCue.previous { get => default; set => Js.NoField("Shape28", "previous"); }
        string IExpressionBeat.name { get => name; set => name = value; }
        double IExpressionBeat.from { get => from.Value; set => from = value; }
        double IExpressionBeat.until { get => until.Value; set => until = value; }
        double? IExpressionBeat.release { get => release; set => release = value; }
        double? IExpressionBeat.level { get => level; set => level = value; }
        string IExpressionBeat.finish { get => finish; set => finish = value; }
        bool? IExpressionBeat.challenged { get => challenged; set => challenged = value; }
        bool? IExpressionBeat.held { get => held; set => held = value; }
        string IExpressionBeat.take { get => take; set => take = value; }
    }

    public sealed partial class Shape29 : ICopy, IShape29
    {
        public Shape29() { }
        public Shape29(Shape29 o)
        {
            if (o == null) return;
            start = o.start;
            label = o.label;
            intents = o.intents;
            asHappened = o.asHappened;
            unarmed = o.unarmed;
            gun = o.gun;
            style = o.style;
            temper = o.temper;
            fleeTo = o.fleeTo;
            look = o.look;
            exitAfter = o.exitAfter;
            staysInCar = o.staysInCar;
            seat = o.seat;
            onFoot = o.onFoot;
            boltFor = o.boltFor;
            onSight = o.onSight;
            escapeRadio = o.escapeRadio;
            startsDown = o.startsDown;
            slumped = o.slumped;
            brawlWith = o.brawlWith;
        }
        public Shape29(IShape29 o)
        {
            if (o == null) return;
            start = o.start;
            label = o.label;
            intents = o.intents;
            asHappened = o.asHappened;
            unarmed = o.unarmed;
            gun = o.gun;
            style = o.style;
            temper = o.temper;
            fleeTo = o.fleeTo;
            look = o.look;
            exitAfter = o.exitAfter;
            staysInCar = o.staysInCar;
            seat = o.seat;
            onFoot = o.onFoot;
            boltFor = o.boltFor;
            onSight = o.onSight;
            escapeRadio = o.escapeRadio;
            startsDown = o.startsDown;
            slumped = o.slumped;
            brawlWith = o.brawlWith;
        }
        public object Copy() => new Shape29(this);
        string IShape29.start { get => start; set => start = value; }
        string IShape29.label { get => label; set => label = value; }
        IncidentRolesExtrasIntents IShape29.intents { get => intents; set => intents = value; }
        string IShape29.asHappened { get => asHappened; set => asHappened = value; }
        bool? IShape29.unarmed { get => unarmed; set => unarmed = value; }
        string IShape29.gun { get => gun; set => gun = value; }
        string IShape29.style { get => style; set => style = value; }
        string IShape29.temper { get => temper; set => temper = value; }
        string IShape29.fleeTo { get => fleeTo; set => fleeTo = value; }
        IIncidentRolesDriverLook IShape29.look { get => look; set => look = value; }
        List<double> IShape29.exitAfter { get => exitAfter; set => exitAfter = value; }
        bool? IShape29.staysInCar { get => staysInCar; set => staysInCar = value; }
        string IShape29.seat { get => seat; set => seat = value; }
        bool? IShape29.onFoot { get => onFoot; set => onFoot = value; }
        double? IShape29.boltFor { get => boltFor; set => boltFor = value; }
        bool? IShape29.onSight { get => onSight; set => onSight = value; }
        string IShape29.escapeRadio { get => escapeRadio; set => escapeRadio = value; }
        bool? IShape29.startsDown { get => startsDown; set => startsDown = value; }
        bool? IShape29.slumped { get => slumped; set => slumped = value; }
        string IShape29.brawlWith { get => brawlWith; set => brawlWith = value; }
    }
    [OneOf(typeof(Shape29))]
    public interface IShape29 : ICopy
    {
        string start { get; set; }
        string label { get; set; }
        IncidentRolesExtrasIntents intents { get; set; }
        string asHappened { get; set; }
        bool? unarmed { get; set; }
        string gun { get; set; }
        string style { get; set; }
        string temper { get; set; }
        string fleeTo { get; set; }
        IIncidentRolesDriverLook look { get; set; }
        List<double> exitAfter { get; set; }
        bool? staysInCar { get; set; }
        string seat { get; set; }
        bool? onFoot { get; set; }
        double? boltFor { get; set; }
        bool? onSight { get; set; }
        string escapeRadio { get; set; }
        bool? startsDown { get; set; }
        bool? slumped { get; set; }
        string brawlWith { get; set; }
    }

    public sealed partial class PartnerCutsRec : ICopy, IPartnerCutsRec
    {
        public PartnerCutsRec() { }
        public PartnerCutsRec(PartnerCutsRec o)
        {
            if (o == null) return;
            officers = o.officers;
            events = o.events;
            frames = o.frames;
            duration = o.duration;
            civilians = o.civilians;
        }
        public PartnerCutsRec(IPartnerCutsRec o)
        {
            if (o == null) return;
            officers = o.officers;
            events = o.events;
            frames = o.frames;
            duration = o.duration;
            civilians = o.civilians;
        }
        public PartnerCutsRec(Recording o)
        {
            if (o == null) return;
            officers = o.officers;
            events = o.events;
            frames = o.frames;
            duration = o.duration;
            civilians = o.civilians;
        }
        public object Copy() => new PartnerCutsRec(this);
        List<string> IPartnerCutsRec.officers { get => officers; set => officers = value; }
        List<SimEvent> IPartnerCutsRec.events { get => events; set => events = value; }
        List<TypesFrame> IPartnerCutsRec.frames { get => frames; set => frames = value; }
        double IPartnerCutsRec.duration { get => duration; set => duration = value; }
        List<IRecordingCivilians> IPartnerCutsRec.civilians { get => civilians; set => civilians = value; }
    }
    [OneOf(typeof(PartnerCutsRec))]
    public interface IPartnerCutsRec : ICopy
    {
        List<string> officers { get; set; }
        List<SimEvent> events { get; set; }
        List<TypesFrame> frames { get; set; }
        double duration { get; set; }
        List<IRecordingCivilians> civilians { get; set; }
    }

    public sealed partial class StepRisingFindResultWho : ICopy, IBodiesPerson, IStepRisingFindResultWho
    {
        public StepRisingFindResultWho() { }
        public StepRisingFindResultWho(StepRisingFindResultWho o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            pose = o.pose;
        }
        public StepRisingFindResultWho(IStepRisingFindResultWho o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            pose = o.pose;
        }
        public object Copy() => new StepRisingFindResultWho(this);
        Vec3 IBodiesPerson.pos { get => (Vec3)pos; set => pos = value; }
        double IBodiesPerson.yaw { get => yaw; set => yaw = value; }
        double? IBodiesPerson.up { get => default; set => Js.NoField("StepRisingFindResultWho", "up"); }
        object IBodiesPerson.pose { get => pose; set => pose = value; }
        XZ IStepRisingFindResultWho.pos { get => pos; set => pos = value; }
        double IStepRisingFindResultWho.yaw { get => yaw; set => yaw = value; }
        object IStepRisingFindResultWho.pose { get => pose; set => pose = value; }
    }
    [OneOf(typeof(StepRisingFindResultWho))]
    public interface IStepRisingFindResultWho : ICopy, IBodiesPerson
    {
        new XZ pos { get; set; }
        new double yaw { get; set; }
        new object pose { get; set; }
    }

    public sealed partial class JsonCommonQuestions : ICopy
    {
        public JsonCommonQuestions() { }
        public JsonCommonQuestions(JsonCommonQuestions o)
        {
            if (o == null) return;
            id = o.id;
            label = o.label;
            text = o.text;
            gives = o.gives;
            truth = o.truth;
            lie = o.lie;
            opens = o.opens;
            fact = o.fact;
        }
        public object Copy() => new JsonCommonQuestions(this);
    }

    public sealed partial class JsonPersonalitiesPersonalities : ICopy
    {
        public JsonPersonalitiesPersonalities() { }
        public JsonPersonalitiesPersonalities(JsonPersonalitiesPersonalities o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            vibe = o.vibe;
            weight = o.weight;
            mood = o.mood;
            lieOdds = o.lieOdds;
            seatTells = o.seatTells;
            tellEvery = o.tellEvery;
            lines = o.lines;
            foldsOnRecord = o.foldsOnRecord;
            refuseLicense = o.refuseLicense;
        }
        public object Copy() => new JsonPersonalitiesPersonalities(this);
    }

    [OneOf(typeof(JsonPersonalitiesPersonalitiesMood2), typeof(JsonPersonalitiesPersonalitiesMood3), typeof(Mood), typeof(JsonPersonalitiesPersonalitiesMood4), typeof(JsonPersonalitiesPersonalitiesMood5))]
    public interface IJsonPersonalitiesPersonalitiesMood : ICopy
    {
        double fear { get; set; }
        object panic { get; set; }
        object anger { get; set; }
        object deception { get; set; }
    }

    public sealed partial class JsonPersonalitiesPersonalitiesMood2 : ICopy, IJsonPersonalitiesPersonalitiesMood
    {
        public JsonPersonalitiesPersonalitiesMood2() { }
        public JsonPersonalitiesPersonalitiesMood2(JsonPersonalitiesPersonalitiesMood2 o)
        {
            if (o == null) return;
            fear = o.fear;
            panic = o.panic;
            anger = o.anger;
            deception = o.deception;
        }
        public object Copy() => new JsonPersonalitiesPersonalitiesMood2(this);
        double IJsonPersonalitiesPersonalitiesMood.fear { get => fear; set => fear = value; }
        object IJsonPersonalitiesPersonalitiesMood.panic { get => panic; set => panic = (double)value; }
        object IJsonPersonalitiesPersonalitiesMood.anger { get => anger; set => anger = (double)value; }
        object IJsonPersonalitiesPersonalitiesMood.deception { get => deception; set => deception = value; }
    }

    public sealed partial class JsonPersonalitiesPersonalitiesLines : ICopy
    {
        public JsonPersonalitiesPersonalitiesLines() { }
        public JsonPersonalitiesPersonalitiesLines(JsonPersonalitiesPersonalitiesLines o)
        {
            if (o == null) return;
            idle = o.idle;
            @out = o.@out;
            arrest = o.arrest;
            ticket = o.ticket;
            warn = o.warn;
            explain = o.explain;
            recordBad = o.recordBad;
            chatInsult = o.chatInsult;
            chatThanks = o.chatThanks;
            chatSorry = o.chatSorry;
            chatSmall = o.chatSmall;
            licenseRefuse = o.licenseRefuse;
            licenseRelent = o.licenseRelent;
        }
        public object Copy() => new JsonPersonalitiesPersonalitiesLines(this);
    }

    public sealed partial class LevelEnv : ICopy
    {
        public LevelEnv() { }
        public LevelEnv(LevelEnv o)
        {
            if (o == null) return;
            background = o.background;
            fog = o.fog;
            hemi = o.hemi;
            moon = o.moon;
        }
        public object Copy() => new LevelEnv(this);
    }

    public sealed partial class JsonHeardPlacesEntry : ICopy
    {
        public JsonHeardPlacesEntry() { }
        public JsonHeardPlacesEntry(JsonHeardPlacesEntry o)
        {
            if (o == null) return;
            calls = o.calls;
            say = o.say;
        }
        public object Copy() => new JsonHeardPlacesEntry(this);
    }

    public sealed partial class JsonPersonalitiesPersonalitiesWeightRecord : ICopy
    {
        public JsonPersonalitiesPersonalitiesWeightRecord() { }
        public JsonPersonalitiesPersonalitiesWeightRecord(JsonPersonalitiesPersonalitiesWeightRecord o)
        {
            if (o == null) return;
            dui = o.dui;
            warrant = o.warrant;
            stolen = o.stolen;
            clean = o.clean;
            expired = o.expired;
            suspended = o.suspended;
        }
        public object Copy() => new JsonPersonalitiesPersonalitiesWeightRecord(this);
    }

    public sealed partial class JsonPersonalitiesPersonalitiesMood3 : ICopy, IJsonPersonalitiesPersonalitiesMood
    {
        public JsonPersonalitiesPersonalitiesMood3() { }
        public JsonPersonalitiesPersonalitiesMood3(JsonPersonalitiesPersonalitiesMood3 o)
        {
            if (o == null) return;
            anger = o.anger;
            deception = o.deception;
            fear = o.fear;
            panic = o.panic;
        }
        public object Copy() => new JsonPersonalitiesPersonalitiesMood3(this);
        double IJsonPersonalitiesPersonalitiesMood.fear { get => fear; set => fear = value; }
        object IJsonPersonalitiesPersonalitiesMood.panic { get => panic; set => panic = value; }
        object IJsonPersonalitiesPersonalitiesMood.anger { get => anger; set => anger = (double)value; }
        object IJsonPersonalitiesPersonalitiesMood.deception { get => deception; set => deception = (double)value; }
    }

    public sealed partial class Act : ICopy, IActOrPersonAct
    {
        public Act() { }
        public Act(Act o)
        {
            if (o == null) return;
            piece = o.piece;
            set = o.set;
        }
        public object Copy() => new Act(this);
    }

    public sealed partial class ActionSay : ICopy, IActionSay
    {
        public ActionSay() { }
        public ActionSay(ActionSay o)
        {
            if (o == null) return;
            who = o.who;
            text = o.text;
        }
        public ActionSay(IActionSay o)
        {
            if (o == null) return;
            who = o.who;
            text = o.text;
        }
        public object Copy() => new ActionSay(this);
        string IActionSay.who { get => who; set => who = value; }
        string IActionSay.text { get => text; set => text = value; }
    }
    [OneOf(typeof(ActionSay))]
    public interface IActionSay : ICopy
    {
        string who { get; set; }
        string text { get; set; }
    }

    public sealed partial class IncidentSite : ICopy
    {
        public IncidentSite() { }
        public IncidentSite(IncidentSite o)
        {
            if (o == null) return;
            kind = o.kind;
        }
        public object Copy() => new IncidentSite(this);
    }

    public sealed partial class IncidentBriefingRows : ICopy
    {
        public IncidentBriefingRows() { }
        public IncidentBriefingRows(IncidentBriefingRows o)
        {
            if (o == null) return;
            this.k = o.k;
            v = o.v;
        }
        public object Copy() => new IncidentBriefingRows(this);
    }

    public sealed partial class IncidentBriefing : ICopy
    {
        public IncidentBriefing() { }
        public IncidentBriefing(IncidentBriefing o)
        {
            if (o == null) return;
            rows = o.rows;
            caption = o.caption;
        }
        public object Copy() => new IncidentBriefing(this);
    }

    public sealed partial class IncidentRolesDriver : ICopy, IShape29
    {
        public IncidentRolesDriver() { }
        public IncidentRolesDriver(IncidentRolesDriver o)
        {
            if (o == null) return;
            exitAfter = o.exitAfter;
            staysInCar = o.staysInCar;
            seat = o.seat;
            onFoot = o.onFoot;
            label = o.label;
            fleeTo = o.fleeTo;
            boltFor = o.boltFor;
            onSight = o.onSight;
            escapeRadio = o.escapeRadio;
            startsDown = o.startsDown;
            slumped = o.slumped;
            brawlWith = o.brawlWith;
            style = o.style;
            temper = o.temper;
            look = o.look;
        }
        public object Copy() => new IncidentRolesDriver(this);
        string IShape29.start { get => default; set => Js.NoField("IncidentRolesDriver", "start"); }
        string IShape29.label { get => label; set => label = value; }
        IncidentRolesExtrasIntents IShape29.intents { get => default; set => Js.NoField("IncidentRolesDriver", "intents"); }
        string IShape29.asHappened { get => default; set => Js.NoField("IncidentRolesDriver", "asHappened"); }
        bool? IShape29.unarmed { get => default; set => Js.NoField("IncidentRolesDriver", "unarmed"); }
        string IShape29.gun { get => default; set => Js.NoField("IncidentRolesDriver", "gun"); }
        string IShape29.style { get => style; set => style = value; }
        string IShape29.temper { get => temper; set => temper = value; }
        string IShape29.fleeTo { get => fleeTo; set => fleeTo = value; }
        IIncidentRolesDriverLook IShape29.look { get => look; set => look = value; }
        List<double> IShape29.exitAfter { get => exitAfter; set => exitAfter = value; }
        bool? IShape29.staysInCar { get => staysInCar; set => staysInCar = value; }
        string IShape29.seat { get => seat; set => seat = value; }
        bool? IShape29.onFoot { get => onFoot; set => onFoot = value; }
        double? IShape29.boltFor { get => boltFor; set => boltFor = value; }
        bool? IShape29.onSight { get => onSight; set => onSight = value; }
        string IShape29.escapeRadio { get => escapeRadio; set => escapeRadio = value; }
        bool? IShape29.startsDown { get => startsDown; set => startsDown = value; }
        bool? IShape29.slumped { get => slumped; set => slumped = value; }
        string IShape29.brawlWith { get => brawlWith; set => brawlWith = value; }
    }

    public sealed partial class IncidentRolesExtrasIntents : ICopy, IModIntentOddsOdds
    {
        public IncidentRolesExtrasIntents() { }
        public IncidentRolesExtrasIntents(IncidentRolesExtrasIntents o)
        {
            if (o == null) return;
            fight = o.fight;
            comply = o.comply;
            flee = o.flee;
        }
        public object Copy() => new IncidentRolesExtrasIntents(this);
        double IModIntentOddsOdds.fight { get => fight; set => fight = value; }
        double IModIntentOddsOdds.comply { get => comply; set => comply = value; }
        public double? this[string k]
        {
            get
            {
                switch (k)
                {
                    case "fight": return fight;
                    case "comply": return comply;
                    case "flee": return flee;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "fight": fight = value.Value; break;
                    case "comply": comply = value.Value; break;
                    case "flee": flee = value.Value; break;
                    default: throw new Exception("no field " + k + " on IncidentRolesExtrasIntents");
                }
            }
        }
    }

    public sealed partial class IncidentRolesExtrasLook : ICopy, IRecorderLook, ILook, IIncidentRolesDriverLook, IIncidentRolesExtrasLook
    {
        public IncidentRolesExtrasLook() { }
        public IncidentRolesExtrasLook(IncidentRolesExtrasLook o)
        {
            if (o == null) return;
            skin = o.skin;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
            outfit = o.outfit;
            build = o.build;
            hat = o.hat;
            glasses = o.glasses;
            hairdo = o.hairdo;
            old = o.old;
            barefoot = o.barefoot;
            vest = o.vest;
            sex = o.sex;
        }
        public IncidentRolesExtrasLook(IIncidentRolesExtrasLook o)
        {
            if (o == null) return;
            skin = o.skin;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
            outfit = o.outfit;
            build = o.build;
            hat = o.hat;
            glasses = o.glasses;
            hairdo = o.hairdo;
            old = o.old;
            barefoot = o.barefoot;
            vest = o.vest;
            sex = o.sex;
        }
        public IncidentRolesExtrasLook(ILook o)
        {
            if (o == null) return;
            skin = o.skin;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
            outfit = o.outfit;
            build = o.build;
            hat = o.hat;
            glasses = o.glasses;
            hairdo = o.hairdo;
            old = o.old;
            barefoot = o.barefoot;
            sex = o.sex;
        }
        public object Copy() => new IncidentRolesExtrasLook(this);
        public IncidentRolesExtrasLook Assign(IIncidentRolesDriverLook o)
        {
            if (o == null) return this;
            if (o.skin != null) skin = o.skin.Value;
            if (o.top != null) top = o.top.Value;
            if (o.bottom != null) bottom = o.bottom.Value;
            if (o.hair != null) hair = o.hair.Value;
            if (o.outfit != null) outfit = o.outfit;
            if (o.build != null) build = o.build;
            if (o.hat != null) hat = o.hat;
            if (o.glasses != null) glasses = o.glasses;
            if (o.hairdo != null) hairdo = o.hairdo;
            if (o.old != null) old = o.old;
            if (o.barefoot != null) barefoot = o.barefoot;
            if (o.vest != null) vest = o.vest;
            if (o.sex != null) sex = o.sex;
            return this;
        }
        double IRecorderLook.skin { get => skin; set => skin = value; }
        double IRecorderLook.top { get => top; set => top = value; }
        double IRecorderLook.bottom { get => bottom; set => bottom = value; }
        double IRecorderLook.hair { get => hair; set => hair = value; }
        double ILook.skin { get => skin; set => skin = value; }
        double ILook.top { get => top; set => top = value; }
        double ILook.bottom { get => bottom; set => bottom = value; }
        double ILook.hair { get => hair; set => hair = value; }
        string ILook.outfit { get => outfit; set => outfit = value; }
        string ILook.build { get => build; set => build = value; }
        string ILook.hat { get => hat; set => hat = value; }
        bool? ILook.glasses { get => glasses; set => glasses = value; }
        string ILook.hairdo { get => hairdo; set => hairdo = value; }
        bool? ILook.old { get => old; set => old = value; }
        bool? ILook.barefoot { get => barefoot; set => barefoot = value; }
        string ILook.sex { get => sex; set => sex = value; }
        string IIncidentRolesDriverLook.outfit { get => outfit; set => outfit = value; }
        string IIncidentRolesDriverLook.build { get => build; set => build = value; }
        string IIncidentRolesDriverLook.hat { get => hat; set => hat = value; }
        bool? IIncidentRolesDriverLook.glasses { get => glasses; set => glasses = value; }
        string IIncidentRolesDriverLook.hairdo { get => hairdo; set => hairdo = value; }
        bool? IIncidentRolesDriverLook.old { get => old; set => old = value; }
        bool? IIncidentRolesDriverLook.barefoot { get => barefoot; set => barefoot = value; }
        bool? IIncidentRolesDriverLook.vest { get => vest; set => vest = value; }
        string IIncidentRolesDriverLook.sex { get => sex; set => sex = value; }
        double? IIncidentRolesDriverLook.skin { get => skin; set => skin = value.Value; }
        double? IIncidentRolesDriverLook.top { get => top; set => top = value.Value; }
        double? IIncidentRolesDriverLook.bottom { get => bottom; set => bottom = value.Value; }
        double? IIncidentRolesDriverLook.hair { get => hair; set => hair = value.Value; }
        double IIncidentRolesExtrasLook.skin { get => skin; set => skin = value; }
        double IIncidentRolesExtrasLook.top { get => top; set => top = value; }
        double IIncidentRolesExtrasLook.bottom { get => bottom; set => bottom = value; }
        double IIncidentRolesExtrasLook.hair { get => hair; set => hair = value; }
        string IIncidentRolesExtrasLook.outfit { get => outfit; set => outfit = value; }
        string IIncidentRolesExtrasLook.build { get => build; set => build = value; }
        string IIncidentRolesExtrasLook.hat { get => hat; set => hat = value; }
        bool? IIncidentRolesExtrasLook.glasses { get => glasses; set => glasses = value; }
        string IIncidentRolesExtrasLook.hairdo { get => hairdo; set => hairdo = value; }
        bool? IIncidentRolesExtrasLook.old { get => old; set => old = value; }
        bool? IIncidentRolesExtrasLook.barefoot { get => barefoot; set => barefoot = value; }
        bool? IIncidentRolesExtrasLook.vest { get => vest; set => vest = value; }
        string IIncidentRolesExtrasLook.sex { get => sex; set => sex = value; }
    }
    [OneOf(typeof(IncidentRolesExtrasLook))]
    public interface IIncidentRolesExtrasLook : ICopy, IRecorderLook, ILook
    {
        new double skin { get; set; }
        new double top { get; set; }
        new double bottom { get; set; }
        new double hair { get; set; }
        new string outfit { get; set; }
        new string build { get; set; }
        new string hat { get; set; }
        new bool? glasses { get; set; }
        new string hairdo { get; set; }
        new bool? old { get; set; }
        new bool? barefoot { get; set; }
        bool? vest { get; set; }
        new string sex { get; set; }
    }

    public sealed partial class IncidentRolesExtras : ICopy, IShape29
    {
        public IncidentRolesExtras() { }
        public IncidentRolesExtras(IncidentRolesExtras o)
        {
            if (o == null) return;
            start = o.start;
            label = o.label;
            intents = o.intents;
            asHappened = o.asHappened;
            unarmed = o.unarmed;
            gun = o.gun;
            style = o.style;
            temper = o.temper;
            fleeTo = o.fleeTo;
            look = o.look;
        }
        public object Copy() => new IncidentRolesExtras(this);
        string IShape29.start { get => start; set => start = value; }
        string IShape29.label { get => label; set => label = value; }
        IncidentRolesExtrasIntents IShape29.intents { get => intents; set => intents = value; }
        string IShape29.asHappened { get => asHappened; set => asHappened = value; }
        bool? IShape29.unarmed { get => unarmed; set => unarmed = value; }
        string IShape29.gun { get => gun; set => gun = value; }
        string IShape29.style { get => style; set => style = value; }
        string IShape29.temper { get => temper; set => temper = value; }
        string IShape29.fleeTo { get => fleeTo; set => fleeTo = value; }
        IIncidentRolesDriverLook IShape29.look { get => (IIncidentRolesDriverLook)look; set => look = (IIncidentRolesExtrasLook)value; }
        List<double> IShape29.exitAfter { get => default; set => Js.NoField("IncidentRolesExtras", "exitAfter"); }
        bool? IShape29.staysInCar { get => default; set => Js.NoField("IncidentRolesExtras", "staysInCar"); }
        string IShape29.seat { get => default; set => Js.NoField("IncidentRolesExtras", "seat"); }
        bool? IShape29.onFoot { get => default; set => Js.NoField("IncidentRolesExtras", "onFoot"); }
        double? IShape29.boltFor { get => default; set => Js.NoField("IncidentRolesExtras", "boltFor"); }
        bool? IShape29.onSight { get => default; set => Js.NoField("IncidentRolesExtras", "onSight"); }
        string IShape29.escapeRadio { get => default; set => Js.NoField("IncidentRolesExtras", "escapeRadio"); }
        bool? IShape29.startsDown { get => default; set => Js.NoField("IncidentRolesExtras", "startsDown"); }
        bool? IShape29.slumped { get => default; set => Js.NoField("IncidentRolesExtras", "slumped"); }
        string IShape29.brawlWith { get => default; set => Js.NoField("IncidentRolesExtras", "brawlWith"); }
    }

    public sealed partial class IncidentRoles : ICopy, ISceneCastIncRoles
    {
        public IncidentRoles() { }
        public IncidentRoles(IncidentRoles o)
        {
            if (o == null) return;
            driver = o.driver;
            extras = o.extras;
            officer = o.officer;
        }
        public object Copy() => new IncidentRoles(this);
        List<object> ISceneCastIncRoles.extras { get => extras.ConvertAll<object>(x1 => x1); set => extras = value.ConvertAll(x1 => (IncidentRolesExtras)x1); }
    }

    public sealed partial class IncidentAsHappened : ICopy
    {
        public IncidentAsHappened() { }
        public IncidentAsHappened(IncidentAsHappened o)
        {
            if (o == null) return;
            intent = o.intent;
            twists = o.twists;
        }
        public object Copy() => new IncidentAsHappened(this);
    }

    public sealed partial class IncidentBeats : ICopy
    {
        public IncidentBeats() { }
        public IncidentBeats(IncidentBeats o)
        {
            if (o == null) return;
            id = o.id;
            after = o.after;
            requires = o.requires;
        }
        public object Copy() => new IncidentBeats(this);
    }

    public sealed partial class IncidentReachItem : ICopy
    {
        public IncidentReachItem() { }
        public IncidentReachItem(IncidentReachItem o)
        {
            if (o == null) return;
            fight = o.fight;
            comply = o.comply;
            flee = o.flee;
        }
        public object Copy() => new IncidentReachItem(this);
        public string this[string k]
        {
            get
            {
                switch (k)
                {
                    case "fight": return fight;
                    case "comply": return comply;
                    case "flee": return flee;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "fight": fight = value; break;
                    case "comply": comply = value; break;
                    case "flee": flee = value; break;
                    default: throw new Exception("no field " + k + " on IncidentReachItem");
                }
            }
        }
    }

    public sealed partial class IncidentDispatch : ICopy
    {
        public IncidentDispatch() { }
        public IncidentDispatch(IncidentDispatch o)
        {
            if (o == null) return;
            at = o.at;
            text = o.text;
        }
        public object Copy() => new IncidentDispatch(this);
    }

    public sealed partial class CaseWhenCivilians : ICopy
    {
        public CaseWhenCivilians() { }
        public CaseWhenCivilians(CaseWhenCivilians o)
        {
            if (o == null) return;
            id = o.id;
            @is = o.@is;
        }
        public object Copy() => new CaseWhenCivilians(this);
    }

    public sealed partial class CaseWhenExtras : ICopy
    {
        public CaseWhenExtras() { }
        public CaseWhenExtras(CaseWhenExtras o)
        {
            if (o == null) return;
            label = o.label;
            @is = o.@is;
        }
        public object Copy() => new CaseWhenExtras(this);
    }

    public sealed partial class CaseWhenObjectives : ICopy
    {
        public CaseWhenObjectives() { }
        public CaseWhenObjectives(CaseWhenObjectives o)
        {
            if (o == null) return;
            id = o.id;
            @is = o.@is;
        }
        public object Copy() => new CaseWhenObjectives(this);
    }

    public sealed partial class StagePieceOff : ICopy, IStagePieceOff
    {
        public StagePieceOff() { }
        public StagePieceOff(StagePieceOff o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
        }
        public StagePieceOff(IStagePieceOff o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
        }
        public object Copy() => new StagePieceOff(this);
        double? IStagePieceOff.x { get => x; set => x = value; }
        double? IStagePieceOff.y { get => y; set => y = value; }
        double? IStagePieceOff.z { get => z; set => z = value; }
    }
    [OneOf(typeof(StagePieceOff))]
    public interface IStagePieceOff : ICopy
    {
        double? x { get; set; }
        double? y { get; set; }
        double? z { get; set; }
    }

    public sealed partial class StagePieceSolid : ICopy
    {
        public StagePieceSolid() { }
        public StagePieceSolid(StagePieceSolid o)
        {
            if (o == null) return;
            w = o.w;
            h = o.h;
            d = o.d;
        }
        public object Copy() => new StagePieceSolid(this);
    }

    public sealed partial class StagePersonVersions : ICopy
    {
        public StagePersonVersions() { }
        public StagePersonVersions(StagePersonVersions o)
        {
            if (o == null) return;
            hold = o.hold;
            wear = o.wear;
            @do = o.@do;
            arms = o.arms;
        }
        public object Copy() => new StagePersonVersions(this);
    }

    public sealed partial class IncidentCrewSneaks : ICopy
    {
        public IncidentCrewSneaks() { }
        public IncidentCrewSneaks(IncidentCrewSneaks o)
        {
            if (o == null) return;
            who = o.who;
            caught = o.caught;
            after = o.after;
            gone = o.gone;
        }
        public object Copy() => new IncidentCrewSneaks(this);
    }

    public sealed partial class IncidentCrew : ICopy
    {
        public IncidentCrew() { }
        public IncidentCrew(IncidentCrew o)
        {
            if (o == null) return;
            pull = o.pull;
            until = o.until;
            strangers = o.strangers;
            finds = o.finds;
            sneaks = o.sneaks;
        }
        public object Copy() => new IncidentCrew(this);
    }

    public sealed partial class IncidentStopCarRoutes : ICopy
    {
        public IncidentStopCarRoutes() { }
        public IncidentStopCarRoutes(IncidentStopCarRoutes o)
        {
            if (o == null) return;
            ahead = o.ahead;
            top = o.top;
            away = o.away;
        }
        public object Copy() => new IncidentStopCarRoutes(this);
    }

    public sealed partial class IncidentStopCar : ICopy
    {
        public IncidentStopCar() { }
        public IncidentStopCar(IncidentStopCar o)
        {
            if (o == null) return;
            routes = o.routes;
            half = o.half;
        }
        public object Copy() => new IncidentStopCar(this);
    }

    public sealed partial class IncidentPassing : ICopy
    {
        public IncidentPassing() { }
        public IncidentPassing(IncidentPassing o)
        {
            if (o == null) return;
            from = o.from;
            to = o.to;
            top = o.top;
            clear = o.clear;
        }
        public object Copy() => new IncidentPassing(this);
    }

    public sealed partial class IncidentUnitCar : ICopy
    {
        public IncidentUnitCar() { }
        public IncidentUnitCar(IncidentUnitCar o)
        {
            if (o == null) return;
            yaw = o.yaw;
        }
        public object Copy() => new IncidentUnitCar(this);
    }

    public sealed partial class IncidentCritters : ICopy
    {
        public IncidentCritters() { }
        public IncidentCritters(IncidentCritters o)
        {
            if (o == null) return;
            count = o.count;
            up = o.up;
            spots = o.spots;
            from = o.from;
            big = o.big;
            carYaw = o.carYaw;
        }
        public object Copy() => new IncidentCritters(this);
    }

    public sealed partial class IncidentSwarmTargets : ICopy
    {
        public IncidentSwarmTargets() { }
        public IncidentSwarmTargets(IncidentSwarmTargets o)
        {
            if (o == null) return;
            id = o.id;
            kind = o.kind;
            at = o.at;
        }
        public object Copy() => new IncidentSwarmTargets(this);
    }

    public sealed partial class IncidentSwarm : ICopy
    {
        public IncidentSwarm() { }
        public IncidentSwarm(IncidentSwarm o)
        {
            if (o == null) return;
            open = o.open;
            targets = o.targets;
            from = o.from;
            waves = o.waves;
        }
        public object Copy() => new IncidentSwarm(this);
    }

    public sealed partial class IncidentFpvOpenLines : ICopy
    {
        public IncidentFpvOpenLines() { }
        public IncidentFpvOpenLines(IncidentFpvOpenLines o)
        {
            if (o == null) return;
            at = o.at;
            who = o.who;
            text = o.text;
        }
        public object Copy() => new IncidentFpvOpenLines(this);
    }

    public sealed partial class IncidentFpvSwipe : ICopy
    {
        public IncidentFpvSwipe() { }
        public IncidentFpvSwipe(IncidentFpvSwipe o)
        {
            if (o == null) return;
            driver = o.driver;
            extra1 = o.extra1;
        }
        public object Copy() => new IncidentFpvSwipe(this);
        public List<string> this[string k]
        {
            get
            {
                switch (k)
                {
                    case "driver": return driver;
                    case "extra1": return extra1;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "driver": driver = value; break;
                    case "extra1": extra1 = value; break;
                    default: throw new Exception("no field " + k + " on IncidentFpvSwipe");
                }
            }
        }
    }

    public sealed partial class IncidentFpv : ICopy
    {
        public IncidentFpv() { }
        public IncidentFpv(IncidentFpv o)
        {
            if (o == null) return;
            open = o.open;
            tour = o.tour;
            swipe = o.swipe;
            hide = o.hide;
            swat = o.swat;
            netted = o.netted;
            help = o.help;
            haul = o.haul;
            unwind = o.unwind;
            legs = o.legs;
            boot = o.boot;
            hood = o.hood;
            hug = o.hug;
            statue = o.statue;
            shield = o.shield;
            up = o.up;
            sneak = o.sneak;
            split = o.split;
            clash = o.clash;
            net = o.net;
            crash = o.crash;
            spare = o.spare;
            done = o.done;
            loot = o.loot;
        }
        public object Copy() => new IncidentFpv(this);
        public object this[string k]
        {
            get
            {
                switch (k)
                {
                    case "open": return open;
                    case "tour": return tour;
                    case "swipe": return swipe;
                    case "hide": return hide;
                    case "swat": return swat;
                    case "netted": return netted;
                    case "help": return help;
                    case "haul": return haul;
                    case "unwind": return unwind;
                    case "legs": return legs;
                    case "boot": return boot;
                    case "hood": return hood;
                    case "hug": return hug;
                    case "statue": return statue;
                    case "shield": return shield;
                    case "up": return up;
                    case "sneak": return sneak;
                    case "split": return split;
                    case "clash": return clash;
                    case "net": return net;
                    case "crash": return crash;
                    case "spare": return spare;
                    case "done": return done;
                    case "loot": return loot;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "open": open = (IncidentFpvOpen)value; break;
                    case "tour": tour = (List<IncidentFpvOpenLines>)value; break;
                    case "swipe": swipe = (IncidentFpvSwipe)value; break;
                    case "hide": hide = (IncidentFpvSwipe)value; break;
                    case "swat": swat = (IncidentFpvSwipe)value; break;
                    case "netted": netted = (IncidentFpvSwipe)value; break;
                    case "help": help = (IncidentFpvSwipe)value; break;
                    case "haul": haul = (IncidentFpvSwipe)value; break;
                    case "unwind": unwind = (IncidentFpvSwipe)value; break;
                    case "legs": legs = (IncidentFpvSwipe)value; break;
                    case "boot": boot = (IncidentFpvSwipe)value; break;
                    case "hood": hood = (IncidentFpvSwipe)value; break;
                    case "hug": hug = (IncidentFpvSwipe)value; break;
                    case "statue": statue = (IncidentFpvSwipe)value; break;
                    case "shield": shield = (IncidentFpvSwipe)value; break;
                    case "up": up = (IncidentFpvSwipe)value; break;
                    case "sneak": sneak = (IncidentFpvSwipe)value; break;
                    case "split": split = (IncidentFpvSwipe)value; break;
                    case "clash": clash = (List<string>)value; break;
                    case "net": net = (List<string>)value; break;
                    case "crash": crash = (List<string>)value; break;
                    case "spare": spare = (List<string>)value; break;
                    case "done": done = (IncidentFpvDone)value; break;
                    case "loot": loot = (IncidentFpvSwipe)value; break;
                    default: throw new Exception("no field " + k + " on IncidentFpv");
                }
            }
        }
    }

    public sealed partial class LevelEnvFog : ICopy
    {
        public LevelEnvFog() { }
        public LevelEnvFog(LevelEnvFog o)
        {
            if (o == null) return;
            color = o.color;
            density = o.density;
        }
        public object Copy() => new LevelEnvFog(this);
    }

    public sealed partial class LevelEnvHemi : ICopy
    {
        public LevelEnvHemi() { }
        public LevelEnvHemi(LevelEnvHemi o)
        {
            if (o == null) return;
            sky = o.sky;
            ground = o.ground;
            intensity = o.intensity;
        }
        public object Copy() => new LevelEnvHemi(this);
    }

    public sealed partial class LevelEnvMoon : ICopy
    {
        public LevelEnvMoon() { }
        public LevelEnvMoon(LevelEnvMoon o)
        {
            if (o == null) return;
            color = o.color;
            intensity = o.intensity;
            pos = o.pos;
        }
        public object Copy() => new LevelEnvMoon(this);
    }

    public sealed partial class IncidentTwists : ICopy
    {
        public IncidentTwists() { }
        public IncidentTwists(IncidentTwists o)
        {
            if (o == null) return;
            id = o.id;
            odds = o.odds;
            intents = o.intents;
        }
        public object Copy() => new IncidentTwists(this);
    }

    public sealed partial class GradingProcedure : ICopy
    {
        public GradingProcedure() { }
        public GradingProcedure(GradingProcedure o)
        {
            if (o == null) return;
            explain = o.explain;
            weapons = o.weapons;
            search = o.search;
        }
        public object Copy() => new GradingProcedure(this);
        public bool? this[string k]
        {
            get
            {
                switch (k)
                {
                    case "explain": return explain;
                    case "weapons": return weapons;
                    case "search": return search;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "explain": explain = value; break;
                    case "weapons": weapons = value; break;
                    case "search": search = value; break;
                    default: throw new Exception("no field " + k + " on GradingProcedure");
                }
            }
        }
    }

    public sealed partial class GradingExtras : ICopy
    {
        public GradingExtras() { }
        public GradingExtras(GradingExtras o)
        {
            if (o == null) return;
            @event = o.@event;
            text = o.text;
            pts = o.pts;
            where = o.where;
            absent = o.absent;
        }
        public object Copy() => new GradingExtras(this);
    }

    public sealed partial class StoryDefCast : ICopy
    {
        public StoryDefCast() { }
        public StoryDefCast(StoryDefCast o)
        {
            if (o == null) return;
            vars = o.vars;
            id = o.id;
            asHappened = o.asHappened;
            weight = o.weight;
            lies = o.lies;
        }
        public object Copy() => new StoryDefCast(this);
    }

    public sealed partial class SceneNodeFork : ICopy
    {
        public SceneNodeFork() { }
        public SceneNodeFork(SceneNodeFork o)
        {
            if (o == null) return;
            choices = o.choices;
            silence = o.silence;
            duel = o.duel;
        }
        public object Copy() => new SceneNodeFork(this);
    }

    public sealed partial class SceneNodeBranch : ICopy
    {
        public SceneNodeBranch() { }
        public SceneNodeBranch(SceneNodeBranch o)
        {
            if (o == null) return;
            next = o.next;
            @if = o.@if;
        }
        public object Copy() => new SceneNodeBranch(this);
    }

    public sealed partial class SceneScriptAway : ICopy
    {
        public SceneScriptAway() { }
        public SceneScriptAway(SceneScriptAway o)
        {
            if (o == null) return;
            dist = o.dist;
            lines = o.lines;
        }
        public object Copy() => new SceneScriptAway(this);
    }

    public sealed partial class SceneScriptProps : ICopy
    {
        public SceneScriptProps() { }
        public SceneScriptProps(SceneScriptProps o)
        {
            if (o == null) return;
            kind = o.kind;
            at = o.at;
        }
        public object Copy() => new SceneScriptProps(this);
    }

    public sealed partial class IncidentTrip : ICopy
    {
        public IncidentTrip() { }
        public IncidentTrip(IncidentTrip o)
        {
            if (o == null) return;
            range = o.range;
            after_s = o.after_s;
            @throw = o.@throw;
            after = o.after;
        }
        public object Copy() => new IncidentTrip(this);
    }

    public sealed partial class IncidentReal : ICopy
    {
        public IncidentReal() { }
        public IncidentReal(IncidentReal o)
        {
            if (o == null) return;
            blurb = o.blurb;
            basis = o.basis;
            practice = o.practice;
        }
        public object Copy() => new IncidentReal(this);
    }

    public sealed partial class IncidentSerious : ICopy
    {
        public IncidentSerious() { }
        public IncidentSerious(IncidentSerious o)
        {
            if (o == null) return;
            noun = o.noun;
            fates = o.fates;
            cover = o.cover;
            news = o.news;
        }
        public object Copy() => new IncidentSerious(this);
    }

    public sealed partial class LevelResidents : ICopy
    {
        public LevelResidents() { }
        public LevelResidents(LevelResidents o)
        {
            if (o == null) return;
            id = o.id;
            at = o.at;
            yaw = o.yaw;
            seat = o.seat;
            stand = o.stand;
            pose = o.pose;
        }
        public object Copy() => new LevelResidents(this);
    }

    public sealed partial class SiteAdds : ICopy
    {
        public SiteAdds() { }
        public SiteAdds(SiteAdds o)
        {
            if (o == null) return;
            props = o.props;
            solids = o.solids;
            colliders = o.colliders;
            lights = o.lights;
        }
        public object Copy() => new SiteAdds(this);
    }

    public sealed partial class LevelSurfaces : ICopy
    {
        public LevelSurfaces() { }
        public LevelSurfaces(LevelSurfaces o)
        {
            if (o == null) return;
            kind = o.kind;
            area = o.area;
            name = o.name;
        }
        public object Copy() => new LevelSurfaces(this);
    }

    public sealed partial class LevelRoof : ICopy
    {
        public LevelRoof() { }
        public LevelRoof(LevelRoof o)
        {
            if (o == null) return;
            area = o.area;
            drop = o.drop;
        }
        public object Copy() => new LevelRoof(this);
    }

    public sealed partial class LevelTerrain : ICopy
    {
        public LevelTerrain() { }
        public LevelTerrain(LevelTerrain o)
        {
            if (o == null) return;
            at = o.at;
            cell = o.cell;
            heights = o.heights;
        }
        public object Copy() => new LevelTerrain(this);
    }

    public sealed partial class LevelHills : ICopy
    {
        public LevelHills() { }
        public LevelHills(LevelHills o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            rx = o.rx;
            rz = o.rz;
            h = o.h;
        }
        public object Copy() => new LevelHills(this);
    }

    public sealed partial class LevelPlace : ICopy
    {
        public LevelPlace() { }
        public LevelPlace(LevelPlace o)
        {
            if (o == null) return;
            id = o.id;
            level = o.level;
            at = o.at;
            address = o.address;
            kinds = o.kinds;
            district = o.district;
        }
        public object Copy() => new LevelPlace(this);
    }

    public sealed partial class LevelDistricts : ICopy
    {
        public LevelDistricts() { }
        public LevelDistricts(LevelDistricts o)
        {
            if (o == null) return;
            name = o.name;
            radio = o.radio;
        }
        public object Copy() => new LevelDistricts(this);
    }

    public sealed partial class LevelWaits : ICopy
    {
        public LevelWaits() { }
        public LevelWaits(LevelWaits o)
        {
            if (o == null) return;
            at = o.at;
            secs = o.secs;
            pose = o.pose;
            when = o.when;
        }
        public object Copy() => new LevelWaits(this);
    }

    public sealed partial class LevelSounds : ICopy
    {
        public LevelSounds() { }
        public LevelSounds(LevelSounds o)
        {
            if (o == null) return;
            id = o.id;
            at = o.at;
            r = o.r;
            day = o.day;
            night = o.night;
        }
        public object Copy() => new LevelSounds(this);
    }

    public sealed partial class LevelLots : ICopy
    {
        public LevelLots() { }
        public LevelLots(LevelLots o)
        {
            if (o == null) return;
            area = o.area;
            kind = o.kind;
            facing = o.facing;
        }
        public object Copy() => new LevelLots(this);
    }

    public sealed partial class BuildingNotes : ICopy
    {
        public BuildingNotes() { }
        public BuildingNotes(BuildingNotes o)
        {
            if (o == null) return;
            text = o.text;
            at = o.at;
            y = o.y;
            w = o.w;
            h = o.h;
            glow = o.glow;
            side = o.side;
            flicker = o.flicker;
            paint = o.paint;
        }
        public object Copy() => new BuildingNotes(this);
    }

    public sealed partial class LevelLandmarks : ICopy
    {
        public LevelLandmarks() { }
        public LevelLandmarks(LevelLandmarks o)
        {
            if (o == null) return;
            kind = o.kind;
            at = o.at;
            to = o.to;
            rotY = o.rotY;
            h = o.h;
            color = o.color;
            text = o.text;
        }
        public object Copy() => new LevelLandmarks(this);
    }

    public sealed partial class LevelEdges : ICopy
    {
        public LevelEdges() { }
        public LevelEdges(LevelEdges o)
        {
            if (o == null) return;
            kind = o.kind;
            area = o.area;
            at = o.at;
            facing = o.facing;
            text = o.text;
            style = o.style;
        }
        public object Copy() => new LevelEdges(this);
    }

    public sealed partial class CommonDialogueLines : ICopy
    {
        public CommonDialogueLines() { }
        public CommonDialogueLines(CommonDialogueLines o)
        {
            if (o == null) return;
            hesitate = o.hesitate;
            overshare = o.overshare;
            accuseLiar = o.accuseLiar;
            accuseHonest = o.accuseHonest;
            accuseDenies = o.accuseDenies;
            caughtRun = o.caughtRun;
            caughtAngry = o.caughtAngry;
        }
        public object Copy() => new CommonDialogueLines(this);
    }

    public sealed partial class CommonDialogueReactions : ICopy
    {
        public CommonDialogueReactions() { }
        public CommonDialogueReactions(CommonDialogueReactions o)
        {
            if (o == null) return;
            calm = o.calm;
            nervous = o.nervous;
            drunk = o.drunk;
            hostile = o.hostile;
            officer = o.officer;
        }
        public object Copy() => new CommonDialogueReactions(this);
        public List<string> this[string k]
        {
            get
            {
                switch (k)
                {
                    case "calm": return calm;
                    case "nervous": return nervous;
                    case "drunk": return drunk;
                    case "hostile": return hostile;
                    case "officer": return officer;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "calm": calm = value; break;
                    case "nervous": nervous = value; break;
                    case "drunk": drunk = value; break;
                    case "hostile": hostile = value; break;
                    case "officer": officer = value; break;
                    default: throw new Exception("no field " + k + " on CommonDialogueReactions");
                }
            }
        }
    }

    public sealed partial class CommonDialogueChatReplyInsult : ICopy
    {
        public CommonDialogueChatReplyInsult() { }
        public CommonDialogueChatReplyInsult(CommonDialogueChatReplyInsult o)
        {
            if (o == null) return;
            calm = o.calm;
            nervous = o.nervous;
            drunk = o.drunk;
            hostile = o.hostile;
        }
        public object Copy() => new CommonDialogueChatReplyInsult(this);
        public List<string> this[string k]
        {
            get
            {
                switch (k)
                {
                    case "calm": return calm;
                    case "nervous": return nervous;
                    case "drunk": return drunk;
                    case "hostile": return hostile;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "calm": calm = value; break;
                    case "nervous": nervous = value; break;
                    case "drunk": drunk = value; break;
                    case "hostile": hostile = value; break;
                    default: throw new Exception("no field " + k + " on CommonDialogueChatReplyInsult");
                }
            }
        }
    }

    public sealed partial class CommonDialogueChat : ICopy
    {
        public CommonDialogueChat() { }
        public CommonDialogueChat(CommonDialogueChat o)
        {
            if (o == null) return;
            officer = o.officer;
            reply = o.reply;
        }
        public object Copy() => new CommonDialogueChat(this);
    }

    public sealed partial class CommonDialogueButtIn : ICopy
    {
        public CommonDialogueButtIn() { }
        public CommonDialogueButtIn(CommonDialogueButtIn o)
        {
            if (o == null) return;
            hostile = o.hostile;
            drunk = o.drunk;
        }
        public object Copy() => new CommonDialogueButtIn(this);
        public List<string> this[string k]
        {
            get
            {
                switch (k)
                {
                    case "hostile": return hostile;
                    case "drunk": return drunk;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "hostile": hostile = value; break;
                    case "drunk": drunk = value; break;
                    default: throw new Exception("no field " + k + " on CommonDialogueButtIn");
                }
            }
        }
    }

    public sealed partial class CommonDialogueSilence : ICopy
    {
        public CommonDialogueSilence() { }
        public CommonDialogueSilence(CommonDialogueSilence o)
        {
            if (o == null) return;
            liar = o.liar;
            calm = o.calm;
            nervous = o.nervous;
            drunk = o.drunk;
            hostile = o.hostile;
        }
        public object Copy() => new CommonDialogueSilence(this);
        public List<string> this[string k]
        {
            get
            {
                switch (k)
                {
                    case "liar": return liar;
                    case "calm": return calm;
                    case "nervous": return nervous;
                    case "drunk": return drunk;
                    case "hostile": return hostile;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "liar": liar = value; break;
                    case "calm": calm = value; break;
                    case "nervous": nervous = value; break;
                    case "drunk": drunk = value; break;
                    case "hostile": hostile = value; break;
                    default: throw new Exception("no field " + k + " on CommonDialogueSilence");
                }
            }
        }
    }

    public sealed partial class CommonDialogueComments : ICopy
    {
        public CommonDialogueComments() { }
        public CommonDialogueComments(CommonDialogueComments o)
        {
            if (o == null) return;
            drawn = o.drawn;
            backup = o.backup;
            searchClean = o.searchClean;
            goodCop = o.goodCop;
        }
        public object Copy() => new CommonDialogueComments(this);
        public CommonDialogueChatReplyInsult this[string k]
        {
            get
            {
                switch (k)
                {
                    case "drawn": return drawn;
                    case "backup": return backup;
                    case "searchClean": return searchClean;
                    case "goodCop": return goodCop;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "drawn": drawn = value; break;
                    case "backup": backup = value; break;
                    case "searchClean": searchClean = value; break;
                    case "goodCop": goodCop = value; break;
                    default: throw new Exception("no field " + k + " on CommonDialogueComments");
                }
            }
        }
    }

    public sealed partial class CommonDialogueAccuse : ICopy
    {
        public CommonDialogueAccuse() { }
        public CommonDialogueAccuse(CommonDialogueAccuse o)
        {
            if (o == null) return;
            label = o.label;
            text = o.text;
        }
        public object Copy() => new CommonDialogueAccuse(this);
    }

    public sealed partial class QuestionBackAnswers : ICopy
    {
        public QuestionBackAnswers() { }
        public QuestionBackAnswers(QuestionBackAnswers o)
        {
            if (o == null) return;
            label = o.label;
            say = o.say;
            reply = o.reply;
            anger = o.anger;
            panic = o.panic;
            fear = o.fear;
        }
        public object Copy() => new QuestionBackAnswers(this);
    }

    public sealed partial class PersonalityDefWeight : ICopy
    {
        public PersonalityDefWeight() { }
        public PersonalityDefWeight(PersonalityDefWeight o)
        {
            if (o == null) return;
            @base = o.@base;
            intent = o.intent;
            record = o.record;
        }
        public object Copy() => new PersonalityDefWeight(this);
    }

    public sealed partial class PersonalityDefMood : ICopy
    {
        public PersonalityDefMood() { }
        public PersonalityDefMood(PersonalityDefMood o)
        {
            if (o == null) return;
            fear = o.fear;
            anger = o.anger;
            panic = o.panic;
            deception = o.deception;
        }
        public object Copy() => new PersonalityDefMood(this);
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
                    case "fear": fear = value; break;
                    case "anger": anger = value; break;
                    case "panic": panic = value; break;
                    case "deception": deception = value; break;
                    default: throw new Exception("no field " + k + " on PersonalityDefMood");
                }
            }
        }
    }

    public sealed partial class EquipmentPistolDamage : ICopy
    {
        public EquipmentPistolDamage() { }
        public EquipmentPistolDamage(EquipmentPistolDamage o)
        {
            if (o == null) return;
            head = o.head;
            torso = o.torso;
            arm = o.arm;
            leg = o.leg;
        }
        public object Copy() => new EquipmentPistolDamage(this);
        public double? this[string k]
        {
            get
            {
                switch (k)
                {
                    case "head": return head;
                    case "torso": return torso;
                    case "arm": return arm;
                    case "leg": return leg;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "head": head = value.Value; break;
                    case "torso": torso = value.Value; break;
                    case "arm": arm = value.Value; break;
                    case "leg": leg = value.Value; break;
                    default: throw new Exception("no field " + k + " on EquipmentPistolDamage");
                }
            }
        }
    }

    public sealed partial class EquipmentPistol : ICopy
    {
        public EquipmentPistol() { }
        public EquipmentPistol(EquipmentPistol o)
        {
            if (o == null) return;
            magSize = o.magSize;
            mags = o.mags;
            fireInterval = o.fireInterval;
            reloadTime = o.reloadTime;
            reloadReadyAt = o.reloadReadyAt;
            spreadHip = o.spreadHip;
            spreadAim = o.spreadAim;
            spreadMove = o.spreadMove;
            range = o.range;
            damage = o.damage;
        }
        public object Copy() => new EquipmentPistol(this);
    }

    public sealed partial class EquipmentTaser : ICopy
    {
        public EquipmentTaser() { }
        public EquipmentTaser(EquipmentTaser o)
        {
            if (o == null) return;
            spareCartridges = o.spareCartridges;
            range = o.range;
            fireInterval = o.fireInterval;
            reloadTime = o.reloadTime;
            reloadReadyAt = o.reloadReadyAt;
            tasedFor = o.tasedFor;
        }
        public object Copy() => new EquipmentTaser(this);
    }

    public sealed partial class EquipmentPepper : ICopy
    {
        public EquipmentPepper() { }
        public EquipmentPepper(EquipmentPepper o)
        {
            if (o == null) return;
            charges = o.charges;
            range = o.range;
            cone = o.cone;
            fireInterval = o.fireInterval;
        }
        public object Copy() => new EquipmentPepper(this);
    }

    public sealed partial class EquipmentSuspectPistol : ICopy
    {
        public EquipmentSuspectPistol() { }
        public EquipmentSuspectPistol(EquipmentSuspectPistol o)
        {
            if (o == null) return;
            damage = o.damage;
            fireInterval = o.fireInterval;
            baseHit = o.baseHit;
            hitFalloff = o.hitFalloff;
            movingPenalty = o.movingPenalty;
            crouchPenalty = o.crouchPenalty;
            hitRange = o.hitRange;
        }
        public object Copy() => new EquipmentSuspectPistol(this);
    }

    public sealed partial class EquipmentBeanbag : ICopy, IBb
    {
        public EquipmentBeanbag() { }
        public EquipmentBeanbag(EquipmentBeanbag o)
        {
            if (o == null) return;
            shells = o.shells;
            spareShells = o.spareShells;
            fireInterval = o.fireInterval;
            shellTime = o.shellTime;
            spread = o.spread;
            range = o.range;
            knockDownRange = o.knockDownRange;
            downFor = o.downFor;
            headDamage = o.headDamage;
        }
        public object Copy() => new EquipmentBeanbag(this);
        double IBb.shells { get => shells; set => shells = value; }
        double IBb.spareShells { get => spareShells; set => spareShells = value; }
        double IBb.fireInterval { get => fireInterval; set => fireInterval = value; }
        double IBb.shellTime { get => shellTime; set => shellTime = value; }
        double? IBb.spread { get => spread; set => spread = value.Value; }
        double IBb.range { get => range; set => range = value; }
        double? IBb.knockDownRange { get => knockDownRange; set => knockDownRange = value.Value; }
        double? IBb.downFor { get => downFor; set => downFor = value.Value; }
        double? IBb.headDamage { get => headDamage; set => headDamage = value.Value; }
        double? IBb.pellets { get => default; set => Js.NoField("EquipmentBeanbag", "pellets"); }
        double? IBb.cone { get => default; set => Js.NoField("EquipmentBeanbag", "cone"); }
        EquipmentPistolDamage IBb.damage { get => default; set => Js.NoField("EquipmentBeanbag", "damage"); }
        List<double> IBb.falloff { get => default; set => Js.NoField("EquipmentBeanbag", "falloff"); }
        double? IBb.farScale { get => default; set => Js.NoField("EquipmentBeanbag", "farScale"); }
        double? IBb.limbRange { get => default; set => Js.NoField("EquipmentBeanbag", "limbRange"); }
    }

    public sealed partial class EquipmentShotgun : ICopy, IBb
    {
        public EquipmentShotgun() { }
        public EquipmentShotgun(EquipmentShotgun o)
        {
            if (o == null) return;
            shells = o.shells;
            spareShells = o.spareShells;
            fireInterval = o.fireInterval;
            shellTime = o.shellTime;
            pellets = o.pellets;
            cone = o.cone;
            range = o.range;
            damage = o.damage;
            falloff = o.falloff;
            farScale = o.farScale;
            limbRange = o.limbRange;
        }
        public object Copy() => new EquipmentShotgun(this);
        double IBb.shells { get => shells; set => shells = value; }
        double IBb.spareShells { get => spareShells; set => spareShells = value; }
        double IBb.fireInterval { get => fireInterval; set => fireInterval = value; }
        double IBb.shellTime { get => shellTime; set => shellTime = value; }
        double? IBb.spread { get => default; set => Js.NoField("EquipmentShotgun", "spread"); }
        double IBb.range { get => range; set => range = value; }
        double? IBb.knockDownRange { get => default; set => Js.NoField("EquipmentShotgun", "knockDownRange"); }
        double? IBb.downFor { get => default; set => Js.NoField("EquipmentShotgun", "downFor"); }
        double? IBb.headDamage { get => default; set => Js.NoField("EquipmentShotgun", "headDamage"); }
        double? IBb.pellets { get => pellets; set => pellets = value.Value; }
        double? IBb.cone { get => cone; set => cone = value.Value; }
        EquipmentPistolDamage IBb.damage { get => damage; set => damage = value; }
        List<double> IBb.falloff { get => falloff; set => falloff = value; }
        double? IBb.farScale { get => farScale; set => farScale = value.Value; }
        double? IBb.limbRange { get => limbRange; set => limbRange = value.Value; }
    }

    public sealed partial class EquipmentRiflePierce : ICopy
    {
        public EquipmentRiflePierce() { }
        public EquipmentRiflePierce(EquipmentRiflePierce o)
        {
            if (o == null) return;
            tags = o.tags;
            max = o.max;
            keep = o.keep;
        }
        public object Copy() => new EquipmentRiflePierce(this);
    }

    public sealed partial class EquipmentRifle : ICopy
    {
        public EquipmentRifle() { }
        public EquipmentRifle(EquipmentRifle o)
        {
            if (o == null) return;
            magSize = o.magSize;
            mags = o.mags;
            fireInterval = o.fireInterval;
            reloadTime = o.reloadTime;
            reloadReadyAt = o.reloadReadyAt;
            spreadHip = o.spreadHip;
            spreadAim = o.spreadAim;
            spreadMove = o.spreadMove;
            range = o.range;
            damage = o.damage;
            pierce = o.pierce;
        }
        public object Copy() => new EquipmentRifle(this);
    }

    public sealed partial class Shape5 : ICopy
    {
        public Shape5() { }
        public Shape5(Shape5 o)
        {
            if (o == null) return;
            walkOns = o.walkOns;
        }
        public object Copy() => new Shape5(this);
    }

    public sealed partial class Shape12 : ICopy
    {
        public Shape12() { }
        public Shape12(Shape12 o)
        {
            if (o == null) return;
            personalities = o.personalities;
        }
        public object Copy() => new Shape12(this);
    }

    public sealed partial class Shape13 : ICopy
    {
        public Shape13() { }
        public Shape13(Shape13 o)
        {
            if (o == null) return;
            hooks = o.hooks;
        }
        public object Copy() => new Shape13(this);
    }

    public sealed partial class IncidentRolesDriverLook : ICopy, IIncidentRolesExtrasLook, IRecorderLook, ILook, IIncidentRolesDriverLook
    {
        public IncidentRolesDriverLook() { }
        public IncidentRolesDriverLook(IncidentRolesDriverLook o)
        {
            if (o == null) return;
            outfit = o.outfit;
            build = o.build;
            hat = o.hat;
            glasses = o.glasses;
            hairdo = o.hairdo;
            old = o.old;
            barefoot = o.barefoot;
            vest = o.vest;
            sex = o.sex;
            skin = o.skin;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
        }
        public IncidentRolesDriverLook(IIncidentRolesDriverLook o)
        {
            if (o == null) return;
            outfit = o.outfit;
            build = o.build;
            hat = o.hat;
            glasses = o.glasses;
            hairdo = o.hairdo;
            old = o.old;
            barefoot = o.barefoot;
            vest = o.vest;
            sex = o.sex;
            skin = o.skin;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
        }
        public object Copy() => new IncidentRolesDriverLook(this);
        double IIncidentRolesExtrasLook.skin { get => skin.Value; set => skin = value; }
        double IIncidentRolesExtrasLook.top { get => top.Value; set => top = value; }
        double IIncidentRolesExtrasLook.bottom { get => bottom.Value; set => bottom = value; }
        double IIncidentRolesExtrasLook.hair { get => hair.Value; set => hair = value; }
        string IIncidentRolesExtrasLook.outfit { get => outfit; set => outfit = value; }
        string IIncidentRolesExtrasLook.build { get => build; set => build = value; }
        string IIncidentRolesExtrasLook.hat { get => hat; set => hat = value; }
        bool? IIncidentRolesExtrasLook.glasses { get => glasses; set => glasses = value; }
        string IIncidentRolesExtrasLook.hairdo { get => hairdo; set => hairdo = value; }
        bool? IIncidentRolesExtrasLook.old { get => old; set => old = value; }
        bool? IIncidentRolesExtrasLook.barefoot { get => barefoot; set => barefoot = value; }
        bool? IIncidentRolesExtrasLook.vest { get => vest; set => vest = value; }
        string IIncidentRolesExtrasLook.sex { get => sex; set => sex = value; }
        double IRecorderLook.skin { get => skin.Value; set => skin = value; }
        double IRecorderLook.top { get => top.Value; set => top = value; }
        double IRecorderLook.bottom { get => bottom.Value; set => bottom = value; }
        double IRecorderLook.hair { get => hair.Value; set => hair = value; }
        double ILook.skin { get => skin.Value; set => skin = value; }
        double ILook.top { get => top.Value; set => top = value; }
        double ILook.bottom { get => bottom.Value; set => bottom = value; }
        double ILook.hair { get => hair.Value; set => hair = value; }
        string ILook.outfit { get => outfit; set => outfit = value; }
        string ILook.build { get => build; set => build = value; }
        string ILook.hat { get => hat; set => hat = value; }
        bool? ILook.glasses { get => glasses; set => glasses = value; }
        string ILook.hairdo { get => hairdo; set => hairdo = value; }
        bool? ILook.old { get => old; set => old = value; }
        bool? ILook.barefoot { get => barefoot; set => barefoot = value; }
        string ILook.sex { get => sex; set => sex = value; }
        string IIncidentRolesDriverLook.outfit { get => outfit; set => outfit = value; }
        string IIncidentRolesDriverLook.build { get => build; set => build = value; }
        string IIncidentRolesDriverLook.hat { get => hat; set => hat = value; }
        bool? IIncidentRolesDriverLook.glasses { get => glasses; set => glasses = value; }
        string IIncidentRolesDriverLook.hairdo { get => hairdo; set => hairdo = value; }
        bool? IIncidentRolesDriverLook.old { get => old; set => old = value; }
        bool? IIncidentRolesDriverLook.barefoot { get => barefoot; set => barefoot = value; }
        bool? IIncidentRolesDriverLook.vest { get => vest; set => vest = value; }
        string IIncidentRolesDriverLook.sex { get => sex; set => sex = value; }
        double? IIncidentRolesDriverLook.skin { get => skin; set => skin = value; }
        double? IIncidentRolesDriverLook.top { get => top; set => top = value; }
        double? IIncidentRolesDriverLook.bottom { get => bottom; set => bottom = value; }
        double? IIncidentRolesDriverLook.hair { get => hair; set => hair = value; }
    }
    [OneOf(typeof(IncidentRolesDriverLook))]
    public interface IIncidentRolesDriverLook : ICopy, IIncidentRolesExtrasLook, IRecorderLook, ILook
    {
        new string outfit { get; set; }
        new string build { get; set; }
        new string hat { get; set; }
        new bool? glasses { get; set; }
        new string hairdo { get; set; }
        new bool? old { get; set; }
        new bool? barefoot { get; set; }
        new bool? vest { get; set; }
        new string sex { get; set; }
        new double? skin { get; set; }
        new double? top { get; set; }
        new double? bottom { get; set; }
        new double? hair { get; set; }
    }

    public sealed partial class IncidentRolesOfficer : ICopy
    {
        public IncidentRolesOfficer() { }
        public IncidentRolesOfficer(IncidentRolesOfficer o)
        {
            if (o == null) return;
            start = o.start;
        }
        public object Copy() => new IncidentRolesOfficer(this);
    }

    public sealed partial class IncidentBeatsRequires : ICopy
    {
        public IncidentBeatsRequires() { }
        public IncidentBeatsRequires(IncidentBeatsRequires o)
        {
            if (o == null) return;
            states = o.states;
            maxCompliance = o.maxCompliance;
        }
        public object Copy() => new IncidentBeatsRequires(this);
    }

    public sealed partial class IncidentCrewPull : ICopy
    {
        public IncidentCrewPull() { }
        public IncidentCrewPull(IncidentCrewPull o)
        {
            if (o == null) return;
            label = o.label;
            off = o.off;
            back = o.back;
        }
        public object Copy() => new IncidentCrewPull(this);
        public string this[string k]
        {
            get
            {
                switch (k)
                {
                    case "label": return label;
                    case "off": return off;
                    case "back": return back;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "label": label = value; break;
                    case "off": off = value; break;
                    case "back": back = value; break;
                    default: throw new Exception("no field " + k + " on IncidentCrewPull");
                }
            }
        }
    }

    public sealed partial class IncidentCrittersSpots : ICopy
    {
        public IncidentCrittersSpots() { }
        public IncidentCrittersSpots(IncidentCrittersSpots o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            r = o.r;
            n = o.n;
        }
        public object Copy() => new IncidentCrittersSpots(this);
    }

    public sealed partial class IncidentSwarmWaves : ICopy
    {
        public IncidentSwarmWaves() { }
        public IncidentSwarmWaves(IncidentSwarmWaves o)
        {
            if (o == null) return;
            racer = o.racer;
            up = o.up;
            from = o.from;
            bomber = o.bomber;
            boss = o.boss;
        }
        public object Copy() => new IncidentSwarmWaves(this);
    }

    public sealed partial class IncidentFpvOpen : ICopy
    {
        public IncidentFpvOpen() { }
        public IncidentFpvOpen(IncidentFpvOpen o)
        {
            if (o == null) return;
            title = o.title;
            sub = o.sub;
            lines = o.lines;
        }
        public object Copy() => new IncidentFpvOpen(this);
    }

    public sealed partial class IncidentFpvDone : ICopy
    {
        public IncidentFpvDone() { }
        public IncidentFpvDone(IncidentFpvDone o)
        {
            if (o == null) return;
            dropped = o.dropped;
            battery = o.battery;
            netted = o.netted;
        }
        public object Copy() => new IncidentFpvDone(this);
        public List<string> this[string k]
        {
            get
            {
                switch (k)
                {
                    case "dropped": return dropped;
                    case "battery": return battery;
                    case "netted": return netted;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "dropped": dropped = value; break;
                    case "battery": battery = value; break;
                    case "netted": netted = value; break;
                    default: throw new Exception("no field " + k + " on IncidentFpvDone");
                }
            }
        }
    }

    public sealed partial class SceneNodeForkSilence : ICopy
    {
        public SceneNodeForkSilence() { }
        public SceneNodeForkSilence(SceneNodeForkSilence o)
        {
            if (o == null) return;
            after = o.after;
            next = o.next;
        }
        public object Copy() => new SceneNodeForkSilence(this);
    }

    public sealed partial class SceneNodeForkDuel : ICopy
    {
        public SceneNodeForkDuel() { }
        public SceneNodeForkDuel(SceneNodeForkDuel o)
        {
            if (o == null) return;
            tie = o.tie;
        }
        public object Copy() => new SceneNodeForkDuel(this);
    }

    public sealed partial class IncidentTripThrow : ICopy
    {
        public IncidentTripThrow() { }
        public IncidentTripThrow(IncidentTripThrow o)
        {
            if (o == null) return;
            say = o.say;
        }
        public object Copy() => new IncidentTripThrow(this);
    }

    public sealed partial class IncidentTripAfter : ICopy
    {
        public IncidentTripAfter() { }
        public IncidentTripAfter(IncidentTripAfter o)
        {
            if (o == null) return;
            at = o.at;
            say = o.say;
        }
        public object Copy() => new IncidentTripAfter(this);
    }

    public sealed partial class IncidentSeriousFates : ICopy
    {
        public IncidentSeriousFates() { }
        public IncidentSeriousFates(IncidentSeriousFates o)
        {
            if (o == null) return;
            dead = o.dead;
            hurt = o.hurt;
            held = o.held;
            free = o.free;
        }
        public object Copy() => new IncidentSeriousFates(this);
        public string this[string k]
        {
            get
            {
                switch (k)
                {
                    case "dead": return dead;
                    case "hurt": return hurt;
                    case "held": return held;
                    case "free": return free;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "dead": dead = value; break;
                    case "hurt": hurt = value; break;
                    case "held": held = value; break;
                    case "free": free = value; break;
                    default: throw new Exception("no field " + k + " on IncidentSeriousFates");
                }
            }
        }
    }

    public sealed partial class IncidentSeriousCover : ICopy
    {
        public IncidentSeriousCover() { }
        public IncidentSeriousCover(IncidentSeriousCover o)
        {
            if (o == null) return;
            dead = o.dead;
            hurt = o.hurt;
            held = o.held;
            free = o.free;
            bystander = o.bystander;
        }
        public object Copy() => new IncidentSeriousCover(this);
        public string this[string k]
        {
            get
            {
                switch (k)
                {
                    case "dead": return dead;
                    case "hurt": return hurt;
                    case "held": return held;
                    case "free": return free;
                    case "bystander": return bystander;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "dead": dead = value; break;
                    case "hurt": hurt = value; break;
                    case "held": held = value; break;
                    case "free": free = value; break;
                    case "bystander": bystander = value; break;
                    default: throw new Exception("no field " + k + " on IncidentSeriousCover");
                }
            }
        }
    }

    public sealed partial class IncidentSeriousNews : ICopy
    {
        public IncidentSeriousNews() { }
        public IncidentSeriousNews(IncidentSeriousNews o)
        {
            if (o == null) return;
            dead = o.dead;
            hurt = o.hurt;
            held = o.held;
            free = o.free;
        }
        public object Copy() => new IncidentSeriousNews(this);
        public List<string> this[string k]
        {
            get
            {
                switch (k)
                {
                    case "dead": return dead;
                    case "hurt": return hurt;
                    case "held": return held;
                    case "free": return free;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "dead": dead = value; break;
                    case "hurt": hurt = value; break;
                    case "held": held = value; break;
                    case "free": free = value; break;
                    default: throw new Exception("no field " + k + " on IncidentSeriousNews");
                }
            }
        }
    }

    public sealed partial class CommonDialogueChatOfficer : ICopy
    {
        public CommonDialogueChatOfficer() { }
        public CommonDialogueChatOfficer(CommonDialogueChatOfficer o)
        {
            if (o == null) return;
            insult = o.insult;
            thanks = o.thanks;
            sorry = o.sorry;
            small = o.small;
        }
        public object Copy() => new CommonDialogueChatOfficer(this);
        public List<string> this[string k]
        {
            get
            {
                switch (k)
                {
                    case "insult": return insult;
                    case "thanks": return thanks;
                    case "sorry": return sorry;
                    case "small": return small;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "insult": insult = value; break;
                    case "thanks": thanks = value; break;
                    case "sorry": sorry = value; break;
                    case "small": small = value; break;
                    default: throw new Exception("no field " + k + " on CommonDialogueChatOfficer");
                }
            }
        }
    }

    public sealed partial class CommonDialogueChatReply : ICopy
    {
        public CommonDialogueChatReply() { }
        public CommonDialogueChatReply(CommonDialogueChatReply o)
        {
            if (o == null) return;
            insult = o.insult;
            thanks = o.thanks;
            sorry = o.sorry;
            small = o.small;
        }
        public object Copy() => new CommonDialogueChatReply(this);
        public CommonDialogueChatReplyInsult this[string k]
        {
            get
            {
                switch (k)
                {
                    case "insult": return insult;
                    case "thanks": return thanks;
                    case "sorry": return sorry;
                    case "small": return small;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "insult": insult = value; break;
                    case "thanks": thanks = value; break;
                    case "sorry": sorry = value; break;
                    case "small": small = value; break;
                    default: throw new Exception("no field " + k + " on CommonDialogueChatReply");
                }
            }
        }
    }

    public sealed partial class PersonalityDefWeightIntent : ICopy
    {
        public PersonalityDefWeightIntent() { }
        public PersonalityDefWeightIntent(PersonalityDefWeightIntent o)
        {
            if (o == null) return;
            fight = o.fight;
            comply = o.comply;
            flee = o.flee;
        }
        public object Copy() => new PersonalityDefWeightIntent(this);
        public double? this[string k]
        {
            get
            {
                switch (k)
                {
                    case "fight": return fight;
                    case "comply": return comply;
                    case "flee": return flee;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "fight": fight = value; break;
                    case "comply": comply = value; break;
                    case "flee": flee = value; break;
                    default: throw new Exception("no field " + k + " on PersonalityDefWeightIntent");
                }
            }
        }
    }

    public sealed partial class JsonPersonalitiesPersonalitiesWeight : ICopy
    {
        public JsonPersonalitiesPersonalitiesWeight() { }
        public JsonPersonalitiesPersonalitiesWeight(JsonPersonalitiesPersonalitiesWeight o)
        {
            if (o == null) return;
            record = o.record;
            intent = o.intent;
        }
        public object Copy() => new JsonPersonalitiesPersonalitiesWeight(this);
    }

    public sealed partial class JsonPersonalitiesPersonalitiesMood4 : ICopy, IJsonPersonalitiesPersonalitiesMood
    {
        public JsonPersonalitiesPersonalitiesMood4() { }
        public JsonPersonalitiesPersonalitiesMood4(JsonPersonalitiesPersonalitiesMood4 o)
        {
            if (o == null) return;
            fear = o.fear;
            anger = o.anger;
            panic = o.panic;
            deception = o.deception;
        }
        public object Copy() => new JsonPersonalitiesPersonalitiesMood4(this);
        double IJsonPersonalitiesPersonalitiesMood.fear { get => fear; set => fear = value; }
        object IJsonPersonalitiesPersonalitiesMood.panic { get => panic; set => panic = value; }
        object IJsonPersonalitiesPersonalitiesMood.anger { get => anger; set => anger = (double)value; }
        object IJsonPersonalitiesPersonalitiesMood.deception { get => deception; set => deception = value; }
    }

    public sealed partial class JsonPersonalitiesPersonalitiesMood5 : ICopy, IJsonPersonalitiesPersonalitiesMood
    {
        public JsonPersonalitiesPersonalitiesMood5() { }
        public JsonPersonalitiesPersonalitiesMood5(JsonPersonalitiesPersonalitiesMood5 o)
        {
            if (o == null) return;
            fear = o.fear;
            panic = o.panic;
            anger = o.anger;
            deception = o.deception;
        }
        public object Copy() => new JsonPersonalitiesPersonalitiesMood5(this);
        double IJsonPersonalitiesPersonalitiesMood.fear { get => fear; set => fear = value; }
        object IJsonPersonalitiesPersonalitiesMood.panic { get => panic; set => panic = (double)value; }
        object IJsonPersonalitiesPersonalitiesMood.anger { get => anger; set => anger = value; }
        object IJsonPersonalitiesPersonalitiesMood.deception { get => deception; set => deception = value; }
    }

    public sealed partial class CaseWhen : ICopy
    {
        public CaseWhen() { }
        public CaseWhen(CaseWhen o)
        {
            if (o == null) return;
            cuffed = o.cuffed;
            dead = o.dead;
            fled = o.fled;
            officerDown = o.officerDown;
            injured = o.injured;
            shotsMax = o.shotsMax;
            shotsMin = o.shotsMin;
            outcome = o.outcome;
            gradeAtLeast = o.gradeAtLeast;
            gradeAtMost = o.gradeAtMost;
            civilians = o.civilians;
            extras = o.extras;
            objectives = o.objectives;
            flag = o.flag;
        }
        public object Copy() => new CaseWhen(this);
    }

    public sealed partial class Ending : ICopy
    {
        public Ending() { }
        public Ending(Ending o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            text = o.text;
            when = o.when;
        }
        public object Copy() => new Ending(this);
    }

    public sealed partial class CaseDef : ICopy
    {
        public CaseDef() { }
        public CaseDef(CaseDef o)
        {
            if (o == null) return;
            rank = o.rank;
            title = o.title;
            slot = o.slot;
            teaser = o.teaser;
            blurb = o.blurb;
            endings = o.endings;
        }
        public object Copy() => new CaseDef(this);
    }

    public sealed partial class Condition : ICopy
    {
        public Condition() { }
        public Condition(Condition o)
        {
            if (o == null) return;
            @event = o.@event;
            where = o.where;
            count = o.count;
            after = o.after;
            state = o.state;
            near = o.near;
            radius = o.radius;
            who = o.who;
            flag = o.flag;
            all = o.all;
            any = o.any;
            not = o.not;
        }
        public object Copy() => new Condition(this);
    }

    public sealed partial class SharedSchemasAction : ICopy
    {
        public SharedSchemasAction() { }
        public SharedSchemasAction(SharedSchemasAction o)
        {
            if (o == null) return;
            radio = o.radio;
            say = o.say;
            flag = o.flag;
            end = o.end;
            reason = o.reason;
            unlock = o.unlock;
            lift = o.lift;
            send = o.send;
            act = o.act;
        }
        public object Copy() => new SharedSchemasAction(this);
    }

    public sealed partial class SceneScript : ICopy, ISharedSceneShape
    {
        public SceneScript() { }
        public SceneScript(SceneScript o)
        {
            if (o == null) return;
            id = o.id;
            start = o.start;
            nodes = o.nodes;
            with = o.with;
            anyway = o.anyway;
            within = o.within;
            @if = o.@if;
            beside = o.beside;
            when = o.when;
            first = o.first;
            acted = o.acted;
            talk = o.talk;
            orders = o.orders;
            away = o.away;
            close = o.close;
            broken = o.broken;
            ignores = o.ignores;
            stubborn = o.stubborn;
            props = o.props;
        }
        public object Copy() => new SceneScript(this);
        string ISharedSceneShape.start { get => start; set => start = value; }
        List<SceneNode> ISharedSceneShape.nodes { get => nodes; set => nodes = value; }
        Table<object> ISharedSceneShape.props { get => props.With<object>(x1 => x1); set => props = value.With(x2 => (SceneScriptProps)x2); }
        Table<string> ISharedSceneShape.orders { get => orders; set => orders = value; }
    }

    public sealed partial class Objective : ICopy
    {
        public Objective() { }
        public Objective(Objective o)
        {
            if (o == null) return;
            id = o.id;
            text = o.text;
            done = o.done;
            mate = o.mate;
            nudge = o.nudge;
            failed = o.failed;
            optional = o.optional;
            now = o.now;
        }
        public object Copy() => new Objective(this);
    }

    public sealed partial class Trigger : ICopy
    {
        public Trigger() { }
        public Trigger(Trigger o)
        {
            if (o == null) return;
            id = o.id;
            when = o.when;
            @do = o.@do;
        }
        public object Copy() => new Trigger(this);
    }

    public sealed partial class CivilianDef : ICopy, IRecordingCivilians, ISceneCastIncCivilians, IWalksOnDef
    {
        public CivilianDef() { }
        public CivilianDef(CivilianDef o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            start = o.start;
            exit = o.exit;
            odds = o.odds;
            asHappened = o.asHappened;
            sex = o.sex;
            look = o.look;
            twist = o.twist;
            until = o.until;
            say = o.say;
            chance = o.chance;
            gag = o.gag;
            brawls = o.brawls;
            cap = o.cap;
        }
        public CivilianDef(Shape9 o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            odds = o.odds;
            asHappened = o.asHappened;
            sex = o.sex;
            look = o.look;
            until = o.until;
            say = o.say;
            chance = o.chance;
            gag = o.gag;
            brawls = o.brawls;
            cap = o.cap;
        }
        public object Copy() => new CivilianDef(this);
        string IRecordingCivilians.id { get => id; set => id = value; }
        string IRecordingCivilians.name { get => name; set => name = value; }
        string ISceneCastIncCivilians.id { get => id; set => id = value; }
        string IWalksOnDef.id { get => id; set => id = value; }
        double? IWalksOnDef.chance { get => chance; set => chance = value; }
    }

    public sealed partial class Grading : ICopy
    {
        public Grading() { }
        public Grading(Grading o)
        {
            if (o == null) return;
            procedure = o.procedure;
            wording = o.wording;
            goodEndings = o.goodEndings;
            extras = o.extras;
        }
        public object Copy() => new Grading(this);
    }

    public sealed partial class TutorialStep : ICopy
    {
        public TutorialStep() { }
        public TutorialStep(TutorialStep o)
        {
            if (o == null) return;
            id = o.id;
            caption = o.caption;
            say = o.say;
            done = o.done;
            hold = o.hold;
        }
        public object Copy() => new TutorialStep(this);
    }

    public sealed partial class SceneCastInc : ICopy, ISceneCastInc
    {
        public SceneCastInc() { }
        public SceneCastInc(SceneCastInc o)
        {
            if (o == null) return;
            civilians = o.civilians;
            roles = o.roles;
        }
        public SceneCastInc(ISceneCastInc o)
        {
            if (o == null) return;
            civilians = o.civilians;
            roles = o.roles;
        }
        public object Copy() => new SceneCastInc(this);
        List<ISceneCastIncCivilians> ISceneCastInc.civilians { get => civilians; set => civilians = value; }
        ISceneCastIncRoles ISceneCastInc.roles { get => roles; set => roles = value; }
    }
    [OneOf(typeof(SceneCastInc))]
    public interface ISceneCastInc : ICopy
    {
        List<ISceneCastIncCivilians> civilians { get; set; }
        ISceneCastIncRoles roles { get; set; }
    }

    public sealed partial class SceneCastIncCivilians : ICopy, ISceneCastIncCivilians
    {
        public SceneCastIncCivilians() { }
        public SceneCastIncCivilians(SceneCastIncCivilians o)
        {
            if (o == null) return;
            id = o.id;
        }
        public SceneCastIncCivilians(ISceneCastIncCivilians o)
        {
            if (o == null) return;
            id = o.id;
        }
        public object Copy() => new SceneCastIncCivilians(this);
        string ISceneCastIncCivilians.id { get => id; set => id = value; }
    }
    [OneOf(typeof(SceneCastIncCivilians))]
    public interface ISceneCastIncCivilians : ICopy
    {
        string id { get; set; }
    }

    public sealed partial class SceneCastIncRoles : ICopy, ISceneCastIncRoles
    {
        public SceneCastIncRoles() { }
        public SceneCastIncRoles(SceneCastIncRoles o)
        {
            if (o == null) return;
            extras = o.extras;
        }
        public SceneCastIncRoles(ISceneCastIncRoles o)
        {
            if (o == null) return;
            extras = o.extras;
        }
        public object Copy() => new SceneCastIncRoles(this);
        List<object> ISceneCastIncRoles.extras { get => extras; set => extras = value; }
    }
    [OneOf(typeof(SceneCastIncRoles))]
    public interface ISceneCastIncRoles : ICopy
    {
        List<object> extras { get; set; }
    }

    public sealed partial class Equipment : ICopy
    {
        public Equipment() { }
        public Equipment(Equipment o)
        {
            if (o == null) return;
            pistol = o.pistol;
            taser = o.taser;
            pepper = o.pepper;
            suspectPistol = o.suspectPistol;
            beanbag = o.beanbag;
            shotgun = o.shotgun;
            rifle = o.rifle;
        }
        public object Copy() => new Equipment(this);
    }

    public sealed partial class RagdollStyle : ICopy
    {
        public RagdollStyle() { }
        public RagdollStyle(RagdollStyle o)
        {
            if (o == null) return;
            impulse = o.impulse;
            gravity = o.gravity;
            damping = o.damping;
            limitLoose = o.limitLoose;
            bounce = o.bounce;
            spin = o.spin;
            twitch = o.twitch;
            stiffDuration = o.stiffDuration;
            maxSpeed = o.maxSpeed;
            dramaChance = o.dramaChance;
            dramaBoost = o.dramaBoost;
        }
        public object Copy() => new RagdollStyle(this);
    }

    public sealed partial class Level : ICopy, ILevelOrSite
    {
        public Level() { }
        public Level(Level o)
        {
            if (o == null) return;
            id = o.id;
            bounds = o.bounds;
            solids = o.solids;
            colliders = o.colliders;
            props = o.props;
            points = o.points;
            version = o.version;
            residents = o.residents;
            doors = o.doors;
            sites = o.sites;
            env = o.env;
            surfaces = o.surfaces;
            lights = o.lights;
            ground = o.ground;
            roof = o.roof;
            terrain = o.terrain;
            hills = o.hills;
            interior = o.interior;
            place = o.place;
            districts = o.districts;
            routes = o.routes;
            walks = o.walks;
            waits = o.waits;
            sounds = o.sounds;
            lots = o.lots;
            buildings = o.buildings;
            landmarks = o.landmarks;
            edges = o.edges;
            spikePoints = o.spikePoints;
            crashTargets = o.crashTargets;
        }
        public object Copy() => new Level(this);
        string ILevelOrSite.id { get => id; set => id = value; }
        Table<Vec3> ILevelOrSite.points { get => points; set => points = value; }
        public object this[string k]
        {
            get
            {
                switch (k)
                {
                    case "id": return id;
                    case "bounds": return bounds;
                    case "solids": return solids;
                    case "colliders": return colliders;
                    case "props": return props;
                    case "points": return points;
                    case "version": return version;
                    case "residents": return residents;
                    case "doors": return doors;
                    case "sites": return sites;
                    case "env": return env;
                    case "surfaces": return surfaces;
                    case "lights": return lights;
                    case "ground": return ground;
                    case "roof": return roof;
                    case "terrain": return terrain;
                    case "hills": return hills;
                    case "interior": return interior;
                    case "place": return place;
                    case "districts": return districts;
                    case "routes": return routes;
                    case "walks": return walks;
                    case "waits": return waits;
                    case "sounds": return sounds;
                    case "lots": return lots;
                    case "buildings": return buildings;
                    case "landmarks": return landmarks;
                    case "edges": return edges;
                    case "spikePoints": return spikePoints;
                    case "crashTargets": return crashTargets;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "id": id = (string)value; break;
                    case "bounds": bounds = (IAabb)value; break;
                    case "solids": solids = (List<IAabb>)value; break;
                    case "colliders": colliders = (List<Box>)value; break;
                    case "props": props = (List<Prop>)value; break;
                    case "points": points = (Table<Vec3>)value; break;
                    case "version": version = (double?)value; break;
                    case "residents": residents = (List<LevelResidents>)value; break;
                    case "doors": doors = (List<Door>)value; break;
                    case "sites": sites = (List<Site>)value; break;
                    case "env": env = (LevelEnv)value; break;
                    case "surfaces": surfaces = (List<LevelSurfaces>)value; break;
                    case "lights": lights = (List<Light>)value; break;
                    case "ground": ground = (string)value; break;
                    case "roof": roof = (LevelRoof)value; break;
                    case "terrain": terrain = (LevelTerrain)value; break;
                    case "hills": hills = (List<LevelHills>)value; break;
                    case "interior": interior = (Interior)value; break;
                    case "place": place = (List<LevelPlace>)value; break;
                    case "districts": districts = (Table<LevelDistricts>)value; break;
                    case "routes": routes = (List<Walk>)value; break;
                    case "walks": walks = (List<Walk>)value; break;
                    case "waits": waits = (List<LevelWaits>)value; break;
                    case "sounds": sounds = (List<LevelSounds>)value; break;
                    case "lots": lots = (List<LevelLots>)value; break;
                    case "buildings": buildings = (List<Building>)value; break;
                    case "landmarks": landmarks = (List<LevelLandmarks>)value; break;
                    case "edges": edges = (List<LevelEdges>)value; break;
                    case "spikePoints": spikePoints = (List<SpikePoint>)value; break;
                    case "crashTargets": crashTargets = (List<CrashTarget>)value; break;
                    default: throw new Exception("no field " + k + " on Level");
                }
            }
        }
    }

    public sealed partial class Incident : ICopy, ICallKeyInc, ISceneCastIncCivilians, ISceneCastInc, IIsPacedCall, IToneOfInc, IHordeShape, IIncident
    {
        public Incident() { }
        public Incident(Incident o)
        {
            if (o == null) return;
            id = o.id;
            title = o.title;
            mission = o.mission;
            site = o.site;
            level = o.level;
            briefing = o.briefing;
            roles = o.roles;
            intents = o.intents;
            asHappened = o.asHappened;
            beats = o.beats;
            reachItem = o.reachItem;
            dispatch = o.dispatch;
            intro = o.intro;
            from = o.from;
            walkOns = o.walkOns;
            tutorial = o.tutorial;
            @case = o.@case;
            endings = o.endings;
            when = o.when;
            longGun = o.longGun;
            shootout = o.shootout;
            stage = o.stage;
            crew = o.crew;
            stopCar = o.stopCar;
            passing = o.passing;
            unitCar = o.unitCar;
            critters = o.critters;
            swarm = o.swarm;
            fpv = o.fpv;
            place = o.place;
            clock = o.clock;
            env = o.env;
            twists = o.twists;
            maxTwists = o.maxTwists;
            lockedDoors = o.lockedDoors;
            stickyDoors = o.stickyDoors;
            waysOut = o.waysOut;
            commandText = o.commandText;
            radioText = o.radioText;
            lines = o.lines;
            pain = o.pain;
            talk = o.talk;
            radio = o.radio;
            civilians = o.civilians;
            objectives = o.objectives;
            triggers = o.triggers;
            grading = o.grading;
            story = o.story;
            personalities = o.personalities;
            scenes = o.scenes;
            trip = o.trip;
            real = o.real;
            serious = o.serious;
        }
        public Incident(IIncident o)
        {
            if (o == null) return;
            id = o.id;
            title = o.title;
            mission = o.mission;
            site = o.site;
            level = o.level;
            briefing = o.briefing;
            roles = o.roles;
            intents = o.intents;
            asHappened = o.asHappened;
            beats = o.beats;
            reachItem = o.reachItem;
            dispatch = o.dispatch;
            intro = o.intro;
            from = o.from;
            walkOns = o.walkOns;
            tutorial = o.tutorial;
            @case = o.@case;
            endings = o.endings;
            when = o.when;
            longGun = o.longGun;
            shootout = o.shootout;
            stage = o.stage;
            crew = o.crew;
            stopCar = o.stopCar;
            passing = o.passing;
            unitCar = o.unitCar;
            critters = o.critters;
            swarm = o.swarm;
            fpv = o.fpv;
            place = o.place;
            clock = o.clock;
            env = o.env;
            twists = o.twists;
            maxTwists = o.maxTwists;
            lockedDoors = o.lockedDoors;
            stickyDoors = o.stickyDoors;
            waysOut = o.waysOut;
            commandText = o.commandText;
            radioText = o.radioText;
            lines = o.lines;
            pain = o.pain;
            talk = o.talk;
            radio = o.radio;
            civilians = o.civilians;
            objectives = o.objectives;
            triggers = o.triggers;
            grading = o.grading;
            story = o.story;
            personalities = o.personalities;
            scenes = o.scenes;
            trip = o.trip;
            real = o.real;
            serious = o.serious;
        }
        public Incident(Shape8 o)
        {
            if (o == null) return;
            id = o.id;
            title = o.title;
            mission = o.mission;
            site = o.site;
            level = o.level;
            briefing = o.briefing;
            roles = o.roles;
            intents = o.intents;
            asHappened = o.asHappened;
            beats = o.beats;
            reachItem = o.reachItem;
            dispatch = o.dispatch;
            intro = o.intro;
            from = o.from;
            walkOns = o.walkOns;
            tutorial = o.tutorial;
            endings = o.endings;
            when = o.when;
            longGun = o.longGun;
            shootout = o.shootout;
            stage = o.stage;
            crew = o.crew;
            stopCar = o.stopCar;
            passing = o.passing;
            unitCar = o.unitCar;
            critters = o.critters;
            swarm = o.swarm;
            fpv = o.fpv;
            place = o.place;
            clock = o.clock;
            env = o.env;
            twists = o.twists;
            maxTwists = o.maxTwists;
            lockedDoors = o.lockedDoors;
            stickyDoors = o.stickyDoors;
            waysOut = o.waysOut;
            commandText = o.commandText;
            radioText = o.radioText;
            lines = o.lines;
            pain = o.pain;
            talk = o.talk;
            radio = o.radio;
            civilians = o.civilians;
            objectives = o.objectives;
            triggers = o.triggers;
            grading = o.grading;
            story = o.story;
            personalities = o.personalities;
            scenes = o.scenes;
            trip = o.trip;
            real = o.real;
            serious = o.serious;
        }
        public object Copy() => new Incident(this);
        string ICallKeyInc.id { get => id; set => id = value; }
        string ICallKeyInc.from { get => from; set => from = value; }
        string ISceneCastIncCivilians.id { get => id; set => id = value; }
        List<ISceneCastIncCivilians> ISceneCastInc.civilians { get => civilians.ConvertAll<ISceneCastIncCivilians>(x1 => x1); set => civilians = value.ConvertAll(x1 => (CivilianDef)x1); }
        ISceneCastIncRoles ISceneCastInc.roles { get => roles; set => roles = (IncidentRoles)value; }
        object IIsPacedCall.real { get => real; set => real = (IncidentReal)value; }
        string IToneOfInc.id { get => id; set => id = value; }
        object IToneOfInc.@case { get => @case; set => @case = (CaseDef)value; }
        List<IRecordingCivilians> IHordeShape.civilians { get => civilians.ConvertAll<IRecordingCivilians>(x1 => x1); set => civilians = value.ConvertAll(x1 => (CivilianDef)x1); }
        string IIncident.id { get => id; set => id = value; }
        string IIncident.title { get => title; set => title = value; }
        double IIncident.mission { get => mission; set => mission = value; }
        IncidentSite IIncident.site { get => site; set => site = value; }
        string IIncident.level { get => level; set => level = value; }
        IncidentBriefing IIncident.briefing { get => briefing; set => briefing = value; }
        IncidentRoles IIncident.roles { get => roles; set => roles = value; }
        IncidentRolesExtrasIntents IIncident.intents { get => intents; set => intents = value; }
        IncidentAsHappened IIncident.asHappened { get => asHappened; set => asHappened = value; }
        List<IncidentBeats> IIncident.beats { get => beats; set => beats = value; }
        IncidentReachItem IIncident.reachItem { get => reachItem; set => reachItem = value; }
        List<IncidentDispatch> IIncident.dispatch { get => dispatch; set => dispatch = value; }
        string IIncident.intro { get => intro; set => intro = value; }
        string IIncident.from { get => from; set => from = value; }
        bool? IIncident.walkOns { get => walkOns; set => walkOns = value; }
        List<TutorialStep> IIncident.tutorial { get => tutorial; set => tutorial = value; }
        CaseDef IIncident.@case { get => @case; set => @case = value; }
        List<Ending> IIncident.endings { get => endings; set => endings = value; }
        List<string> IIncident.when { get => when; set => when = value; }
        string IIncident.longGun { get => longGun; set => longGun = value; }
        object IIncident.shootout { get => shootout; set => shootout = value; }
        Stage IIncident.stage { get => stage; set => stage = value; }
        IncidentCrew IIncident.crew { get => crew; set => crew = value; }
        IncidentStopCar IIncident.stopCar { get => stopCar; set => stopCar = value; }
        IncidentPassing IIncident.passing { get => passing; set => passing = value; }
        IncidentUnitCar IIncident.unitCar { get => unitCar; set => unitCar = value; }
        IncidentCritters IIncident.critters { get => critters; set => critters = value; }
        IncidentSwarm IIncident.swarm { get => swarm; set => swarm = value; }
        IncidentFpv IIncident.fpv { get => fpv; set => fpv = value; }
        string IIncident.place { get => place; set => place = value; }
        string IIncident.clock { get => clock; set => clock = value; }
        LevelEnv IIncident.env { get => env; set => env = value; }
        List<IncidentTwists> IIncident.twists { get => twists; set => twists = value; }
        double? IIncident.maxTwists { get => maxTwists; set => maxTwists = value; }
        List<string> IIncident.lockedDoors { get => lockedDoors; set => lockedDoors = value; }
        List<string> IIncident.stickyDoors { get => stickyDoors; set => stickyDoors = value; }
        List<string> IIncident.waysOut { get => waysOut; set => waysOut = value; }
        Table<string> IIncident.commandText { get => commandText; set => commandText = value; }
        Table<string> IIncident.radioText { get => radioText; set => radioText = value; }
        Table<List<string>> IIncident.lines { get => lines; set => lines = value; }
        Table<Table<List<string>>> IIncident.pain { get => pain; set => pain = value; }
        List<string> IIncident.talk { get => talk; set => talk = value; }
        List<string> IIncident.radio { get => radio; set => radio = value; }
        List<CivilianDef> IIncident.civilians { get => civilians; set => civilians = value; }
        List<Objective> IIncident.objectives { get => objectives; set => objectives = value; }
        List<Trigger> IIncident.triggers { get => triggers; set => triggers = value; }
        Grading IIncident.grading { get => grading; set => grading = value; }
        StoryDef IIncident.story { get => story; set => story = value; }
        bool? IIncident.personalities { get => personalities; set => personalities = value; }
        List<SceneScript> IIncident.scenes { get => scenes; set => scenes = value; }
        IncidentTrip IIncident.trip { get => trip; set => trip = value; }
        IncidentReal IIncident.real { get => real; set => real = value; }
        IncidentSerious IIncident.serious { get => serious; set => serious = value; }
        object IIncident.this[string k] { get => (object)this.GetField(k); set => this.SetField(k, value); }
        public object this[string k]
        {
            get
            {
                switch (k)
                {
                    case "id": return id;
                    case "title": return title;
                    case "mission": return mission;
                    case "site": return site;
                    case "level": return level;
                    case "briefing": return briefing;
                    case "roles": return roles;
                    case "intents": return intents;
                    case "asHappened": return asHappened;
                    case "beats": return beats;
                    case "reachItem": return reachItem;
                    case "dispatch": return dispatch;
                    case "intro": return intro;
                    case "from": return from;
                    case "walkOns": return walkOns;
                    case "tutorial": return tutorial;
                    case "case": return @case;
                    case "endings": return endings;
                    case "when": return when;
                    case "longGun": return longGun;
                    case "shootout": return shootout;
                    case "stage": return stage;
                    case "crew": return crew;
                    case "stopCar": return stopCar;
                    case "passing": return passing;
                    case "unitCar": return unitCar;
                    case "critters": return critters;
                    case "swarm": return swarm;
                    case "fpv": return fpv;
                    case "place": return place;
                    case "clock": return clock;
                    case "env": return env;
                    case "twists": return twists;
                    case "maxTwists": return maxTwists;
                    case "lockedDoors": return lockedDoors;
                    case "stickyDoors": return stickyDoors;
                    case "waysOut": return waysOut;
                    case "commandText": return commandText;
                    case "radioText": return radioText;
                    case "lines": return lines;
                    case "pain": return pain;
                    case "talk": return talk;
                    case "radio": return radio;
                    case "civilians": return civilians;
                    case "objectives": return objectives;
                    case "triggers": return triggers;
                    case "grading": return grading;
                    case "story": return story;
                    case "personalities": return personalities;
                    case "scenes": return scenes;
                    case "trip": return trip;
                    case "real": return real;
                    case "serious": return serious;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "id": id = (string)value; break;
                    case "title": title = (string)value; break;
                    case "mission": mission = (double)value; break;
                    case "site": site = (IncidentSite)value; break;
                    case "level": level = (string)value; break;
                    case "briefing": briefing = (IncidentBriefing)value; break;
                    case "roles": roles = (IncidentRoles)value; break;
                    case "intents": intents = (IncidentRolesExtrasIntents)value; break;
                    case "asHappened": asHappened = (IncidentAsHappened)value; break;
                    case "beats": beats = (List<IncidentBeats>)value; break;
                    case "reachItem": reachItem = (IncidentReachItem)value; break;
                    case "dispatch": dispatch = (List<IncidentDispatch>)value; break;
                    case "intro": intro = (string)value; break;
                    case "from": from = (string)value; break;
                    case "walkOns": walkOns = (bool?)value; break;
                    case "tutorial": tutorial = (List<TutorialStep>)value; break;
                    case "case": @case = (CaseDef)value; break;
                    case "endings": endings = (List<Ending>)value; break;
                    case "when": when = (List<string>)value; break;
                    case "longGun": longGun = (string)value; break;
                    case "shootout": shootout = value; break;
                    case "stage": stage = (Stage)value; break;
                    case "crew": crew = (IncidentCrew)value; break;
                    case "stopCar": stopCar = (IncidentStopCar)value; break;
                    case "passing": passing = (IncidentPassing)value; break;
                    case "unitCar": unitCar = (IncidentUnitCar)value; break;
                    case "critters": critters = (IncidentCritters)value; break;
                    case "swarm": swarm = (IncidentSwarm)value; break;
                    case "fpv": fpv = (IncidentFpv)value; break;
                    case "place": place = (string)value; break;
                    case "clock": clock = (string)value; break;
                    case "env": env = (LevelEnv)value; break;
                    case "twists": twists = (List<IncidentTwists>)value; break;
                    case "maxTwists": maxTwists = (double?)value; break;
                    case "lockedDoors": lockedDoors = (List<string>)value; break;
                    case "stickyDoors": stickyDoors = (List<string>)value; break;
                    case "waysOut": waysOut = (List<string>)value; break;
                    case "commandText": commandText = (Table<string>)value; break;
                    case "radioText": radioText = (Table<string>)value; break;
                    case "lines": lines = (Table<List<string>>)value; break;
                    case "pain": pain = (Table<Table<List<string>>>)value; break;
                    case "talk": talk = (List<string>)value; break;
                    case "radio": radio = (List<string>)value; break;
                    case "civilians": civilians = (List<CivilianDef>)value; break;
                    case "objectives": objectives = (List<Objective>)value; break;
                    case "triggers": triggers = (List<Trigger>)value; break;
                    case "grading": grading = (Grading)value; break;
                    case "story": story = (StoryDef)value; break;
                    case "personalities": personalities = (bool?)value; break;
                    case "scenes": scenes = (List<SceneScript>)value; break;
                    case "trip": trip = (IncidentTrip)value; break;
                    case "real": real = (IncidentReal)value; break;
                    case "serious": serious = (IncidentSerious)value; break;
                    default: throw new Exception("no field " + k + " on Incident");
                }
            }
        }
    }
    [OneOf(typeof(Incident))]
    public interface IIncident : ICopy, ICallKeyInc, ISceneCastIncCivilians, ISceneCastInc, IIsPacedCall, IToneOfInc, IHordeShape
    {
        new string id { get; set; }
        string title { get; set; }
        double mission { get; set; }
        IncidentSite site { get; set; }
        string level { get; set; }
        IncidentBriefing briefing { get; set; }
        new IncidentRoles roles { get; set; }
        IncidentRolesExtrasIntents intents { get; set; }
        IncidentAsHappened asHappened { get; set; }
        List<IncidentBeats> beats { get; set; }
        IncidentReachItem reachItem { get; set; }
        List<IncidentDispatch> dispatch { get; set; }
        string intro { get; set; }
        new string from { get; set; }
        bool? walkOns { get; set; }
        List<TutorialStep> tutorial { get; set; }
        new CaseDef @case { get; set; }
        List<Ending> endings { get; set; }
        List<string> when { get; set; }
        string longGun { get; set; }
        object shootout { get; set; }
        Stage stage { get; set; }
        IncidentCrew crew { get; set; }
        IncidentStopCar stopCar { get; set; }
        IncidentPassing passing { get; set; }
        IncidentUnitCar unitCar { get; set; }
        IncidentCritters critters { get; set; }
        IncidentSwarm swarm { get; set; }
        IncidentFpv fpv { get; set; }
        string place { get; set; }
        string clock { get; set; }
        LevelEnv env { get; set; }
        List<IncidentTwists> twists { get; set; }
        double? maxTwists { get; set; }
        List<string> lockedDoors { get; set; }
        List<string> stickyDoors { get; set; }
        List<string> waysOut { get; set; }
        Table<string> commandText { get; set; }
        Table<string> radioText { get; set; }
        Table<List<string>> lines { get; set; }
        Table<Table<List<string>>> pain { get; set; }
        List<string> talk { get; set; }
        List<string> radio { get; set; }
        new List<CivilianDef> civilians { get; set; }
        List<Objective> objectives { get; set; }
        List<Trigger> triggers { get; set; }
        Grading grading { get; set; }
        StoryDef story { get; set; }
        bool? personalities { get; set; }
        List<SceneScript> scenes { get; set; }
        IncidentTrip trip { get; set; }
        new IncidentReal real { get; set; }
        IncidentSerious serious { get; set; }
        object this[string k] { get; set; }
    }

    public sealed partial class Site : ICopy, ILevelOrSite
    {
        public Site() { }
        public Site(Site o)
        {
            if (o == null) return;
            id = o.id;
            kinds = o.kinds;
            address = o.address;
            district = o.district;
            points = o.points;
            yaw = o.yaw;
            adds = o.adds;
        }
        public object Copy() => new Site(this);
        string ILevelOrSite.id { get => id; set => id = value; }
        Table<Vec3> ILevelOrSite.points { get => points; set => points = value; }
    }

    [OneOf(typeof(Site), typeof(Level))]
    public interface ILevelOrSite : ICopy
    {
        string id { get; set; }
        Table<Vec3> points { get; set; }
    }

    public sealed partial class MineWear : ICopy, IMineWear
    {
        public MineWear() { }
        public MineWear(MineWear o)
        {
            if (o == null) return;
            skin = o.skin;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
            outfit = o.outfit;
            build = o.build;
            hat = o.hat;
            glasses = o.glasses;
            hairdo = o.hairdo;
            old = o.old;
            barefoot = o.barefoot;
            sex = o.sex;
        }
        public MineWear(IMineWear o)
        {
            if (o == null) return;
            skin = o.skin;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
            outfit = o.outfit;
            build = o.build;
            hat = o.hat;
            glasses = o.glasses;
            hairdo = o.hairdo;
            old = o.old;
            barefoot = o.barefoot;
            sex = o.sex;
        }
        public object Copy() => new MineWear(this);
        double? IMineWear.skin { get => skin; set => skin = value; }
        double? IMineWear.top { get => top; set => top = value; }
        double? IMineWear.bottom { get => bottom; set => bottom = value; }
        double? IMineWear.hair { get => hair; set => hair = value; }
        string IMineWear.outfit { get => outfit; set => outfit = value; }
        string IMineWear.build { get => build; set => build = value; }
        string IMineWear.hat { get => hat; set => hat = value; }
        bool? IMineWear.glasses { get => glasses; set => glasses = value; }
        string IMineWear.hairdo { get => hairdo; set => hairdo = value; }
        bool? IMineWear.old { get => old; set => old = value; }
        bool? IMineWear.barefoot { get => barefoot; set => barefoot = value; }
        string IMineWear.sex { get => sex; set => sex = value; }
    }
    [OneOf(typeof(MineWear))]
    public interface IMineWear : ICopy
    {
        double? skin { get; set; }
        double? top { get; set; }
        double? bottom { get; set; }
        double? hair { get; set; }
        string outfit { get; set; }
        string build { get; set; }
        string hat { get; set; }
        bool? glasses { get; set; }
        string hairdo { get; set; }
        bool? old { get; set; }
        bool? barefoot { get; set; }
        string sex { get; set; }
    }

    public sealed partial class PosedS : ICopy
    {
        public PosedS() { }
        public PosedS(PosedS o)
        {
            if (o == null) return;
            body = o.body;
            arms = o.arms;
            busy = o.busy;
            was = o.was;
            h = o.h;
            to = o.to;
            once = o.once;
            walk = o.walk;
            look = o.look;
            move = o.move;
            face = o.face;
            passing = o.passing;
            attends = o.attends;
            bang = o.bang;
            hears = o.hears;
            beats = o.beats;
            fingers = o.fingers;
            shy = o.shy;
            hidesBack = o.hidesBack;
            twitch = o.twitch;
            hold = o.hold;
            wear = o.wear;
            gaze = o.gaze;
        }
        public object Copy() => new PosedS(this);
    }

    public sealed partial class FireWatchWants : ICopy, ILightFireF
    {
        public FireWatchWants() { }
        public FireWatchWants(FireWatchWants o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            size = o.size;
            cause = o.cause;
        }
        public FireWatchWants(Vec3 o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
        }
        public object Copy() => new FireWatchWants(this);
        double ILightFireF.x { get => x; set => x = value; }
        double ILightFireF.y { get => y; set => y = value; }
        double ILightFireF.z { get => z; set => z = value; }
        string ILightFireF.piece { get => default; set => Js.NoField("FireWatchWants", "piece"); }
        double ILightFireF.size { get => size; set => size = value; }
        string ILightFireF.cause { get => cause; set => cause = value; }
    }

    public sealed partial class CallKeyInc : ICopy, ICallKeyInc
    {
        public CallKeyInc() { }
        public CallKeyInc(CallKeyInc o)
        {
            if (o == null) return;
            id = o.id;
            from = o.from;
        }
        public CallKeyInc(ICallKeyInc o)
        {
            if (o == null) return;
            id = o.id;
            from = o.from;
        }
        public object Copy() => new CallKeyInc(this);
        string ICallKeyInc.id { get => id; set => id = value; }
        string ICallKeyInc.from { get => from; set => from = value; }
    }
    [OneOf(typeof(CallKeyInc))]
    public interface ICallKeyInc : ICopy
    {
        string id { get; set; }
        string from { get; set; }
    }

    public sealed partial class CallTimeIncident : ICopy
    {
        public CallTimeIncident() { }
        public CallTimeIncident(CallTimeIncident o)
        {
            if (o == null) return;
            when = o.when;
            env = o.env;
        }
        public object Copy() => new CallTimeIncident(this);
    }

    public sealed partial class GeometryNowWorld : ICopy, IStopCarW, IParkedCarWorld, IGeometryNowWorld
    {
        public GeometryNowWorld() { }
        public GeometryNowWorld(GeometryNowWorld o)
        {
            if (o == null) return;
            site = o.site;
            level = o.level;
            cars = o.cars;
        }
        public GeometryNowWorld(IGeometryNowWorld o)
        {
            if (o == null) return;
            site = o.site;
            level = o.level;
            cars = o.cars;
        }
        public object Copy() => new GeometryNowWorld(this);
        List<Vehicle> IStopCarW.cars { get => cars; set => cars = value; }
        Site IParkedCarWorld.site { get => site; set => site = value; }
        Level IParkedCarWorld.level { get => level; set => level = value; }
        Site IGeometryNowWorld.site { get => site; set => site = value; }
        Level IGeometryNowWorld.level { get => level; set => level = value; }
        List<Vehicle> IGeometryNowWorld.cars { get => cars; set => cars = value; }
    }
    [OneOf(typeof(GeometryNowWorld))]
    public interface IGeometryNowWorld : ICopy, IStopCarW
    {
        Site site { get; set; }
        Level level { get; set; }
        new List<Vehicle> cars { get; set; }
    }

    public sealed partial class AddP : ICopy
    {
        public AddP() { }
        public AddP(AddP o)
        {
            if (o == null) return;
            look = o.look;
            kind = o.kind;
            needs = o.needs;
            spot = o.spot;
            wall = o.wall;
            acts = o.acts;
            dwell = o.dwell;
            through = o.through;
        }
        public object Copy() => new AddP(this);
        public AddP Assign(SeatOfResult o)
        {
            if (o == null) return this;
            look = o.look;
            spot = o.spot;
            return this;
        }
    }

    public sealed partial class BrokenInWorld : ICopy, IBrokenInWorld
    {
        public BrokenInWorld() { }
        public BrokenInWorld(BrokenInWorld o)
        {
            if (o == null) return;
            glass = o.glass;
        }
        public BrokenInWorld(IBrokenInWorld o)
        {
            if (o == null) return;
            glass = o.glass;
        }
        public object Copy() => new BrokenInWorld(this);
        Table<double?> IBrokenInWorld.glass { get => glass; set => glass = value; }
    }
    [OneOf(typeof(BrokenInWorld))]
    public interface IBrokenInWorld : ICopy
    {
        Table<double?> glass { get; set; }
    }

    public sealed partial class BrokenInC : ICopy, IBrokenInC
    {
        public BrokenInC() { }
        public BrokenInC(BrokenInC o)
        {
            if (o == null) return;
            key = o.key;
            vehicle = o.vehicle;
        }
        public BrokenInC(IBrokenInC o)
        {
            if (o == null) return;
            key = o.key;
            vehicle = o.vehicle;
        }
        public object Copy() => new BrokenInC(this);
        string IBrokenInC.key { get => key; set => key = value; }
        Vehicle IBrokenInC.vehicle { get => vehicle; set => vehicle = value; }
    }
    [OneOf(typeof(BrokenInC))]
    public interface IBrokenInC : ICopy
    {
        string key { get; set; }
        Vehicle vehicle { get; set; }
    }

    public sealed partial class ReelFrameResult : ICopy
    {
        public ReelFrameResult() { }
        public ReelFrameResult(ReelFrameResult o)
        {
            if (o == null) return;
            arms = o.arms;
            reels = o.reels;
            limps = o.limps;
        }
        public object Copy() => new ReelFrameResult(this);
        public ReelFrameResult Assign(ReelsNowResult o)
        {
            if (o == null) return this;
            if (o.reels != null) reels = o.reels;
            return this;
        }
    }

    public sealed partial class ReelsNowResult : ICopy
    {
        public ReelsNowResult() { }
        public ReelsNowResult(ReelsNowResult o)
        {
            if (o == null) return;
            reels = o.reels;
        }
        public object Copy() => new ReelsNowResult(this);
    }

    public sealed partial class CallEndingInc : ICopy
    {
        public CallEndingInc() { }
        public CallEndingInc(CallEndingInc o)
        {
            if (o == null) return;
            endings = o.endings;
            @case = o.@case;
        }
        public object Copy() => new CallEndingInc(this);
    }

    public sealed partial class CollapseDriverH : ICopy, ICollapseDriverH
    {
        public CollapseDriverH() { }
        public CollapseDriverH(CollapseDriverH o)
        {
            if (o == null) return;
            weapon = o.weapon;
            part = o.part;
            zone = o.zone;
            dir = o.dir;
        }
        public CollapseDriverH(ICollapseDriverH o)
        {
            if (o == null) return;
            weapon = o.weapon;
            part = o.part;
            zone = o.zone;
            dir = o.dir;
        }
        public object Copy() => new CollapseDriverH(this);
        string ICollapseDriverH.weapon { get => weapon; set => weapon = value; }
        double ICollapseDriverH.part { get => part; set => part = value; }
        string ICollapseDriverH.zone { get => zone; set => zone = value; }
        Vec3 ICollapseDriverH.dir { get => dir; set => dir = value; }
    }
    [OneOf(typeof(CollapseDriverH))]
    public interface ICollapseDriverH : ICopy
    {
        string weapon { get; set; }
        double part { get; set; }
        string zone { get; set; }
        Vec3 dir { get; set; }
    }

    public sealed partial class StopCarW : ICopy, IStopCarW
    {
        public StopCarW() { }
        public StopCarW(StopCarW o)
        {
            if (o == null) return;
            cars = o.cars;
        }
        public StopCarW(IStopCarW o)
        {
            if (o == null) return;
            cars = o.cars;
        }
        public object Copy() => new StopCarW(this);
        List<Vehicle> IStopCarW.cars { get => cars; set => cars = value; }
    }
    [OneOf(typeof(StopCarW))]
    public interface IStopCarW : ICopy
    {
        List<Vehicle> cars { get; set; }
    }

    public sealed partial class CoverStoryR : ICopy, IHowHeEndedR
    {
        public CoverStoryR() { }
        public CoverStoryR(CoverStoryR o)
        {
            if (o == null) return;
            cuffed = o.cuffed;
            tased = o.tased;
            clock = o.clock;
            truth = o.truth;
            dead = o.dead;
            officerDown = o.officerDown;
            sprayed = o.sprayed;
            fled = o.fled;
            injured = o.injured;
            outcome = o.outcome;
            civilians = o.civilians;
            extras = o.extras;
            objectives = o.objectives;
            bystander = o.bystander;
            news = o.news;
            seed = o.seed;
            officers = o.officers;
            score = o.score;
            you = o.you;
            items = o.items;
            shots = o.shots;
            hits = o.hits;
            mods = o.mods;
            callId = o.callId;
            moodPath = o.moodPath;
            grade = o.grade;
            verdict = o.verdict;
            duration = o.duration;
            cmds = o.cmds;
            pestShots = o.pestShots;
            unjustified = o.unjustified;
            driverShots = o.driverShots;
            flags = o.flags;
            civiliansHitByOfficer = o.civiliansHitByOfficer;
        }
        public object Copy() => new CoverStoryR(this);
        bool IHowHeEndedR.cuffed { get => cuffed; set => cuffed = value; }
        bool IHowHeEndedR.dead { get => dead; set => dead = value; }
        bool IHowHeEndedR.injured { get => injured; set => injured = value; }
    }

    public sealed partial class SpeakerOfE : ICopy, ISpeakerOfE
    {
        public SpeakerOfE() { }
        public SpeakerOfE(SpeakerOfE o)
        {
            if (o == null) return;
            who = o.who;
            civ = o.civ;
            si = o.si;
        }
        public SpeakerOfE(ISpeakerOfE o)
        {
            if (o == null) return;
            who = o.who;
            civ = o.civ;
            si = o.si;
        }
        public object Copy() => new SpeakerOfE(this);
        string ISpeakerOfE.who { get => who; set => who = value; }
        string ISpeakerOfE.civ { get => civ; set => civ = value; }
        double? ISpeakerOfE.si { get => si; set => si = value; }
    }
    [OneOf(typeof(SpeakerOfE))]
    public interface ISpeakerOfE : ICopy
    {
        string who { get; set; }
        string civ { get; set; }
        double? si { get; set; }
    }

    public sealed partial class SeatHeadingD : ICopy, ISeatHeadingD
    {
        public SeatHeadingD() { }
        public SeatHeadingD(SeatHeadingD o)
        {
            if (o == null) return;
            loaded = o.loaded;
        }
        public SeatHeadingD(ISeatHeadingD o)
        {
            if (o == null) return;
            loaded = o.loaded;
        }
        public object Copy() => new SeatHeadingD(this);
        bool? ISeatHeadingD.loaded { get => loaded; set => loaded = value; }
    }
    [OneOf(typeof(SeatHeadingD))]
    public interface ISeatHeadingD : ICopy
    {
        bool? loaded { get; set; }
    }

    public sealed partial class LightFireF : ICopy, ILightFireF
    {
        public LightFireF() { }
        public LightFireF(LightFireF o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            piece = o.piece;
            size = o.size;
            cause = o.cause;
        }
        public LightFireF(ILightFireF o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
            piece = o.piece;
            size = o.size;
            cause = o.cause;
        }
        public LightFireF(Vec3 o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
        }
        public object Copy() => new LightFireF(this);
        double ILightFireF.x { get => x; set => x = value; }
        double ILightFireF.y { get => y; set => y = value; }
        double ILightFireF.z { get => z; set => z = value; }
        string ILightFireF.piece { get => piece; set => piece = value; }
        double ILightFireF.size { get => size; set => size = value; }
        string ILightFireF.cause { get => cause; set => cause = value; }
    }
    [OneOf(typeof(LightFireF))]
    public interface ILightFireF : ICopy
    {
        double x { get; set; }
        double y { get; set; }
        double z { get; set; }
        string piece { get; set; }
        double size { get; set; }
        string cause { get; set; }
    }

    public sealed partial class RollF : ICopy, IRollF
    {
        public RollF() { }
        public RollF(RollF o)
        {
            if (o == null) return;
            dice = o.dice;
        }
        public RollF(IRollF o)
        {
            if (o == null) return;
            dice = o.dice;
        }
        public object Copy() => new RollF(this);
        double IRollF.dice { get => dice; set => dice = value; }
    }
    [OneOf(typeof(RollF))]
    public interface IRollF : ICopy
    {
        double dice { get; set; }
    }

    public sealed partial class HowHeEndedR : ICopy, IHowHeEndedR
    {
        public HowHeEndedR() { }
        public HowHeEndedR(HowHeEndedR o)
        {
            if (o == null) return;
            cuffed = o.cuffed;
            dead = o.dead;
            injured = o.injured;
        }
        public HowHeEndedR(IHowHeEndedR o)
        {
            if (o == null) return;
            cuffed = o.cuffed;
            dead = o.dead;
            injured = o.injured;
        }
        public object Copy() => new HowHeEndedR(this);
        bool IHowHeEndedR.cuffed { get => cuffed; set => cuffed = value; }
        bool IHowHeEndedR.dead { get => dead; set => dead = value; }
        bool IHowHeEndedR.injured { get => injured; set => injured = value; }
    }
    [OneOf(typeof(HowHeEndedR))]
    public interface IHowHeEndedR : ICopy
    {
        bool cuffed { get; set; }
        bool dead { get; set; }
        bool injured { get; set; }
    }

    public sealed partial class LootResult : ICopy
    {
        public LootResult() { }
        public LootResult(LootResult o)
        {
            if (o == null) return;
            at = o.at;
            what = o.what;
        }
        public object Copy() => new LootResult(this);
    }

    public sealed partial class HitParts : ICopy
    {
        public HitParts() { }
        public HitParts(HitParts o)
        {
            if (o == null) return;
            hand = o.hand;
            r = o.r;
            zone = o.zone;
            pivot = o.pivot;
            a = o.a;
            b = o.b;
            rim = o.rim;
        }
        public object Copy() => new HitParts(this);
    }

    public sealed partial class StreetEntry : ICopy
    {
        public StreetEntry() { }
        public StreetEntry(StreetEntry o)
        {
            if (o == null) return;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
            outfit = o.outfit;
            build = o.build;
            hat = o.hat;
            glasses = o.glasses;
            hairdo = o.hairdo;
            old = o.old;
            barefoot = o.barefoot;
        }
        public object Copy() => new StreetEntry(this);
    }

    public sealed partial class GapCar : ICopy, IGapCar
    {
        public GapCar() { }
        public GapCar(GapCar o)
        {
            if (o == null) return;
            half = o.half;
            pos = o.pos;
            yaw = o.yaw;
        }
        public GapCar(IGapCar o)
        {
            if (o == null) return;
            half = o.half;
            pos = o.pos;
            yaw = o.yaw;
        }
        public GapCar(Vehicle o)
        {
            if (o == null) return;
            half = o.half;
            pos = o.pos;
            yaw = o.yaw;
        }
        public object Copy() => new GapCar(this);
        XZ IGapCar.half { get => half; set => half = value; }
        Vec3 IGapCar.pos { get => pos; set => pos = value; }
        double IGapCar.yaw { get => yaw; set => yaw = value; }
    }
    [OneOf(typeof(GapCar))]
    public interface IGapCar : ICopy
    {
        XZ half { get; set; }
        Vec3 pos { get; set; }
        double yaw { get; set; }
    }

    public sealed partial class LifeEntry : ICopy
    {
        public LifeEntry() { }
        public LifeEntry(LifeEntry o)
        {
            if (o == null) return;
            every = o.every;
            first = o.first;
            idle = o.idle;
            faces = o.faces;
            gaze = o.gaze;
        }
        public object Copy() => new LifeEntry(this);
    }

    public sealed partial class ParkedCarWorld : ICopy, IGeometryNowWorld, IStopCarW, IParkedCarWorld
    {
        public ParkedCarWorld() { }
        public ParkedCarWorld(ParkedCarWorld o)
        {
            if (o == null) return;
            site = o.site;
            level = o.level;
        }
        public ParkedCarWorld(IParkedCarWorld o)
        {
            if (o == null) return;
            site = o.site;
            level = o.level;
        }
        public object Copy() => new ParkedCarWorld(this);
        Site IGeometryNowWorld.site { get => site; set => site = value; }
        Level IGeometryNowWorld.level { get => level; set => level = value; }
        List<Vehicle> IGeometryNowWorld.cars { get => default; set => Js.NoField("ParkedCarWorld", "cars"); }
        List<Vehicle> IStopCarW.cars { get => default; set => Js.NoField("ParkedCarWorld", "cars"); }
        Site IParkedCarWorld.site { get => site; set => site = value; }
        Level IParkedCarWorld.level { get => level; set => level = value; }
    }
    [OneOf(typeof(ParkedCarWorld))]
    public interface IParkedCarWorld : ICopy, IGeometryNowWorld
    {
        new Site site { get; set; }
        new Level level { get; set; }
    }

    public sealed partial class ManL : ICopy
    {
        public ManL() { }
        public ManL(ManL o)
        {
            if (o == null) return;
            top = o.top;
            skin = o.skin;
            bottom = o.bottom;
            hair = o.hair;
            outfit = o.outfit;
            build = o.build;
            hat = o.hat;
            glasses = o.glasses;
            hairdo = o.hairdo;
            old = o.old;
            barefoot = o.barefoot;
        }
        public object Copy() => new ManL(this);
        public ManL Assign(Jumpsuit o)
        {
            if (o == null) return this;
            top = o.top;
            bottom = o.bottom;
            outfit = o.outfit;
            return this;
        }
    }

    public sealed partial class MoodCauseRec : ICopy, IMoodCauseRec
    {
        public MoodCauseRec() { }
        public MoodCauseRec(MoodCauseRec o)
        {
            if (o == null) return;
            temper = o.temper;
        }
        public MoodCauseRec(IMoodCauseRec o)
        {
            if (o == null) return;
            temper = o.temper;
        }
        public object Copy() => new MoodCauseRec(this);
        string IMoodCauseRec.temper { get => temper; set => temper = value; }
    }
    [OneOf(typeof(MoodCauseRec))]
    public interface IMoodCauseRec : ICopy
    {
        string temper { get; set; }
    }

    public sealed partial class PatrolGapCalls : ICopy, IPatrolGapCalls
    {
        public PatrolGapCalls() { }
        public PatrolGapCalls(PatrolGapCalls o)
        {
            if (o == null) return;
            kind = o.kind;
            state = o.state;
            startedAt = o.startedAt;
            endedAt = o.endedAt;
        }
        public PatrolGapCalls(IPatrolGapCalls o)
        {
            if (o == null) return;
            kind = o.kind;
            state = o.state;
            startedAt = o.startedAt;
            endedAt = o.endedAt;
        }
        public object Copy() => new PatrolGapCalls(this);
        string IPatrolGapCalls.kind { get => kind; set => kind = value; }
        string IPatrolGapCalls.state { get => state; set => state = value; }
        double? IPatrolGapCalls.startedAt { get => startedAt; set => startedAt = value; }
        double? IPatrolGapCalls.endedAt { get => endedAt; set => endedAt = value; }
    }
    [OneOf(typeof(PatrolGapCalls))]
    public interface IPatrolGapCalls : ICopy
    {
        string kind { get; set; }
        string state { get; set; }
        double? startedAt { get; set; }
        double? endedAt { get; set; }
    }

    public sealed partial class Rest : ICopy
    {
        public Rest() { }
        public Rest(Rest o)
        {
            if (o == null) return;
            radio = o.radio;
            length = o.length;
            chase = o.chase;
            time = o.time;
            home = o.home;
            dozer = o.dozer;
            t = o.t;
            tick = o.tick;
            seed = o.seed;
            opts = o.opts;
            ended = o.ended;
            street = o.street;
            sight = o.sight;
            calls = o.calls;
            nextCallAt = o.nextCallAt;
            nextOnViewAt = o.nextOnViewAt;
            speeder = o.speeder;
            nextSightAt = o.nextSightAt;
            sightsSeen = o.sightsSeen;
            sightsDone = o.sightsDone;
            endReason = o.endReason;
            chaseEnding = o.chaseEnding;
            wrapAt = o.wrapAt;
            bye = o.bye;
            gasFire = o.gasFire;
            skipHeld = o.skipHeld;
            fills = o.fills;
            banterDue = o.banterDue;
        }
        public object Copy() => new Rest(this);
    }

    public sealed partial class Rest2 : ICopy
    {
        public Rest2() { }
        public Rest2(Rest2 o)
        {
            if (o == null) return;
            officer = o.officer;
            arms = o.arms;
            pieces = o.pieces;
            pull = o.pull;
            acting = o.acting;
            act = o.act;
            backup = o.backup;
            driver = o.driver;
            ems = o.ems;
            k9 = o.k9;
            grab = o.grab;
            trip = o.trip;
            fireCrew = o.fireCrew;
            scene = o.scene;
            mess = o.mess;
            pursuit = o.pursuit;
            time = o.time;
            longGunSeen = o.longGunSeen;
            heat = o.heat;
            wildcard = o.wildcard;
            rooms = o.rooms;
            doors = o.doors;
            civilians = o.civilians;
            extras = o.extras;
            strangers = o.strangers;
            mission = o.mission;
            crew = o.crew;
            critters = o.critters;
            swarm = o.swarm;
            fpv = o.fpv;
            twists = o.twists;
            si = o.si;
            smoke = o.smoke;
            rising = o.rising;
            bodies = o.bodies;
            reels = o.reels;
            pile = o.pile;
            domino = o.domino;
            limps = o.limps;
            bleeds = o.bleeds;
            thumps = o.thumps;
            tases = o.tases;
            going = o.going;
            shown = o.shown;
            jolts = o.jolts;
            litter = o.litter;
            stood = o.stood;
            tight = o.tight;
            noPullover = o.noPullover;
            traffic = o.traffic;
            crowd = o.crowd;
            horde = o.horde;
            t = o.t;
            tick = o.tick;
            secretT = o.secretT;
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
            glass = o.glass;
            crashes = o.crashes;
            roadwork = o.roadwork;
            backupRevived = o.backupRevived;
            tries = o.tries;
            equipment = o.equipment;
            intent0 = o.intent0;
            slump0 = o.slump0;
            officers = o.officers;
            oiTag = o.oiTag;
            floor = o.floor;
            groundGun = o.groundGun;
            events = o.events;
            frames = o.frames;
            twistsFired = o.twistsFired;
            grabDone = o.grabDone;
            grabClose = o.grabClose;
            proc = o.proc;
            fires = o.fires;
            fireLines = o.fireLines;
            fireWays = o.fireWays;
            fireWatch = o.fireWatch;
            k9Asked = o.k9Asked;
            told = o.told;
            mayorCallsAt = o.mayorCallsAt;
            drove = o.drove;
            tossed = o.tossed;
        }
        public object Copy() => new Rest2(this);
    }

    public sealed partial class BestFallRecs : ICopy, IBestFallRecs
    {
        public BestFallRecs() { }
        public BestFallRecs(BestFallRecs o)
        {
            if (o == null) return;
            frames = o.frames;
            duration = o.duration;
        }
        public BestFallRecs(IBestFallRecs o)
        {
            if (o == null) return;
            frames = o.frames;
            duration = o.duration;
        }
        public object Copy() => new BestFallRecs(this);
        List<TypesFrame> IBestFallRecs.frames { get => frames; set => frames = value; }
        double IBestFallRecs.duration { get => duration; set => duration = value; }
    }
    [OneOf(typeof(BestFallRecs))]
    public interface IBestFallRecs : ICopy
    {
        List<TypesFrame> frames { get; set; }
        double duration { get; set; }
    }

    public sealed partial class ViewScoreO : ICopy, IViewScoreO
    {
        public ViewScoreO() { }
        public ViewScoreO(ViewScoreO o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            alive = o.alive;
            pitch = o.pitch;
            lying = o.lying;
        }
        public ViewScoreO(IViewScoreO o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            alive = o.alive;
            pitch = o.pitch;
            lying = o.lying;
        }
        public object Copy() => new ViewScoreO(this);
        Vec3 IViewScoreO.pos { get => pos; set => pos = value; }
        double IViewScoreO.yaw { get => yaw; set => yaw = value; }
        bool IViewScoreO.alive { get => alive; set => alive = value; }
        double IViewScoreO.pitch { get => pitch; set => pitch = value; }
        bool? IViewScoreO.lying { get => lying; set => lying = value; }
    }
    [OneOf(typeof(ViewScoreO))]
    public interface IViewScoreO : ICopy
    {
        Vec3 pos { get; set; }
        double yaw { get; set; }
        bool alive { get; set; }
        double pitch { get; set; }
        bool? lying { get; set; }
    }

    public sealed partial class PlanBestRecs : ICopy, IBestFallRecs, IPickMomentsRec
    {
        public PlanBestRecs() { }
        public PlanBestRecs(PlanBestRecs o)
        {
            if (o == null) return;
            events = o.events;
            frames = o.frames;
            duration = o.duration;
        }
        public object Copy() => new PlanBestRecs(this);
        List<TypesFrame> IBestFallRecs.frames { get => frames; set => frames = value; }
        double IBestFallRecs.duration { get => duration; set => duration = value; }
        List<SimEvent> IPickMomentsRec.events { get => events; set => events = value; }
        double IPickMomentsRec.duration { get => duration; set => duration = value; }
    }

    public sealed partial class PickMomentsRec : ICopy, IPickMomentsRec
    {
        public PickMomentsRec() { }
        public PickMomentsRec(PickMomentsRec o)
        {
            if (o == null) return;
            events = o.events;
            duration = o.duration;
        }
        public PickMomentsRec(IPickMomentsRec o)
        {
            if (o == null) return;
            events = o.events;
            duration = o.duration;
        }
        public object Copy() => new PickMomentsRec(this);
        List<SimEvent> IPickMomentsRec.events { get => events; set => events = value; }
        double IPickMomentsRec.duration { get => duration; set => duration = value; }
    }
    [OneOf(typeof(PickMomentsRec))]
    public interface IPickMomentsRec : ICopy
    {
        List<SimEvent> events { get; set; }
        double duration { get; set; }
    }

    public sealed partial class BestSpeedP : ICopy
    {
        public BestSpeedP() { }
        public BestSpeedP(BestSpeedP o)
        {
            if (o == null) return;
            slow = o.slow;
        }
        public object Copy() => new BestSpeedP(this);
    }

    public sealed partial class BestSecondsP : ICopy
    {
        public BestSecondsP() { }
        public BestSecondsP(BestSecondsP o)
        {
            if (o == null) return;
            end = o.end;
            start = o.start;
            slow = o.slow;
        }
        public object Copy() => new BestSecondsP(this);
    }

    public sealed partial class DogCutRec : ICopy, IDogCutRec
    {
        public DogCutRec() { }
        public DogCutRec(DogCutRec o)
        {
            if (o == null) return;
            seed = o.seed;
            events = o.events;
            frames = o.frames;
            duration = o.duration;
        }
        public DogCutRec(IDogCutRec o)
        {
            if (o == null) return;
            seed = o.seed;
            events = o.events;
            frames = o.frames;
            duration = o.duration;
        }
        public object Copy() => new DogCutRec(this);
        double IDogCutRec.seed { get => seed; set => seed = value; }
        List<SimEvent> IDogCutRec.events { get => events; set => events = value; }
        List<TypesFrame> IDogCutRec.frames { get => frames; set => frames = value; }
        double IDogCutRec.duration { get => duration; set => duration = value; }
    }
    [OneOf(typeof(DogCutRec))]
    public interface IDogCutRec : ICopy
    {
        double seed { get; set; }
        List<SimEvent> events { get; set; }
        List<TypesFrame> frames { get; set; }
        double duration { get; set; }
    }
}
