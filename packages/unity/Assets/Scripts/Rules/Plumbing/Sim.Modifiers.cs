// From packages/sim/src/modifiers.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ModDef : ICopy
    {
        public ModDef() { }
        public ModDef(ModDef o)
        {
            if (o == null) return;
            id = o.id;
            name = o.name;
            blurb = o.blurb;
            group = o.group;
            since = o.since;
        }
        public object Copy() => new ModDef(this);
    }

    public sealed partial class ModIntentOddsOdds : ICopy, IModIntentOddsOdds
    {
        public ModIntentOddsOdds() { }
        public ModIntentOddsOdds(ModIntentOddsOdds o)
        {
            if (o == null) return;
            fight = o.fight;
            comply = o.comply;
        }
        public ModIntentOddsOdds(IModIntentOddsOdds o)
        {
            if (o == null) return;
            fight = o.fight;
            comply = o.comply;
        }
        public object Copy() => new ModIntentOddsOdds(this);
        double IModIntentOddsOdds.fight { get => fight; set => fight = value; }
        double IModIntentOddsOdds.comply { get => comply; set => comply = value; }
    }
    [OneOf(typeof(ModIntentOddsOdds))]
    public interface IModIntentOddsOdds : ICopy
    {
        double fight { get; set; }
        double comply { get; set; }
    }

    public sealed partial class Told : ICopy, ITold
    {
        public Told() { }
        public Told(Told o)
        {
            if (o == null) return;
            kind = o.kind;
            address = o.address;
        }
        public Told(ITold o)
        {
            if (o == null) return;
            kind = o.kind;
            address = o.address;
        }
        public object Copy() => new Told(this);
        string ITold.kind { get => kind; set => kind = value; }
        string ITold.address { get => address; set => address = value; }
    }
    [OneOf(typeof(Told))]
    public interface ITold : ICopy
    {
        string kind { get; set; }
        string address { get; set; }
    }
}
