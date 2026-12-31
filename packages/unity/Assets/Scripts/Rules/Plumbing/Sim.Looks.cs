// From packages/sim/src/looks.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Look : ICopy, ILook
    {
        public Look() { }
        public Look(Look o)
        {
            if (o == null) return;
            skin = o.skin;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
            outfit = o.outfit;
            build = o.build;
            hat = o.hat;
            glasses = o.glasses;
            hairdo = o.hairdo;
            old = o.old;
            barefoot = o.barefoot;
            sex = o.sex;
        }
        public Look(ILook o)
        {
            if (o == null) return;
            skin = o.skin;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
            outfit = o.outfit;
            build = o.build;
            hat = o.hat;
            glasses = o.glasses;
            hairdo = o.hairdo;
            old = o.old;
            barefoot = o.barefoot;
            sex = o.sex;
        }
        public Look(StreetEntry o)
        {
            if (o == null) return;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
            outfit = o.outfit;
            build = o.build;
            hat = o.hat;
            glasses = o.glasses;
            hairdo = o.hairdo;
            old = o.old;
            barefoot = o.barefoot;
        }
        public Look(IIncidentRolesExtrasLook o)
        {
            if (o == null) return;
            skin = o.skin;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
            outfit = o.outfit;
            build = o.build;
            hat = o.hat;
            glasses = o.glasses;
            hairdo = o.hairdo;
            old = o.old;
            barefoot = o.barefoot;
            sex = o.sex;
        }
        public Look(ManL o)
        {
            if (o == null) return;
            skin = o.skin;
            top = o.top;
            bottom = o.bottom;
            hair = o.hair;
            outfit = o.outfit;
            build = o.build;
            hat = o.hat;
            glasses = o.glasses;
            hairdo = o.hairdo;
            old = o.old;
            barefoot = o.barefoot;
        }
        public object Copy() => new Look(this);
        public Look Assign(IMineWear o)
        {
            if (o == null) return this;
            if (o.skin != null) skin = o.skin.Value;
            if (o.top != null) top = o.top.Value;
            if (o.bottom != null) bottom = o.bottom.Value;
            if (o.hair != null) hair = o.hair.Value;
            if (o.outfit != null) outfit = o.outfit;
            if (o.build != null) build = o.build;
            if (o.hat != null) hat = o.hat;
            if (o.glasses != null) glasses = o.glasses;
            if (o.hairdo != null) hairdo = o.hairdo;
            if (o.old != null) old = o.old;
            if (o.barefoot != null) barefoot = o.barefoot;
            if (o.sex != null) sex = o.sex;
            return this;
        }
        double ILook.skin { get => skin; set => skin = value; }
        double ILook.top { get => top; set => top = value; }
        double ILook.bottom { get => bottom; set => bottom = value; }
        double ILook.hair { get => hair; set => hair = value; }
        string ILook.outfit { get => outfit; set => outfit = value; }
        string ILook.build { get => build; set => build = value; }
        string ILook.hat { get => hat; set => hat = value; }
        bool? ILook.glasses { get => glasses; set => glasses = value; }
        string ILook.hairdo { get => hairdo; set => hairdo = value; }
        bool? ILook.old { get => old; set => old = value; }
        bool? ILook.barefoot { get => barefoot; set => barefoot = value; }
        string ILook.sex { get => sex; set => sex = value; }
    }
    [OneOf(typeof(Look))]
    public interface ILook : ICopy
    {
        double skin { get; set; }
        double top { get; set; }
        double bottom { get; set; }
        double hair { get; set; }
        string outfit { get; set; }
        string build { get; set; }
        string hat { get; set; }
        bool? glasses { get; set; }
        string hairdo { get; set; }
        bool? old { get; set; }
        bool? barefoot { get; set; }
        string sex { get; set; }
    }

    public sealed partial class CallLooksResult : ICopy
    {
        public CallLooksResult() { }
        public CallLooksResult(CallLooksResult o)
        {
            if (o == null) return;
            driver = o.driver;
            civilians = o.civilians;
            extras = o.extras;
        }
        public object Copy() => new CallLooksResult(this);
    }

    public sealed partial class InPictureOrderResult : ICopy
    {
        public InPictureOrderResult() { }
        public InPictureOrderResult(InPictureOrderResult o)
        {
            if (o == null) return;
            defs = o.defs;
            looks = o.looks;
        }
        public object Copy() => new InPictureOrderResult(this);
    }

    public sealed partial class All : ICopy
    {
        public All() { }
        public All(All o)
        {
            if (o == null) return;
            d = o.d;
            look = o.look;
        }
        public object Copy() => new All(this);
    }
}
