// From packages/sim/src/k9.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class K9Unit : ICopy
    {
        public K9Unit() { }
        public K9Unit(K9Unit o)
        {
            if (o == null) return;
            phase = o.phase;
            at = o.at;
            since = o.since;
            dog = o.dog;
            handler = o.handler;
            path = o.path;
            home = o.home;
            petUntil = o.petUntil;
            petBy = o.petBy;
            pets = o.pets;
            chase = o.chase;
            sawRun = o.sawRun;
            sent = o.sent;
            tired = o.tired;
            calm = o.calm;
            calmed = o.calmed;
            asked = o.asked;
            toOfficer = o.toOfficer;
            find = o.find;
            found = o.found;
            pathAt = o.pathAt;
            bolt = o.bolt;
            heard = o.heard;
            booed = o.booed;
            hp = o.hp;
            lame = o.lame;
            down = o.down;
            outcry = o.outcry;
            track = o.track;
            tracked = o.tracked;
            donut = o.donut;
            hit = o.hit;
            round = o.round;
            brain = o.brain;
        }
        public object Copy() => new K9Unit(this);
    }

    public sealed partial class K9UnitDog : ICopy
    {
        public K9UnitDog() { }
        public K9UnitDog(K9UnitDog o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            mode = o.mode;
        }
        public object Copy() => new K9UnitDog(this);
    }

    public sealed partial class K9UnitHandler : ICopy, IWho, IFireManOrK9UnitHandler, IFireManOrK9UnitHandlerOrMedic, IAny3, IBodiesPerson, IStepRisingFindResultWho
    {
        public K9UnitHandler() { }
        public K9UnitHandler(K9UnitHandler o)
        {
            if (o == null) return;
            pos = o.pos;
            yaw = o.yaw;
            down = o.down;
            way = o.way;
        }
        public object Copy() => new K9UnitHandler(this);
        Vec3 IWho.pos { get => pos; set => pos = value; }
        double IWho.yaw { get => yaw; set => yaw = value; }
        Vec3 IFireManOrK9UnitHandler.pos { get => pos; set => pos = value; }
        double IFireManOrK9UnitHandler.yaw { get => yaw; set => yaw = value; }
        Vec3 IFireManOrK9UnitHandlerOrMedic.pos { get => pos; set => pos = value; }
        double IFireManOrK9UnitHandlerOrMedic.yaw { get => yaw; set => yaw = value; }
        Vec3 IAny3.pos { get => pos; set => pos = value; }
        double IAny3.yaw { get => yaw; set => yaw = value; }
        Vec3 IBodiesPerson.pos { get => pos; set => pos = value; }
        double IBodiesPerson.yaw { get => yaw; set => yaw = value; }
        double? IBodiesPerson.up { get => default; set => Js.NoField("K9UnitHandler", "up"); }
        object IBodiesPerson.pose { get => default; set => Js.NoField("K9UnitHandler", "pose"); }
        XZ IStepRisingFindResultWho.pos { get => pos; set => pos = (Vec3)value; }
        double IStepRisingFindResultWho.yaw { get => yaw; set => yaw = value; }
        object IStepRisingFindResultWho.pose { get => default; set => Js.NoField("K9UnitHandler", "pose"); }
    }

    [OneOf(typeof(K9UnitHandler), typeof(FireMan))]
    public interface IFireManOrK9UnitHandler : ICopy, IWho, IFireManOrK9UnitHandlerOrMedic, IAny3, IBodiesPerson, IStepRisingFindResultWho
    {
        new Vec3 pos { get; set; }
        new double yaw { get; set; }
    }

    public sealed partial class K9UnitHandlerWay : ICopy
    {
        public K9UnitHandlerWay() { }
        public K9UnitHandlerWay(K9UnitHandlerWay o)
        {
            if (o == null) return;
            at = o.at;
            path = o.path;
        }
        public object Copy() => new K9UnitHandlerWay(this);
    }

    public sealed partial class K9UnitChase : ICopy
    {
        public K9UnitChase() { }
        public K9UnitChase(K9UnitChase o)
        {
            if (o == null) return;
            who = o.who;
            at = o.at;
            pathAt = o.pathAt;
            caught = o.caught;
        }
        public object Copy() => new K9UnitChase(this);
    }

    public sealed partial class K9UnitDonut : ICopy
    {
        public K9UnitDonut() { }
        public K9UnitDonut(K9UnitDonut o)
        {
            if (o == null) return;
            at = o.at;
            took = o.took;
            said = o.said;
        }
        public object Copy() => new K9UnitDonut(this);
    }
}
