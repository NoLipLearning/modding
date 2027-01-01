// From packages/sim/src/others.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class OtherBody : ICopy, IStageBody, IPlacedStage, IAlightPStage
    {
        public OtherBody() { }
        public OtherBody(OtherBody o)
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
            key = o.key;
            since = o.since;
            turn = o.turn;
            hands = o.hands;
            hp = o.hp;
            next = o.next;
        }
        public object Copy() => new OtherBody(this);
        string IStageBody.body { get => body; set => body = value; }
        string IStageBody.arms { get => arms; set => arms = value; }
        bool IStageBody.busy { get => busy; set => busy = value; }
        StageBodyWas IStageBody.was { get => was; set => was = value; }
        double? IStageBody.h { get => h; set => h = value; }
        string IStageBody.to { get => to; set => to = value; }
        StageBodyOnce IStageBody.once { get => once; set => once = value; }
        StageBodyWalk IStageBody.walk { get => walk; set => walk = value; }
        StageBodyLook IStageBody.look { get => look; set => look = value; }
        StageBodyMove IStageBody.move { get => move; set => move = value; }
        IExpressionCue IStageBody.face { get => face; set => face = value; }
        StageBodyPassing IStageBody.passing { get => passing; set => passing = value; }
        bool? IStageBody.attends { get => attends; set => attends = value; }
        bool? IStageBody.bang { get => bang; set => bang = value; }
        StageBodyHears IStageBody.hears { get => hears; set => hears = value; }
        List<Doing> IStageBody.beats { get => beats; set => beats = value; }
        List<string> IStageBody.fingers { get => fingers; set => fingers = value; }
        bool? IStageBody.shy { get => shy; set => shy = value; }
        bool? IStageBody.hidesBack { get => hidesBack; set => hidesBack = value; }
        double? IStageBody.twitch { get => twitch; set => twitch = value; }
        string IStageBody.hold { get => hold; set => hold = value; }
        List<string> IStageBody.wear { get => wear; set => wear = value; }
        XZ IStageBody.gaze { get => gaze; set => gaze = value; }
        object IStageBody.this[string k] { get => (object)this.GetField(k); set => this.SetField(k, value); }
        string IPlacedStage.body { get => body; set => body = value; }
        object IPlacedStage.move { get => move; set => move = (StageBodyMove)value; }
        List<string> IAlightPStage.wear { get => wear; set => wear = value; }
    }

    public sealed partial class OtherBodyNext : ICopy
    {
        public OtherBodyNext() { }
        public OtherBodyNext(OtherBodyNext o)
        {
            if (o == null) return;
            name = o.name;
            until = o.until;
        }
        public object Copy() => new OtherBodyNext(this);
    }

    public sealed partial class Other : ICopy, IJoltsRulesNear, ICivilianOrDriverOrOther, ICivs
    {
        public Other() { }
        public Other(Other o)
        {
            if (o == null) return;
            who = o.who;
            pos = o.pos;
            up = o.up;
        }
        public object Copy() => new Other(this);
        string IJoltsRulesNear.who { get => who; set => who = value; }
        Vec3 IJoltsRulesNear.pos { get => pos; set => pos = value; }
        bool? IJoltsRulesNear.suspect { get => default; set => Js.NoField("Other", "suspect"); }
        Vec3 ICivilianOrDriverOrOther.pos { get => pos; set => pos = value; }
        string ICivs.who { get => who; set => who = value; }
        Vec3 ICivs.pos { get => pos; set => pos = value; }
    }
}
