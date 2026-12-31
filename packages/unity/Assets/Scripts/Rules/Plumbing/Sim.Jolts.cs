// From packages/sim/src/jolts.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Jolts : ICopy
    {
        public Jolts() { }
        public Jolts(Jolts o)
        {
            if (o == null) return;
            at = o.at;
            had = o.had;
            look = o.look;
            opened = o.opened;
        }
        public object Copy() => new Jolts(this);
    }

    public sealed partial class JoltsHad : ICopy
    {
        public JoltsHad() { }
        public JoltsHad(JoltsHad o)
        {
            if (o == null) return;
            until = o.until;
            loud = o.loud;
        }
        public object Copy() => new JoltsHad(this);
    }

    public sealed partial class JoltsLook : ICopy
    {
        public JoltsLook() { }
        public JoltsLook(JoltsLook o)
        {
            if (o == null) return;
            x = o.x;
            z = o.z;
            from = o.from;
            until = o.until;
        }
        public object Copy() => new JoltsLook(this);
    }

    public sealed partial class JoltsOpened : ICopy
    {
        public JoltsOpened() { }
        public JoltsOpened(JoltsOpened o)
        {
            if (o == null) return;
            id = o.id;
            x = o.x;
            z = o.z;
        }
        public object Copy() => new JoltsOpened(this);
    }

    public sealed partial class Noise : ICopy
    {
        public Noise() { }
        public Noise(Noise o)
        {
            if (o == null) return;
            at = o.at;
            far = o.far;
            near = o.near;
            loud = o.loud;
            not = o.not;
        }
        public object Copy() => new Noise(this);
    }

    public sealed partial class NoiseAt : ICopy, INoiseAt
    {
        public NoiseAt() { }
        public NoiseAt(NoiseAt o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
        }
        public NoiseAt(INoiseAt o)
        {
            if (o == null) return;
            x = o.x;
            y = o.y;
            z = o.z;
        }
        public object Copy() => new NoiseAt(this);
        double INoiseAt.x { get => x; set => x = value; }
        double? INoiseAt.y { get => y; set => y = value; }
        double INoiseAt.z { get => z; set => z = value; }
    }
    [OneOf(typeof(NoiseAt))]
    public interface INoiseAt : ICopy
    {
        double x { get; set; }
        double? y { get; set; }
        double z { get; set; }
    }

    public sealed partial class JoltsRulesNear : ICopy, ICivs, IJoltsRulesNear
    {
        public JoltsRulesNear() { }
        public JoltsRulesNear(JoltsRulesNear o)
        {
            if (o == null) return;
            who = o.who;
            pos = o.pos;
            suspect = o.suspect;
        }
        public JoltsRulesNear(IJoltsRulesNear o)
        {
            if (o == null) return;
            who = o.who;
            pos = o.pos;
            suspect = o.suspect;
        }
        public object Copy() => new JoltsRulesNear(this);
        string ICivs.who { get => who; set => who = value; }
        Vec3 ICivs.pos { get => pos; set => pos = value; }
        string IJoltsRulesNear.who { get => who; set => who = value; }
        Vec3 IJoltsRulesNear.pos { get => pos; set => pos = value; }
        bool? IJoltsRulesNear.suspect { get => suspect; set => suspect = value; }
    }
    [OneOf(typeof(JoltsRulesNear))]
    public interface IJoltsRulesNear : ICopy
    {
        string who { get; set; }
        Vec3 pos { get; set; }
        bool? suspect { get; set; }
    }

    public sealed partial class Civs : ICopy, IJoltsRulesNear, ICivs
    {
        public Civs() { }
        public Civs(Civs o)
        {
            if (o == null) return;
            who = o.who;
            pos = o.pos;
        }
        public Civs(ICivs o)
        {
            if (o == null) return;
            who = o.who;
            pos = o.pos;
        }
        public object Copy() => new Civs(this);
        string IJoltsRulesNear.who { get => who; set => who = value; }
        Vec3 IJoltsRulesNear.pos { get => pos; set => pos = value; }
        bool? IJoltsRulesNear.suspect { get => default; set => Js.NoField("Civs", "suspect"); }
        string ICivs.who { get => who; set => who = value; }
        Vec3 ICivs.pos { get => pos; set => pos = value; }
    }
    [OneOf(typeof(Civs))]
    public interface ICivs : ICopy, IJoltsRulesNear
    {
        new string who { get; set; }
        new Vec3 pos { get; set; }
    }
}
