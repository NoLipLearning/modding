// client/src/render/smokeEye.ts
using System;
using System.Collections.Generic;
using PaidLeave.Replay;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    /// What the bodycam pass needs to fill the picture with smoke.
    public static class SmokeEye
    {
        static readonly PostParams.Smoke look = new PostParams.Smoke
        {
            banks = Fours(4), from = Fours(HoseCuts.MAX_CUTS), to = Fours(HoseCuts.MAX_CUTS), eye = new double[16], lens = new double[2],
        };
        static readonly HoseCuts hoses = new HoseCuts();
        /// The four fires whose smoke reaches furthest, widest first.
        static readonly FrameFires[] worst = new FrameFires[4];
        static readonly double[] reach = new double[4];

        static double[][] Fours(int n)
        {
            var all = new double[n][];
            for (var i = 0; i < n; i++) all[i] = new double[] { 0, 0, 0, 1 };
            return all;
        }
        static void Set(double[] v, double x, double y, double z, double w) => (v[0], v[1], v[2], v[3]) = (x, y, z, w);

        /// The smoke in a frame as `cam` sees it, or null when the air is clear (which then costs nothing). The same object every time.
        public static PostParams.Smoke Seen(TypesFrame f, PerspectiveCamera cam)
        {
            if (!Banks(f?.fires)) return null;
            var cuts = hoses.Of(f);
            for (var i = 0; i < HoseCuts.MAX_CUTS; i++)
            {
                if (i >= cuts.Count)
                {
                    Set(look.from[i], 0, 0, 0, 0);
                    continue;
                }
                var c = cuts[i];
                Set(look.from[i], c.ax, c.ay, c.az, c.r);
                Set(look.to[i], c.bx, c.by, c.bz, c.r);
            }
            cam.UpdateMatrixWorld();
            Array.Copy(cam.matrixWorld.elements, look.eye, 16);
            var t = Math.Tan((cam.fov * Math.PI) / 360);
            look.lens[0] = t * cam.aspect;
            look.lens[1] = t;
            return look;
        }

        /// The smoke of these fires into `look.banks`; false when there is none.
        static bool Banks(List<FrameFires> fires)
        {
            // The four that reach furthest: with more alight than that, the rest are inside those.
            var kept = 0;
            var big = 0;
            var count = fires?.Count ?? 0;
            for (var n = 0; n < count; n++)
            {
                var x = fires[n];
                var r = Fires.SmokeReach(x.size, x.age, x.@out);
                if (r > 0.5) big++;
                var at = kept;
                while (at > 0 && r > reach[at - 1]) at--;
                if (at >= worst.Length) continue;
                if (kept < worst.Length) kept++;
                for (var k = kept - 1; k > at; k--) (worst[k], reach[k]) = (worst[k - 1], reach[k - 1]);
                (worst[at], reach[at]) = (x, r);
            }
            // Several fires share one cloud, or nobody would see the fight inside it.
            var share = 1 / Math.Sqrt(Math.Max(1, big));
            var any = false;
            for (var i = 0; i < look.banks.Length; i++)
            {
                if (i >= kept || reach[i] < 0.5)
                {
                    Set(look.banks[i], 0, 0, 0, 0);
                    continue;
                }
                var x = worst[i];
                any = true;
                // Water on it makes it worse, and it is thickest once they have drowned it.
                Set(look.banks[i], x.x, x.z, reach[i] * 1.15, share * (x.@out == null ? 0.35 + 0.3 * Math.Min(1, x.steam) : 0.8));
            }
            return any;
        }
    }
}
