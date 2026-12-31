// client/src/render/waterCuts.ts (`cutsOf`); `wetAt` is in Town/WaterCuts.cs.
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    using Loose = PaidLeave.Sim.Loose;

    /// Where the water goes through things: every stream as a few straight lengths, and the wide place where it lands.
    public sealed class HoseCuts
    {
        const int PIECES = 3;
        /// How many there can be: three men at a hose, three lengths each and the splash.
        public const int MAX_CUTS = 3 * (PIECES + 1);
        const double STREAM_R = 0.55, SPLASH_R = 1;

        /// What the last `Of` found. The same list every time.
        public readonly List<Cut> cuts = new List<Cut>(MAX_CUTS);
        readonly Cut[] pool = new Cut[MAX_CUTS];
        readonly Loose jet = new Loose();
        readonly Vec3[] along = new Vec3[PIECES + 1];

        public HoseCuts()
        {
            for (var i = 0; i < MAX_CUTS; i++) pool[i] = new Cut();
        }

        public List<Cut> Of(TypesFrame f)
        {
            cuts.Clear();
            var jets = f?.fireCrew?.jets;
            if (jets == null) return cuts;
            foreach (var j in jets)
            {
                if (!(j.man == 1 || j.man == 3 || j.man == 5 || j.man >= 20)) continue;
                (jet.x, jet.y, jet.z, jet.vx, jet.vy, jet.vz) = (j.x, j.y, j.z, j.vx, j.vy, j.vz);
                for (var k = 0; k <= PIECES; k++) along[k] = Water.JetAt(jet, (j.t * k) / PIECES);
                var end = along[PIECES];
                for (var k = 1; k <= PIECES; k++) Add(along[k - 1].x, along[k - 1].y, along[k - 1].z, along[k].x, along[k].y, along[k].z, STREAM_R);
                Add(end.x, 0, end.z, end.x, end.y + 0.7, end.z, SPLASH_R);
            }
            return cuts;
        }

        void Add(double ax, double ay, double az, double bx, double by, double bz, double r)
        {
            if (cuts.Count >= MAX_CUTS) return;
            var c = pool[cuts.Count];
            (c.ax, c.ay, c.az, c.bx, c.by, c.bz, c.r) = (ax, ay, az, bx, by, bz, r);
            cuts.Add(c);
        }
    }
}
