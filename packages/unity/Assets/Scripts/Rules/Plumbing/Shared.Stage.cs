// From packages/shared/src/stage.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class LineBeat : ICopy
    {
        public LineBeat() { }
        public LineBeat(LineBeat o)
        {
            if (o == null) return;
            @do = o.@do;
            hands = o.hands;
            face = o.face;
            on = o.on;
            late = o.late;
            who = o.who;
            hand = o.hand;
        }
        public object Copy() => new LineBeat(this);
    }

    public sealed partial class PersonAct : ICopy, IActOrPersonAct
    {
        public PersonAct() { }
        public PersonAct(PersonAct o)
        {
            if (o == null) return;
            who = o.who;
            @do = o.@do;
            arms = o.arms;
            to = o.to;
            stop = o.stop;
            then = o.then;
            wary = o.wary;
            pace = o.pace;
            limp = o.limp;
            stagger = o.stagger;
            twitch = o.twitch;
            h = o.h;
            secs = o.secs;
            hold = o.hold;
            put = o.put;
            wear = o.wear;
            unwear = o.unwear;
            face = o.face;
        }
        public object Copy() => new PersonAct(this);
    }

    [OneOf(typeof(PersonAct), typeof(Act))]
    public interface IActOrPersonAct : ICopy
    {
    }

    public sealed partial class StagePiece : ICopy, IPropOrStagePiece, IHereX
    {
        public StagePiece() { }
        public StagePiece(StagePiece o)
        {
            if (o == null) return;
            kind = o.kind;
            at = o.at;
            id = o.id;
            off = o.off;
            rotY = o.rotY;
            scale = o.scale;
            gone = o.gone;
            solid = o.solid;
            @params = o.@params;
            sites = o.sites;
            version = o.version;
        }
        public object Copy() => new StagePiece(this);
        string IPropOrStagePiece.kind { get => kind; set => kind = value; }
        string IPropOrStagePiece.id { get => id; set => id = value; }
        double? IPropOrStagePiece.rotY { get => rotY; set => rotY = value; }
        double? IPropOrStagePiece.scale { get => scale; set => scale = value; }
        Table<object> IPropOrStagePiece.@params { get => @params; set => @params = value; }
        List<string> IHereX.sites { get => sites; set => sites = value; }
    }

    [OneOf(typeof(StagePiece), typeof(Prop))]
    public interface IPropOrStagePiece : ICopy
    {
        string kind { get; set; }
        string id { get; set; }
        double? rotY { get; set; }
        double? scale { get; set; }
        Table<object> @params { get; set; }
    }

    public sealed partial class StagePerson : ICopy, IHereX
    {
        public StagePerson() { }
        public StagePerson(StagePerson o)
        {
            if (o == null) return;
            at = o.at;
            off = o.off;
            @do = o.@do;
            arms = o.arms;
            h = o.h;
            to = o.to;
            hold = o.hold;
            wear = o.wear;
            shy = o.shy;
            hidesBack = o.hidesBack;
            limp = o.limp;
            sites = o.sites;
            versions = o.versions;
        }
        public object Copy() => new StagePerson(this);
        public StagePerson Assign(StagePersonVersions o)
        {
            if (o == null) return this;
            if (o.@do != null) @do = o.@do;
            if (o.arms != null) arms = o.arms;
            if (o.hold != null) hold = o.hold;
            if (o.wear != null) wear = o.wear;
            return this;
        }
        List<string> IHereX.sites { get => sites; set => sites = value; }
    }

    public sealed partial class Stage : ICopy
    {
        public Stage() { }
        public Stage(Stage o)
        {
            if (o == null) return;
            pieces = o.pieces;
            people = o.people;
            car = o.car;
        }
        public object Copy() => new Stage(this);
    }
}
