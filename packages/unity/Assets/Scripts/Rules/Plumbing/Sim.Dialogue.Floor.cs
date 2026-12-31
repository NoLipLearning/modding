// From packages/sim/src/dialogue/floor.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Shape11 : ICopy
    {
        public Shape11() { }
        public Shape11(Shape11 o)
        {
            if (o == null) return;
            seconds = o.seconds;
        }
        public object Copy() => new Shape11(this);
    }

    public sealed partial class Line : ICopy, ISpeakerOfE, ILine
    {
        public Line() { }
        public Line(Line o)
        {
            if (o == null) return;
            type = o.type;
            take = o.take;
            loud = o.loud;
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
        public Line(ILine o)
        {
            if (o == null) return;
            type = o.type;
            take = o.take;
            loud = o.loud;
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
        public object Copy() => new Line(this);
        string ISpeakerOfE.who { get => who; set => who = value; }
        string ISpeakerOfE.civ { get => civ; set => civ = value; }
        double? ISpeakerOfE.si { get => si; set => si = value; }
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
    }
    [OneOf(typeof(Line))]
    public interface ILine : ICopy, ISpeakerOfE
    {
        string type { get; set; }
        double? take { get; set; }
        double? loud { get; set; }
        double? wait { get; set; }
        string text { get; set; }
        string from { get; set; }
        double? oi { get; set; }
        new double? si { get; set; }
        bool? heard { get; set; }
        bool? urgent { get; set; }
        double? dur { get; set; }
        double? rate { get; set; }
        string id { get; set; }
        string group { get; set; }
        new string who { get; set; }
        string to { get; set; }
        bool? over { get; set; }
        string tag { get; set; }
        new string civ { get; set; }
        bool? checkin { get; set; }
        double? continuation { get; set; }
        bool? spoken { get; set; }
    }

    public sealed partial class Now : ICopy
    {
        public Now() { }
        public Now(Now o)
        {
            if (o == null) return;
            checkin = o.checkin;
            listenerIndex = o.listenerIndex;
            who = o.who;
            voice = o.voice;
            civ = o.civ;
            from = o.from;
            until = o.until;
            conv = o.conv;
        }
        public object Copy() => new Now(this);
    }

    public sealed partial class Held : ICopy
    {
        public Held() { }
        public Held(Held o)
        {
            if (o == null) return;
            command = o.command;
            ask = o.ask;
            spokenAsk = o.spokenAsk;
            firm = o.firm;
            at = o.at;
        }
        public Held(ITalkKeysPressed o)
        {
            if (o == null) return;
            command = o.command;
            ask = o.ask;
            spokenAsk = o.spokenAsk;
            firm = o.firm;
        }
        public object Copy() => new Held(this);
    }

    public sealed partial class Waiting : ICopy
    {
        public Waiting() { }
        public Waiting(Waiting o)
        {
            if (o == null) return;
            e = o.e;
            asked = o.asked;
            keepUntil = o.keepUntil;
            lane = o.lane;
            beat = o.beat;
            aside = o.aside;
            briefing = o.briefing;
            led = o.led;
        }
        public object Copy() => new Waiting(this);
    }

    public sealed partial class DialogueFloorFloor : ICopy
    {
        public DialogueFloorFloor() { }
        public DialogueFloorFloor(DialogueFloorFloor o)
        {
            if (o == null) return;
            acts = o.acts;
            led = o.led;
            heard = o.heard;
            spokenAsk = o.spokenAsk;
            remark = o.remark;
            exchange = o.exchange;
            now = o.now;
            freeAt = o.freeAt;
            endedAt = o.endedAt;
            waiting = o.waiting;
            held = o.held;
            dropped = o.dropped;
            cuts = o.cuts;
            react = o.react;
            cutIn = o.cutIn;
            lostPlace = o.lostPlace;
            butt = o.butt;
            buttAt = o.buttAt;
            silence = o.silence;
            unasked = o.unasked;
            huh = o.huh;
            lastAsk = o.lastAsk;
            confused = o.confused;
            tone = o.tone;
            convUntil = o.convUntil;
            cast = o.cast;
        }
        public object Copy() => new DialogueFloorFloor(this);
    }

    public sealed partial class FloorHeard : ICopy
    {
        public FloorHeard() { }
        public FloorHeard(FloorHeard o)
        {
            if (o == null) return;
            who = o.who;
            before = o.before;
            until = o.until;
        }
        public object Copy() => new FloorHeard(this);
    }

    public sealed partial class FloorRemark : ICopy
    {
        public FloorRemark() { }
        public FloorRemark(FloorRemark o)
        {
            if (o == null) return;
            index = o.index;
            end = o.end;
        }
        public object Copy() => new FloorRemark(this);
    }

    public sealed partial class FloorNow : ICopy
    {
        public FloorNow() { }
        public FloorNow(FloorNow o)
        {
            if (o == null) return;
            talk = o.talk;
            radio = o.radio;
        }
        public object Copy() => new FloorNow(this);
        public Now this[string k]
        {
            get
            {
                switch (k)
                {
                    case "talk": return talk;
                    case "radio": return radio;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "talk": talk = value; break;
                    case "radio": radio = value; break;
                    default: throw new Exception("no field " + k + " on FloorNow");
                }
            }
        }
    }

    public sealed partial class FloorFreeAt : ICopy
    {
        public FloorFreeAt() { }
        public FloorFreeAt(FloorFreeAt o)
        {
            if (o == null) return;
            talk = o.talk;
            radio = o.radio;
        }
        public object Copy() => new FloorFreeAt(this);
        public double? this[string k]
        {
            get
            {
                switch (k)
                {
                    case "talk": return talk;
                    case "radio": return radio;
                    default: return null;
                }
            }
            set
            {
                switch (k)
                {
                    case "talk": talk = value.Value; break;
                    case "radio": radio = value.Value; break;
                    default: throw new Exception("no field " + k + " on FloorFreeAt");
                }
            }
        }
    }

    public sealed partial class FloorReact : ICopy
    {
        public FloorReact() { }
        public FloorReact(FloorReact o)
        {
            if (o == null) return;
            seen = o.seen;
            nextAt = o.nextAt;
            ackAt = o.ackAt;
            due = o.due;
            askedAt = o.askedAt;
            askedBy = o.askedBy;
        }
        public object Copy() => new FloorReact(this);
    }

    public sealed partial class FloorReactDue : ICopy, IActionSay
    {
        public FloorReactDue() { }
        public FloorReactDue(FloorReactDue o)
        {
            if (o == null) return;
            at = o.at;
            who = o.who;
            text = o.text;
            line = o.line;
            oi = o.oi;
            must = o.must;
        }
        public object Copy() => new FloorReactDue(this);
        string IActionSay.who { get => who; set => who = value; }
        string IActionSay.text { get => text; set => text = value; }
    }

    public sealed partial class FloorCutIn : ICopy
    {
        public FloorCutIn() { }
        public FloorCutIn(FloorCutIn o)
        {
            if (o == null) return;
            at = o.at;
            who = o.who;
            by = o.by;
            left = o.left;
        }
        public object Copy() => new FloorCutIn(this);
    }

    public sealed partial class FloorButt : ICopy
    {
        public FloorButt() { }
        public FloorButt(FloorButt o)
        {
            if (o == null) return;
            at = o.at;
            line = o.line;
            text = o.text;
        }
        public object Copy() => new FloorButt(this);
    }

    public sealed partial class FloorSilence : ICopy
    {
        public FloorSilence() { }
        public FloorSilence(FloorSilence o)
        {
            if (o == null) return;
            from = o.from;
            asked = o.asked;
            moved = o.moved;
            prompts = o.prompts;
        }
        public object Copy() => new FloorSilence(this);
    }

    public sealed partial class FloorUnasked : ICopy
    {
        public FloorUnasked() { }
        public FloorUnasked(FloorUnasked o)
        {
            if (o == null) return;
            nextAt = o.nextAt;
            said = o.said;
            asked = o.asked;
            back = o.back;
            comments = o.comments;
            due = o.due;
            seen = o.seen;
            drawnAt = o.drawnAt;
        }
        public object Copy() => new FloorUnasked(this);
    }

    public sealed partial class FloorUnaskedBack : ICopy
    {
        public FloorUnaskedBack() { }
        public FloorUnaskedBack(FloorUnaskedBack o)
        {
            if (o == null) return;
            q = o.q;
            until = o.until;
        }
        public object Copy() => new FloorUnaskedBack(this);
    }

    public sealed partial class FloorLastAsk : ICopy
    {
        public FloorLastAsk() { }
        public FloorLastAsk(FloorLastAsk o)
        {
            if (o == null) return;
            by = o.by;
            at = o.at;
        }
        public object Copy() => new FloorLastAsk(this);
    }

    public sealed partial class FloorTone : ICopy
    {
        public FloorTone() { }
        public FloorTone(FloorTone o)
        {
            if (o == null) return;
            firm = o.firm;
            plain = o.plain;
        }
        public object Copy() => new FloorTone(this);
    }

    public sealed partial class FloorCast : ICopy
    {
        public FloorCast() { }
        public FloorCast(FloorCast o)
        {
            if (o == null) return;
            voice = o.voice;
            rate = o.rate;
        }
        public object Copy() => new FloorCast(this);
    }

    public sealed partial class SayOpts : ICopy
    {
        public SayOpts() { }
        public SayOpts(SayOpts o)
        {
            if (o == null) return;
            how = o.how;
            aside = o.aside;
            briefing = o.briefing;
            beat = o.beat;
        }
        public object Copy() => new SayOpts(this);
    }

    public sealed partial class TalkKeysPressed : ICopy, ISceneRulesShape, ITalkKeysPressed
    {
        public TalkKeysPressed() { }
        public TalkKeysPressed(TalkKeysPressed o)
        {
            if (o == null) return;
            command = o.command;
            ask = o.ask;
            spokenAsk = o.spokenAsk;
            firm = o.firm;
        }
        public TalkKeysPressed(ITalkKeysPressed o)
        {
            if (o == null) return;
            command = o.command;
            ask = o.ask;
            spokenAsk = o.spokenAsk;
            firm = o.firm;
        }
        public object Copy() => new TalkKeysPressed(this);
        string ISceneRulesShape.command { get => command; set => command = value; }
        string ISceneRulesShape.ask { get => ask; set => ask = value; }
        string ITalkKeysPressed.command { get => command; set => command = value; }
        string ITalkKeysPressed.ask { get => ask; set => ask = value; }
        bool? ITalkKeysPressed.spokenAsk { get => spokenAsk; set => spokenAsk = value; }
        bool? ITalkKeysPressed.firm { get => firm; set => firm = value; }
    }
    [OneOf(typeof(TalkKeysPressed))]
    public interface ITalkKeysPressed : ICopy, ISceneRulesShape
    {
        new string command { get; set; }
        new string ask { get; set; }
        bool? spokenAsk { get; set; }
        bool? firm { get; set; }
    }
}
