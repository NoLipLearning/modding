// From packages/sim/src/stage.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class StageBody : ICopy, IPlacedStage, IAlightPStage, IStageBody
    {
        public StageBody() { }
        public StageBody(StageBody o)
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
        public StageBody(IStageBody o)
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
        public object Copy() => new StageBody(this);
        public StageBody Assign(IStageBody o)
        {
            if (o == null) return this;
            body = o.body;
            arms = o.arms;
            busy = o.busy;
            if (o.was != null) was = o.was;
            if (o.h != null) h = o.h;
            if (o.to != null) to = o.to;
            if (o.once != null) once = o.once;
            if (o.walk != null) walk = o.walk;
            if (o.look != null) look = o.look;
            if (o.move != null) move = o.move;
            if (o.face != null) face = o.face;
            if (o.passing != null) passing = o.passing;
            if (o.attends != null) attends = o.attends;
            if (o.bang != null) bang = o.bang;
            if (o.hears != null) hears = o.hears;
            if (o.beats != null) beats = o.beats;
            if (o.fingers != null) fingers = o.fingers;
            if (o.shy != null) shy = o.shy;
            if (o.hidesBack != null) hidesBack = o.hidesBack;
            if (o.twitch != null) twitch = o.twitch;
            if (o.hold != null) hold = o.hold;
            if (o.wear != null) wear = o.wear;
            if (o.gaze != null) gaze = o.gaze;
            return this;
        }
        public StageBody Assign(PosedS o)
        {
            if (o == null) return this;
            if (o.body != null) body = o.body;
            if (o.arms != null) arms = o.arms;
            if (o.busy != null) busy = o.busy == true;
            if (o.was != null) was = o.was;
            if (o.h != null) h = o.h;
            if (o.to != null) to = o.to;
            if (o.once != null) once = o.once;
            if (o.walk != null) walk = o.walk;
            if (o.look != null) look = o.look;
            if (o.move != null) move = o.move;
            if (o.face != null) face = o.face;
            if (o.passing != null) passing = o.passing;
            if (o.attends != null) attends = o.attends;
            if (o.bang != null) bang = o.bang;
            if (o.hears != null) hears = o.hears;
            if (o.beats != null) beats = o.beats;
            if (o.fingers != null) fingers = o.fingers;
            if (o.shy != null) shy = o.shy;
            if (o.hidesBack != null) hidesBack = o.hidesBack;
            if (o.twitch != null) twitch = o.twitch;
            if (o.hold != null) hold = o.hold;
            if (o.wear != null) wear = o.wear;
            if (o.gaze != null) gaze = o.gaze;
            return this;
        }
        string IPlacedStage.body { get => body; set => body = value; }
        object IPlacedStage.move { get => move; set => move = (StageBodyMove)value; }
        List<string> IAlightPStage.wear { get => wear; set => wear = value; }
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
        public object this[string k]
        {
            get
            {
                switch (k)
                {
                    case "body": return body;
                    case "arms": return arms;
                    case "busy": return busy;
                    case "was": return was;
                    case "h": return h;
                    case "to": return to;
                    case "once": return once;
                    case "walk": return walk;
                    case "look": return look;
                    case "move": return move;
                    case "face": return face;
                    case "passing": return passing;
                    case "attends": return attends;
                    case "bang": return bang;
                    case "hears": return hears;
                    case "beats": return beats;
                    case "fingers": return fingers;
                    case "shy": return shy;
                    case "hidesBack": return hidesBack;
                    case "twitch": return twitch;
                    case "hold": return hold;
                    case "wear": return wear;
                    case "gaze": return gaze;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "body": body = (string)value; break;
                    case "arms": arms = (string)value; break;
                    case "busy": busy = (bool)value; break;
                    case "was": was = (StageBodyWas)value; break;
                    case "h": h = (double?)value; break;
                    case "to": to = (string)value; break;
                    case "once": once = (StageBodyOnce)value; break;
                    case "walk": walk = (StageBodyWalk)value; break;
                    case "look": look = (StageBodyLook)value; break;
                    case "move": move = (StageBodyMove)value; break;
                    case "face": face = (IExpressionCue)value; break;
                    case "passing": passing = (StageBodyPassing)value; break;
                    case "attends": attends = (bool?)value; break;
                    case "bang": bang = (bool?)value; break;
                    case "hears": hears = (StageBodyHears)value; break;
                    case "beats": beats = (List<Doing>)value; break;
                    case "fingers": fingers = (List<string>)value; break;
                    case "shy": shy = (bool?)value; break;
                    case "hidesBack": hidesBack = (bool?)value; break;
                    case "twitch": twitch = (double?)value; break;
                    case "hold": hold = (string)value; break;
                    case "wear": wear = (List<string>)value; break;
                    case "gaze": gaze = (XZ)value; break;
                    default: throw new Exception("no field " + k + " on StageBody");
                }
            }
        }
    }
    [OneOf(typeof(StageBody))]
    public interface IStageBody : ICopy, IPlacedStage, IAlightPStage
    {
        new string body { get; set; }
        string arms { get; set; }
        bool busy { get; set; }
        StageBodyWas was { get; set; }
        double? h { get; set; }
        string to { get; set; }
        StageBodyOnce once { get; set; }
        StageBodyWalk walk { get; set; }
        StageBodyLook look { get; set; }
        new StageBodyMove move { get; set; }
        IExpressionCue face { get; set; }
        StageBodyPassing passing { get; set; }
        bool? attends { get; set; }
        bool? bang { get; set; }
        StageBodyHears hears { get; set; }
        List<Doing> beats { get; set; }
        List<string> fingers { get; set; }
        bool? shy { get; set; }
        bool? hidesBack { get; set; }
        double? twitch { get; set; }
        string hold { get; set; }
        new List<string> wear { get; set; }
        XZ gaze { get; set; }
        object this[string k] { get; set; }
    }

    public sealed partial class StageBodyWas : ICopy
    {
        public StageBodyWas() { }
        public StageBodyWas(StageBodyWas o)
        {
            if (o == null) return;
            body = o.body;
            at = o.at;
        }
        public object Copy() => new StageBodyWas(this);
    }

    public sealed partial class StageBodyOnce : ICopy
    {
        public StageBodyOnce() { }
        public StageBodyOnce(StageBodyOnce o)
        {
            if (o == null) return;
            @do = o.@do;
            until = o.until;
            to = o.to;
        }
        public object Copy() => new StageBodyOnce(this);
    }

    public sealed partial class StageBodyWalk : ICopy
    {
        public StageBodyWalk() { }
        public StageBodyWalk(StageBodyWalk o)
        {
            if (o == null) return;
            to = o.to;
            stop = o.stop;
            path = o.path;
            pathAt = o.pathAt;
            then = o.then;
            wary = o.wary;
            pace = o.pace;
            limp = o.limp;
            stagger = o.stagger;
            from = o.from;
        }
        public object Copy() => new StageBodyWalk(this);
    }

    public sealed partial class StageBodyLook : ICopy
    {
        public StageBodyLook() { }
        public StageBodyLook(StageBodyLook o)
        {
            if (o == null) return;
            to = o.to;
            until = o.until;
        }
        public object Copy() => new StageBodyLook(this);
    }

    public sealed partial class StageBodyMove : ICopy
    {
        public StageBodyMove() { }
        public StageBodyMove(StageBodyMove o)
        {
            if (o == null) return;
            name = o.name;
            from = o.from;
            yaw = o.yaw;
            at = o.at;
        }
        public object Copy() => new StageBodyMove(this);
    }

    public sealed partial class StageBodyPassing : ICopy
    {
        public StageBodyPassing() { }
        public StageBodyPassing(StageBodyPassing o)
        {
            if (o == null) return;
            @base = o.@base;
        }
        public object Copy() => new StageBodyPassing(this);
    }

    public sealed partial class StageBodyHears : XZ, IVec3OrXZ, ISimEventAtOrVec3OrXZ, INoiseAt, IShape19
    {
        public StageBodyHears() { }
        public StageBodyHears(StageBodyHears o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            says = o.says;
        }
        public StageBodyHears(XZ o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
        }
        public override object Copy() => new StageBodyHears(this);
        double IVec3OrXZ.x { get => x; set => x = value; }
        double IVec3OrXZ.z { get => z; set => z = value; }
        double ISimEventAtOrVec3OrXZ.x { get => x; set => x = value; }
        double ISimEventAtOrVec3OrXZ.z { get => z; set => z = value; }
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => default; set => Js.NoField("StageBodyHears", "y"); }
        double INoiseAt.z { get => z; set => z = value; }
        double? IShape19.x { get => x; set => x = value.Value; }
        double? IShape19.z { get => z; set => z = value.Value; }
    }

    public sealed partial class StageFrame : ICopy
    {
        public StageFrame() { }
        public StageFrame(StageFrame o)
        {
            if (o == null) return;
            hold = o.hold;
            wear = o.wear;
            gaze = o.gaze;
            attends = o.attends;
            expression = o.expression;
            fingers = o.fingers;
            folded = o.folded;
        }
        public object Copy() => new StageFrame(this);
        public StageFrame Assign(IShape18 o)
        {
            if (o == null) return this;
            if (o.fingers != null) fingers = o.fingers;
            return this;
        }
    }

    public sealed partial class PieceState : ICopy
    {
        public PieceState() { }
        public PieceState(PieceState o)
        {
            if (o == null) return;
            set = o.set;
            t = o.t;
        }
        public object Copy() => new PieceState(this);
    }

    public sealed partial class Litter : ICopy
    {
        public Litter() { }
        public Litter(Litter o)
        {
            if (o == null) return;
            item = o.item;
            pos = o.pos;
            ry = o.ry;
        }
        public object Copy() => new Litter(this);
    }

    public sealed partial class ActBeatB : ICopy, IActBeatB
    {
        public ActBeatB() { }
        public ActBeatB(ActBeatB o)
        {
            if (o == null) return;
            @do = o.@do;
            face = o.face;
            hand = o.hand;
            hold = o.hold;
        }
        public ActBeatB(IActBeatB o)
        {
            if (o == null) return;
            @do = o.@do;
            face = o.face;
            hand = o.hand;
            hold = o.hold;
        }
        public object Copy() => new ActBeatB(this);
        string IActBeatB.@do { get => @do; set => @do = value; }
        string IActBeatB.face { get => face; set => face = value; }
        string IActBeatB.hand { get => hand; set => hand = value; }
        double? IActBeatB.hold { get => hold; set => hold = value; }
    }
    [OneOf(typeof(ActBeatB))]
    public interface IActBeatB : ICopy
    {
        string @do { get; set; }
        string face { get; set; }
        string hand { get; set; }
        double? hold { get; set; }
    }

    public sealed partial class Acted : ICopy, IEmsCallLiftWas
    {
        public Acted() { }
        public Acted(Acted o)
        {
            if (o == null) return;
            pose = o.pose;
            yaw = o.yaw;
            rate = o.rate;
        }
        public object Copy() => new Acted(this);
        double IEmsCallLiftWas.yaw { get => yaw; set => yaw = value; }
        List<double> IEmsCallLiftWas.pose { get => pose; set => pose = value; }
    }

    public sealed partial class Between : ICopy
    {
        public Between() { }
        public Between(Between o)
        {
            if (o == null) return;
            add = o.add;
            arms = o.arms;
        }
        public object Copy() => new Between(this);
    }
}
