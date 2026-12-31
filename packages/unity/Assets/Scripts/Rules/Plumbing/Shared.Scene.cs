// From packages/shared/src/scene.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class SceneStep : ICopy, ISaid, ISceneStepOrSharedSchemasAction, ISceneStep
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
        public SceneStep(ISceneStep o)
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
        object ISceneStepOrSharedSchemasAction.say { get => say; set => say = value; }
        string ISceneStepOrSharedSchemasAction.flag { get => flag; set => flag = value; }
        IActOrPersonAct ISceneStepOrSharedSchemasAction.act { get => act; set => act = value; }
        string ISceneStep.who { get => who; set => who = value; }
        object ISceneStep.say { get => say; set => say = value; }
        object ISceneStep.@if { get => @if; set => @if = value; }
        double? ISceneStep.gap { get => gap; set => gap = value; }
        double? ISceneStep.over { get => over; set => over = value; }
        double? ISceneStep.take { get => take; set => take = value; }
        double? ISceneStep.loud { get => loud; set => loud = value; }
        List<LineBeat> ISceneStep.beats { get => beats; set => beats = value; }
        string ISceneStep.acting { get => acting; set => acting = value; }
        double? ISceneStep.wait { get => wait; set => wait = value; }
        object ISceneStep.until { get => until; set => until = value; }
        double? ISceneStep.max { get => max; set => max = value; }
        string ISceneStep.drive { get => drive; set => drive = value; }
        string ISceneStep.by { get => by; set => by = value; }
        bool? ISceneStep.pass { get => pass; set => pass = value; }
        double? ISceneStep.window { get => window; set => window = value; }
        bool? ISceneStep.siren { get => siren; set => siren = value; }
        string ISceneStep.@do { get => @do; set => @do = value; }
        string ISceneStep.pose { get => pose; set => pose = value; }
        string ISceneStep.cam { get => cam; set => cam = value; }
        string ISceneStep.later { get => later; set => later = value; }
        Table<string> ISceneStep.place { get => place; set => place = value; }
        string ISceneStep.look { get => look; set => look = value; }
        string ISceneStep.clock { get => clock; set => clock = value; }
        string ISceneStep.prop { get => prop; set => prop = value; }
        Vec3 ISceneStep.to { get => to; set => to = value; }
        string ISceneStep.sound { get => sound; set => sound = value; }
        string ISceneStep.splat { get => splat; set => splat = value; }
        string ISceneStep.at { get => at; set => at = value; }
        double? ISceneStep.range { get => range; set => range = value; }
        string ISceneStep.flag { get => flag; set => flag = value; }
        double? ISceneStep.@in { get => @in; set => @in = value; }
        IActOrPersonAct ISceneStep.act { get => act; set => act = value; }
    }
    [OneOf(typeof(SceneStep))]
    public interface ISceneStep : ICopy, ISaid
    {
        string who { get; set; }
        object say { get; set; }
        object @if { get; set; }
        double? gap { get; set; }
        double? over { get; set; }
        new double? take { get; set; }
        new double? loud { get; set; }
        List<LineBeat> beats { get; set; }
        new string acting { get; set; }
        double? wait { get; set; }
        object until { get; set; }
        double? max { get; set; }
        string drive { get; set; }
        string by { get; set; }
        bool? pass { get; set; }
        double? window { get; set; }
        bool? siren { get; set; }
        string @do { get; set; }
        string pose { get; set; }
        string cam { get; set; }
        string later { get; set; }
        Table<string> place { get; set; }
        string look { get; set; }
        string clock { get; set; }
        string prop { get; set; }
        Vec3 to { get; set; }
        string sound { get; set; }
        string splat { get; set; }
        string at { get; set; }
        double? range { get; set; }
        string flag { get; set; }
        double? @in { get; set; }
        IActOrPersonAct act { get; set; }
    }

    [OneOf(typeof(SceneStep), typeof(SharedSchemasAction))]
    public interface ISceneStepOrSharedSchemasAction : ICopy, ISceneStep, ISaid
    {
        new object say { get; set; }
        new string flag { get; set; }
        new IActOrPersonAct act { get; set; }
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
