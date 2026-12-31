// From packages/shared/src/scene.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class SceneStep : ICopy, ISaid
    {
        public SceneStep() { }
        public SceneStep(SceneStep o)
        {
            if (o == null) return;
            who = o.who;
            say = o.say;
            @if = o.@if;
            gap = o.gap;
            over = o.over;
            take = o.take;
            loud = o.loud;
            beats = o.beats;
            acting = o.acting;
            wait = o.wait;
            until = o.until;
            max = o.max;
            drive = o.drive;
            by = o.by;
            pass = o.pass;
            window = o.window;
            siren = o.siren;
            @do = o.@do;
            pose = o.pose;
            cam = o.cam;
            later = o.later;
            place = o.place;
            look = o.look;
            clock = o.clock;
            prop = o.prop;
            to = o.to;
            sound = o.sound;
            splat = o.splat;
            at = o.at;
            range = o.range;
            flag = o.flag;
            @in = o.@in;
            act = o.act;
        }
        public object Copy() => new SceneStep(this);
        double? ISaid.take { get => take; set => take = value; }
        double? ISaid.loud { get => loud; set => loud = value; }
        string ISaid.acting { get => acting; set => acting = value; }
    }

    public sealed partial class SceneChoice : ICopy
    {
        public SceneChoice() { }
        public SceneChoice(SceneChoice o)
        {
            if (o == null) return;
            label = o.label;
            next = o.next;
            @if = o.@if;
            say = o.say;
            beats = o.beats;
            acting = o.acting;
            cmd = o.cmd;
            use = o.use;
            at = o.at;
            once = o.once;
            loser = o.loser;
            together = o.together;
        }
        public object Copy() => new SceneChoice(this);
    }

    public sealed partial class SceneNode : ICopy
    {
        public SceneNode() { }
        public SceneNode(SceneNode o)
        {
            if (o == null) return;
            id = o.id;
            steps = o.steps;
            fork = o.fork;
            next = o.next;
            branch = o.branch;
            random = o.random;
            end = o.end;
            reason = o.reason;
            done = o.done;
        }
        public object Copy() => new SceneNode(this);
    }

    public sealed partial class SharedSceneShape : ICopy, ISharedSceneShape
    {
        public SharedSceneShape() { }
        public SharedSceneShape(SharedSceneShape o)
        {
            if (o == null) return;
            start = o.start;
            nodes = o.nodes;
            props = o.props;
            orders = o.orders;
        }
        public SharedSceneShape(ISharedSceneShape o)
        {
            if (o == null) return;
            start = o.start;
            nodes = o.nodes;
            props = o.props;
            orders = o.orders;
        }
        public object Copy() => new SharedSceneShape(this);
        string ISharedSceneShape.start { get => start; set => start = value; }
        List<SceneNode> ISharedSceneShape.nodes { get => nodes; set => nodes = value; }
        Table<object> ISharedSceneShape.props { get => props; set => props = value; }
        Table<string> ISharedSceneShape.orders { get => orders; set => orders = value; }
    }
    [OneOf(typeof(SharedSceneShape))]
    public interface ISharedSceneShape : ICopy
    {
        string start { get; set; }
        List<SceneNode> nodes { get; set; }
        Table<object> props { get; set; }
        Table<string> orders { get; set; }
    }
}
