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

    public sealed partial class Shape25 : ICopy, IShape25
    {
        public Shape25() { }
        public Shape25(Shape25 o)
        {
            if (o == null) return;
            angle = o.angle;
        }
        public Shape25(IShape25 o)
        {
            if (o == null) return;
            angle = o.angle;
        }
        public object Copy() => new Shape25(this);
        double IShape25.angle { get => angle; set => angle = value; }
    }
    [OneOf(typeof(Shape25))]
    public interface IShape25 : ICopy
    {
        double angle { get; set; }
    }

    public sealed partial class Shape26 : ICopy, IShape26
    {
        public Shape26() { }
        public Shape26(Shape26 o)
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
        public Shape26(IShape26 o)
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
        public Shape26(FrameCars o)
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
        public object Copy() => new Shape26(this);
        string IShape26.id { get => id; set => id = value; }
        Vec3 IShape26.pos { get => pos; set => pos = value; }
        double IShape26.yaw { get => yaw; set => yaw = value; }
        bool IShape26.lights { get => lights; set => lights = value; }
        bool IShape26.siren { get => siren; set => siren = value; }
        double IShape26.speed { get => speed; set => speed = value; }
        bool IShape26.police { get => police; set => police = value; }
        double? IShape26.color { get => color; set => color = value; }
        bool? IShape26.ambulance { get => ambulance; set => ambulance = value; }
        bool? IShape26.engine { get => engine; set => engine = value; }
        double? IShape26.flats { get => flats; set => flats = value; }
        double? IShape26.wear { get => wear; set => wear = value; }
        List<VehicleDents> IShape26.dents { get => dents; set => dents = value; }
        double? IShape26.drift { get => drift; set => drift = value; }
        bool? IShape26.hand { get => hand; set => hand = value; }
        double? IShape26.blink { get => blink; set => blink = value; }
        bool? IShape26.mud { get => mud; set => mud = value; }
        double? IShape26.pit { get => pit; set => pit = value; }
        double? IShape26.glass { get => glass; set => glass = value; }
        bool? IShape26.stopped { get => stopped; set => stopped = value; }
        double? IShape26.window { get => window; set => window = value; }
        bool? IShape26.hirail { get => hirail; set => hirail = value; }
        bool? IShape26.suv { get => suv; set => suv = value; }
        double? IShape26.rear { get => rear; set => rear = value; }
        List<double> IShape26.leaves { get => leaves; set => leaves = value; }
        double? IShape26.wreck { get => wreck; set => wreck = value; }
        double? IShape26.trunkAt { get => trunkAt; set => trunkAt = value; }
        double? IShape26.strips { get => strips; set => strips = value; }
    }
    [OneOf(typeof(Shape26))]
    public interface IShape26 : ICopy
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
