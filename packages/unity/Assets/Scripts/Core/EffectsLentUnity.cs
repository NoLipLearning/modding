using System.Collections.Generic;
using UnityEngine;

namespace PaidLeave.Core
{
    /// Draws what the views in C# said through `EffectsLent`, with the same FlecksUnity and WaterUnity that the script engine uses.
    public sealed class EffectsLentUnity
    {
        public readonly EffectsLent Effects;
        readonly FlecksUnity flecks;
        readonly WaterUnity water;
        /// For each sheet of `Effects`, what WaterUnity knows it as.
        readonly List<WaterHost.Pool> pools = new List<WaterHost.Pool>();

        /// `flecks` has to be made with its billows. Whoever made the two gets rid of them.
        public EffectsLentUnity(FlecksUnity flecks, WaterUnity water)
        {
            (this.flecks, this.water) = (flecks, water);
            Effects = new EffectsLent(flecks.flecks, flecks.Billows.billows);
            // --old-flash: a shot only lights up what is around it.
            if (!flecks.Billows.Muzzles) Effects.Lent.flame = null;
        }

        /// Everything of this picture, once the stage has shown the scene and put the eye in its place. In place of `Draw` of the two.
        public void Draw(Camera eye)
        {
            for (var i = 0; i < Effects.Sheets.Count; i++)
            {
                var s = Effects.Sheets[i];
                if (i == pools.Count)
                {
                    pools.Add(new WaterHost.Pool { grid = s.grid, surface = s.surface, color = s.color });
                    water.pools.Add(pools[i]);
                }
                var p = pools[i];
                p.fresh |= s.fresh;
                p.seen = s.seen;
                s.fresh = s.seen = false;
                if (p.seen) s.at.CopyTo(p.at, 0);
            }
            flecks.Draw(eye);
            water.Draw();
            Effects.Drawn();
        }
    }
}
