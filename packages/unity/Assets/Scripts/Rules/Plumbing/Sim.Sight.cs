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

    public sealed partial class Shape23 : ICopy
    {
        public Shape23() { }
        public Shape23(Shape23 o)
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
        public Shape23(FrameCars o)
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
        public object Copy() => new Shape23(this);
    }
}
