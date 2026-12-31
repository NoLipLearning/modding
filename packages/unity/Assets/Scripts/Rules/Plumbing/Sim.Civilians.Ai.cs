// From packages/sim/src/civilians/ai.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class WalksOnDef : ICopy, IWalksOnDef
    {
        public WalksOnDef() { }
        public WalksOnDef(WalksOnDef o)
        {
            if (o == null) return;
            id = o.id;
            chance = o.chance;
        }
        public WalksOnDef(IWalksOnDef o)
        {
            if (o == null) return;
            id = o.id;
            chance = o.chance;
        }
        public object Copy() => new WalksOnDef(this);
        string IWalksOnDef.id { get => id; set => id = value; }
        double? IWalksOnDef.chance { get => chance; set => chance = value; }
    }
    [OneOf(typeof(WalksOnDef))]
    public interface IWalksOnDef : ICopy
    {
        string id { get; set; }
        double? chance { get; set; }
    }
}
