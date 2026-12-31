// From packages/sim/src/scene.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class SceneState : ICopy, IOtherTalkOrSceneState
    {
        public SceneState() { }
        public SceneState(SceneState o)
        {
            if (o == null) return;
            on = o.on;
            done = o.done;
            node = o.node;
            step = o.step;
            acts = o.acts;
            took = o.took;
            at = o.at;
            forkAt = o.forkAt;
            duel = o.duel;
            loser = o.loser;
            heave = o.heave;
            heaved = o.heaved;
            used = o.used;
            by = o.by;
            due = o.due;
            drawn = o.drawn;
            rough = o.rough;
            free = o.free;
            dark = o.dark;
            later = o.later;
            clock = o.clock;
            pose = o.pose;
            away = o.away;
            close = o.close;
            seen = o.seen;
            jump = o.jump;
            refuse = o.refuse;
            huh = o.huh;
            picks = o.picks;
            heard = o.heard;
            waited = o.waited;
            butIn = o.butIn;
            told = o.told;
            gunSince = o.gunSince;
            after = o.after;
            mute = o.mute;
            lap = o.lap;
            led = o.led;
            other = o.other;
            remark = o.remark;
            held = o.held;
            turn = o.turn;
        }
        public object Copy() => new SceneState(this);
        double IOtherTalkOrSceneState.on { get => on; set => on = value; }
        string IOtherTalkOrSceneState.node { get => node; set => node = value; }
        double IOtherTalkOrSceneState.step { get => step; set => step = value; }
        double IOtherTalkOrSceneState.by { get => by; set => by = value; }
        bool IOtherTalkOrSceneState.drawn { get => drawn; set => drawn = value; }
        string IOtherTalkOrSceneState.pose { get => pose; set => pose = value; }
        double? IOtherTalkOrSceneState.told { get => told; set => told = value; }
    }

    [OneOf(typeof(SceneState), typeof(OtherTalk))]
    public interface IOtherTalkOrSceneState : ICopy
    {
        double on { get; set; }
        string node { get; set; }
        double step { get; set; }
        double by { get; set; }
        bool drawn { get; set; }
        string pose { get; set; }
        double? told { get; set; }
    }

    public sealed partial class SceneStateDone : ICopy
    {
        public SceneStateDone() { }
        public SceneStateDone(SceneStateDone o)
        {
            if (o == null) return;
            i = o.i;
            how = o.how;
        }
        public object Copy() => new SceneStateDone(this);
    }

    public sealed partial class SceneStateActs : ICopy, IBeatsShape, IOfficerBeatB, IActBeatB, IShape16, ISceneStateActs
    {
        public SceneStateActs() { }
        public SceneStateActs(SceneStateActs o)
        {
            if (o == null) return;
            at = o.at;
            who = o.who;
            @do = o.@do;
            hands = o.hands;
            face = o.face;
            hand = o.hand;
            until = o.until;
            hold = o.hold;
            heard = o.heard;
        }
        public SceneStateActs(ISceneStateActs o)
        {
            if (o == null) return;
            at = o.at;
            who = o.who;
            @do = o.@do;
            hands = o.hands;
            face = o.face;
            hand = o.hand;
            until = o.until;
            hold = o.hold;
            heard = o.heard;
        }
        public object Copy() => new SceneStateActs(this);
        double IBeatsShape.at { get => at; set => at = value; }
        string IBeatsShape.who { get => who; set => who = value; }
        string IBeatsShape.@do { get => @do; set => @do = value; }
        double? IBeatsShape.hold { get => hold; set => hold = value; }
        string IOfficerBeatB.@do { get => @do; set => @do = value; }
        string IOfficerBeatB.hands { get => hands; set => hands = value; }
        string IActBeatB.@do { get => @do; set => @do = value; }
        string IActBeatB.face { get => face; set => face = value; }
        string IActBeatB.hand { get => hand; set => hand = value; }
        double? IActBeatB.hold { get => hold; set => hold = value; }
        string IShape16.hand { get => hand; set => hand = value; }
        string IShape16.face { get => face; set => face = value; }
        string IShape16.hands { get => hands; set => hands = value; }
        string IShape16.@do { get => @do; set => @do = value; }
        double IShape16.at { get => at; set => at = value; }
        string IShape16.who { get => who; set => who = value; }
        double ISceneStateActs.at { get => at; set => at = value; }
        string ISceneStateActs.who { get => who; set => who = value; }
        string ISceneStateActs.@do { get => @do; set => @do = value; }
        string ISceneStateActs.hands { get => hands; set => hands = value; }
        string ISceneStateActs.face { get => face; set => face = value; }
        string ISceneStateActs.hand { get => hand; set => hand = value; }
        double? ISceneStateActs.until { get => until; set => until = value; }
        double? ISceneStateActs.hold { get => hold; set => hold = value; }
        bool? ISceneStateActs.heard { get => heard; set => heard = value; }
    }
    [OneOf(typeof(SceneStateActs))]
    public interface ISceneStateActs : ICopy, IBeatsShape, IOfficerBeatB, IActBeatB
    {
        new double at { get; set; }
        new string who { get; set; }
        new string @do { get; set; }
        new string hands { get; set; }
        new string face { get; set; }
        new string hand { get; set; }
        double? until { get; set; }
        new double? hold { get; set; }
        bool? heard { get; set; }
    }

    public sealed partial class SceneStateTook : ICopy
    {
        public SceneStateTook() { }
        public SceneStateTook(SceneStateTook o)
        {
            if (o == null) return;
            t = o.t;
            who = o.who;
        }
        public object Copy() => new SceneStateTook(this);
    }

    public sealed partial class SceneStateAway : ICopy
    {
        public SceneStateAway() { }
        public SceneStateAway(SceneStateAway o)
        {
            if (o == null) return;
            since = o.since;
            next = o.next;
            said = o.said;
        }
        public object Copy() => new SceneStateAway(this);
    }

    public sealed partial class SceneStateClose : ICopy
    {
        public SceneStateClose() { }
        public SceneStateClose(SceneStateClose o)
        {
            if (o == null) return;
            since = o.since;
            hush = o.hush;
            said = o.said;
        }
        public object Copy() => new SceneStateClose(this);
    }

    public sealed partial class SceneStateHeard : ICopy
    {
        public SceneStateHeard() { }
        public SceneStateHeard(SceneStateHeard o)
        {
            if (o == null) return;
            until = o.until;
            reply = o.reply;
        }
        public object Copy() => new SceneStateHeard(this);
    }

    public sealed partial class SceneStateHeld : ICopy
    {
        public SceneStateHeld() { }
        public SceneStateHeld(SceneStateHeld o)
        {
            if (o == null) return;
            i = o.i;
            by = o.by;
            node = o.node;
        }
        public object Copy() => new SceneStateHeld(this);
    }

    public sealed partial class OtherTalk : ICopy, IOtherTalkOrSceneState
    {
        public OtherTalk() { }
        public OtherTalk(OtherTalk o)
        {
            if (o == null) return;
            on = o.on;
            by = o.by;
            pose = o.pose;
            drawn = o.drawn;
            told = o.told;
            step = o.step;
            node = o.node;
            mid = o.mid;
            pick = o.pick;
        }
        public object Copy() => new OtherTalk(this);
        double IOtherTalkOrSceneState.on { get => on; set => on = value; }
        string IOtherTalkOrSceneState.node { get => node; set => node = value; }
        double IOtherTalkOrSceneState.step { get => step; set => step = value; }
        double IOtherTalkOrSceneState.by { get => by; set => by = value; }
        bool IOtherTalkOrSceneState.drawn { get => drawn; set => drawn = value; }
        string IOtherTalkOrSceneState.pose { get => pose; set => pose = value; }
        double? IOtherTalkOrSceneState.told { get => told; set => told = value; }
    }

    public sealed partial class OtherTalkPick : ICopy
    {
        public OtherTalkPick() { }
        public OtherTalkPick(OtherTalkPick o)
        {
            if (o == null) return;
            i = o.i;
            by = o.by;
        }
        public object Copy() => new OtherTalkPick(this);
    }

    public sealed partial class SceneSilencesLine : ICopy, ISceneSilencesLine
    {
        public SceneSilencesLine() { }
        public SceneSilencesLine(SceneSilencesLine o)
        {
            if (o == null) return;
            type = o.type;
            who = o.who;
            group = o.group;
            civ = o.civ;
            si = o.si;
        }
        public SceneSilencesLine(ISceneSilencesLine o)
        {
            if (o == null) return;
            type = o.type;
            who = o.who;
            group = o.group;
            civ = o.civ;
            si = o.si;
        }
        public object Copy() => new SceneSilencesLine(this);
        string ISceneSilencesLine.type { get => type; set => type = value; }
        string ISceneSilencesLine.who { get => who; set => who = value; }
        string ISceneSilencesLine.group { get => group; set => group = value; }
        string ISceneSilencesLine.civ { get => civ; set => civ = value; }
        double? ISceneSilencesLine.si { get => si; set => si = value; }
    }
    [OneOf(typeof(SceneSilencesLine))]
    public interface ISceneSilencesLine : ICopy
    {
        string type { get; set; }
        string who { get; set; }
        string group { get; set; }
        string civ { get; set; }
        double? si { get; set; }
    }

    public sealed partial class Open : ICopy
    {
        public Open() { }
        public Open(Open o)
        {
            if (o == null) return;
            id = o.id;
            choice = o.choice;
        }
        public object Copy() => new Open(this);
    }

    public sealed partial class PersonResult : ICopy
    {
        public PersonResult() { }
        public PersonResult(PersonResult o)
        {
            if (o == null) return;
            pos = o.pos;
            hp = o.hp;
            busy = o.busy;
        }
        public object Copy() => new PersonResult(this);
    }

    public sealed partial class Said : ICopy, ISaid
    {
        public Said() { }
        public Said(Said o)
        {
            if (o == null) return;
            take = o.take;
            loud = o.loud;
            acting = o.acting;
        }
        public Said(ISaid o)
        {
            if (o == null) return;
            take = o.take;
            loud = o.loud;
            acting = o.acting;
        }
        public object Copy() => new Said(this);
        double? ISaid.take { get => take; set => take = value; }
        double? ISaid.loud { get => loud; set => loud = value; }
        string ISaid.acting { get => acting; set => acting = value; }
    }
    [OneOf(typeof(Said))]
    public interface ISaid : ICopy
    {
        double? take { get; set; }
        double? loud { get; set; }
        string acting { get; set; }
    }

    public sealed partial class Shape16 : ICopy, ISceneStateActs, IBeatsShape, IOfficerBeatB, IActBeatB, IShape16
    {
        public Shape16() { }
        public Shape16(Shape16 o)
        {
            if (o == null) return;
            hand = o.hand;
            face = o.face;
            hands = o.hands;
            @do = o.@do;
            at = o.at;
            who = o.who;
        }
        public Shape16(IShape16 o)
        {
            if (o == null) return;
            hand = o.hand;
            face = o.face;
            hands = o.hands;
            @do = o.@do;
            at = o.at;
            who = o.who;
        }
        public object Copy() => new Shape16(this);
        double ISceneStateActs.at { get => at; set => at = value; }
        string ISceneStateActs.who { get => who; set => who = value; }
        string ISceneStateActs.@do { get => @do; set => @do = value; }
        string ISceneStateActs.hands { get => hands; set => hands = value; }
        string ISceneStateActs.face { get => face; set => face = value; }
        string ISceneStateActs.hand { get => hand; set => hand = value; }
        double? ISceneStateActs.until { get => default; set => Js.NoField("Shape16", "until"); }
        double? ISceneStateActs.hold { get => default; set => Js.NoField("Shape16", "hold"); }
        bool? ISceneStateActs.heard { get => default; set => Js.NoField("Shape16", "heard"); }
        double IBeatsShape.at { get => at; set => at = value; }
        string IBeatsShape.who { get => who; set => who = value; }
        string IBeatsShape.@do { get => @do; set => @do = value; }
        double? IBeatsShape.hold { get => default; set => Js.NoField("Shape16", "hold"); }
        string IOfficerBeatB.@do { get => @do; set => @do = value; }
        string IOfficerBeatB.hands { get => hands; set => hands = value; }
        string IActBeatB.@do { get => @do; set => @do = value; }
        string IActBeatB.face { get => face; set => face = value; }
        string IActBeatB.hand { get => hand; set => hand = value; }
        double? IActBeatB.hold { get => default; set => Js.NoField("Shape16", "hold"); }
        string IShape16.hand { get => hand; set => hand = value; }
        string IShape16.face { get => face; set => face = value; }
        string IShape16.hands { get => hands; set => hands = value; }
        string IShape16.@do { get => @do; set => @do = value; }
        double IShape16.at { get => at; set => at = value; }
        string IShape16.who { get => who; set => who = value; }
    }
    [OneOf(typeof(Shape16))]
    public interface IShape16 : ICopy, ISceneStateActs, IBeatsShape, IOfficerBeatB, IActBeatB
    {
        new string hand { get; set; }
        new string face { get; set; }
        new string hands { get; set; }
        new string @do { get; set; }
        new double at { get; set; }
        new string who { get; set; }
    }

    public sealed partial class SceneRulesShape : ICopy, ISceneRulesShape
    {
        public SceneRulesShape() { }
        public SceneRulesShape(SceneRulesShape o)
        {
            if (o == null) return;
            command = o.command;
            ask = o.ask;
        }
        public SceneRulesShape(ISceneRulesShape o)
        {
            if (o == null) return;
            command = o.command;
            ask = o.ask;
        }
        public object Copy() => new SceneRulesShape(this);
        string ISceneRulesShape.command { get => command; set => command = value; }
        string ISceneRulesShape.ask { get => ask; set => ask = value; }
    }
    [OneOf(typeof(SceneRulesShape))]
    public interface ISceneRulesShape : ICopy
    {
        string command { get; set; }
        string ask { get; set; }
    }
}
