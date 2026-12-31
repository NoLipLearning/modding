// From packages/sim/src/sight.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class SightRulesBody : ICopy, ISeen, ITasedFrameResult, IListAll, IWho2
    {
        public SightRulesBody() { }
        public SightRulesBody(SightRulesBody o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            pose = o.pose;
            gunOut = o.gunOut;
            big = o.big;
            knifeOut = o.knifeOut;
            phoneOut = o.phoneOut;
            cuffs = o.cuffs;
            doorAngle = o.doorAngle;
            inCar = o.inCar;
            seatYaw = o.seatYaw;
            stride = o.stride;
            ragdoll = o.ragdoll;
            lost = o.lost;
            pantsDown = o.pantsDown;
            tased = o.tased;
            face = o.face;
            personality = o.personality;
            expression = o.expression;
            listening = o.listening;
            hold = o.hold;
            wear = o.wear;
            gaze = o.gaze;
            attends = o.attends;
            fingers = o.fingers;
            folded = o.folded;
        }
        public object Copy() => new SightRulesBody(this);
        public SightRulesBody Assign(ITasedFrameResult o)
        {
            if (o == null) return this;
            if (o.tased != null) tased = o.tased;
            return this;
        }
        public SightRulesBody Assign(StageFrame o)
        {
            if (o == null) return this;
            if (o.expression != null) expression = o.expression;
            if (o.hold != null) hold = o.hold;
            if (o.wear != null) wear = o.wear;
            if (o.gaze != null) gaze = o.gaze;
            if (o.attends != null) attends = o.attends;
            if (o.fingers != null) fingers = o.fingers;
            if (o.folded != null) folded = o.folded;
            return this;
        }
        Vec3 ISeen.pos { get => pos; set => pos = value; }
        double ISeen.yaw { get => yaw; set => yaw = value; }
        double? ISeen.up { get => default; set => Js.NoField("SightRulesBody", "up"); }
        TasedFrame ITasedFrameResult.tased { get => tased; set => tased = value; }
        List<double> IListAll.body { get => default; set => Js.NoField("SightRulesBody", "body"); }
        List<double> IListAll.ragdoll { get => ragdoll; set => ragdoll = value; }
        Vec3 IWho2.pos { get => pos; set => pos = value; }
        List<double> IWho2.body { get => default; set => Js.NoField("SightRulesBody", "body"); }
        List<double> IWho2.ragdoll { get => ragdoll; set => ragdoll = value; }
    }

    public sealed partial class Shape23 : ICopy, IShape23
    {
        public Shape23() { }
        public Shape23(Shape23 o)
        {
            if (o == null) return;
            angle = o.angle;
        }
        public Shape23(IShape23 o)
        {
            if (o == null) return;
            angle = o.angle;
        }
        public object Copy() => new Shape23(this);
        double IShape23.angle { get => angle; set => angle = value; }
    }
    [OneOf(typeof(Shape23))]
    public interface IShape23 : ICopy
    {
        double angle { get; set; }
    }

    public sealed partial class Shape24 : ICopy, IShape24
    {
        public Shape24() { }
        public Shape24(Shape24 o)
        {
            if (o == null) return;
            id = o.id;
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
        public Shape24(IShape24 o)
        {
            if (o == null) return;
            id = o.id;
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
        public Shape24(FrameCars o)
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
        public object Copy() => new Shape24(this);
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
        bool? IShape24.hand { get => hand; set => hand = value; }
        double? IShape24.blink { get => blink; set => blink = value; }
        bool? IShape24.mud { get => mud; set => mud = value; }
        double? IShape24.pit { get => pit; set => pit = value; }
        double? IShape24.glass { get => glass; set => glass = value; }
        bool? IShape24.stopped { get => stopped; set => stopped = value; }
        double? IShape24.window { get => window; set => window = value; }
        bool? IShape24.hirail { get => hirail; set => hirail = value; }
        bool? IShape24.suv { get => suv; set => suv = value; }
        double? IShape24.rear { get => rear; set => rear = value; }
        List<double> IShape24.leaves { get => leaves; set => leaves = value; }
        double? IShape24.wreck { get => wreck; set => wreck = value; }
        double? IShape24.trunkAt { get => trunkAt; set => trunkAt = value; }
        double? IShape24.strips { get => strips; set => strips = value; }
    }
    [OneOf(typeof(Shape24))]
    public interface IShape24 : ICopy
    {
        string id { get; set; }
        Vec3 pos { get; set; }
        double yaw { get; set; }
        bool lights { get; set; }
        bool siren { get; set; }
        double speed { get; set; }
        bool police { get; set; }
        double? color { get; set; }
        bool? ambulance { get; set; }
        bool? engine { get; set; }
        double? flats { get; set; }
        double? wear { get; set; }
        List<VehicleDents> dents { get; set; }
        double? drift { get; set; }
        bool? hand { get; set; }
        double? blink { get; set; }
        bool? mud { get; set; }
        double? pit { get; set; }
        double? glass { get; set; }
        bool? stopped { get; set; }
        double? window { get; set; }
        bool? hirail { get; set; }
        bool? suv { get; set; }
        double? rear { get; set; }
        List<double> leaves { get; set; }
        double? wreck { get; set; }
        double? trunkAt { get; set; }
        double? strips { get; set; }
    }
}
