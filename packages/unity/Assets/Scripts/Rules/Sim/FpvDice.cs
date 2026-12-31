// From packages/sim/src/fpvDice.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class FpvDice
    {
        /// <summary>The drone call's own dice: rolled the same on both co-op machines.</summary>
        public static double Roll(IRollF f)
        {
            var r = RngRules.CreateRng(Js.Ushr(f.dice, 0));
            var v = r.Next();
            f.dice = r.State();
            return v;
        }
    }
}
