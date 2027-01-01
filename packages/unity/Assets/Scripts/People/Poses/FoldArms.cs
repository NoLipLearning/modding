// foldArms.ts: arms crossed, wrapped round oneself, a phone at the ear, writing on what the other hand holds. A pose has two angles
// for a shoulder and one for an elbow, and with those a forearm can't lie across the body; here the shoulder also turns.
using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.People
{
    public static class FoldArms
    {
        static readonly Vector3 _u = new Vector3();
        static readonly Vector3 _x = new Vector3();
        static readonly Vector3 _z = new Vector3();
        static readonly Matrix4 _m = new Matrix4();

        /// The shoulder's turn and the elbow's bend for an upper arm along `up` and a forearm along `fore`.
        public static (Quaternion q, double bend) Solve((double x, double y, double z) up, (double x, double y, double z) fore, int side = 1)
        {
            _u.Set(up.x * side, up.y, up.z).Normalize();
            var f = new Vector3(fore.x * side, fore.y, fore.z).Normalize();
            var bend = -_u.AngleTo(f);
            // The forearm bends towards +z of the upper arm, which hangs along -y.
            _z.Copy(f).AddScaledVector(_u, -f.Dot(_u)).Normalize();
            _u.Negate();
            _x.CrossVectors(_u, _z);
            return (new Quaternion().SetFromRotationMatrix(_m.MakeBasis(_x, _u, _z)), bend);
        }

        static (Quaternion q, double bend)? Way(double ux, double uy, double uz, double fx, double fy, double fz, int side) =>
            Solve((ux, uy, uz), (fx, fy, fz), side);

        /// The good hand on the arm that was shot.
        static (Quaternion q, double bend)? Hold(int side) => Way(0.05, -0.85, 0.5, -0.95, 0.4, 0.24, side);

        /// Left and right for each way of folding (null: that arm does as it likes). The numbers are which way the upper arm and the
        /// forearm point, for the left arm (+x out, +z ahead); the right one is mirrored.
        internal static readonly Dictionary<string, (Quaternion q, double bend)?[]> SOLVED = new Dictionary<string, (Quaternion q, double bend)?[]>
        {
            // The phone at the right ear, the elbow out in front.
            ["call"] = new[] { null, Way(0.53, -0.65, 0.4, -0.03, 0.96, 0.13, -1) },
            ["foldArms"] = new[] { Way(0.26, -0.95, 0.8, -0.93, 0.04, 0.3, 1), Way(0.25, -1, 0.52, -0.89, 0.08, 0.4, -1) },
            // The book across the front in the right hand, the left one writing on it.
            ["signing"] = new[] { Way(0.3, -0.55, 0.85, -0.64, 0.14, 0.76, 1), Way(0.12, -0.95, 0.15, -0.5, 0.1, 0.85, -1) },
            // The shopping held to the chest in the right arm.
            ["hugBag"] = new[] { null, Way(0.29, -0.89, 0.27, -0.57, -0.03, 0.74, -1) },
            ["holdL"] = new[] { null, Hold(-1) },
            ["holdR"] = new[] { Hold(1), null },
            ["hugSelf"] = new[] { Way(-0.09, -0.45, 0.72, -0.84, 0.14, 0.19, 1), Way(0.16, -0.7, 0.7, -1, 0.2, 0.41, -1) },
        };
    }

    public sealed class Fold
    {
        /// How fast arms fold and unfold (per second).
        const double RATE = 7;

        readonly double[] k = { 0, 0 };
        string kind = "foldArms";
        double last = -1;

        /// Lays the arms over the chest. `want` is null for not folded. A hand that is doing something with a word stays out of it.
        public void Apply(Arm[] arms, string want, bool busyL, bool busyR, double t)
        {
            var dt = t - last;
            last = t;
            var step = dt < 0 || dt > 0.5 ? 1 : 1 - V8.Exp(-RATE * dt);
            if (!string.IsNullOrEmpty(want)) kind = want;
            for (var i = 0; i < arms.Length; i++)
            {
                var arm = arms[i];
                var to = FoldArms.SOLVED[kind][i];
                var busy = i == 0 ? busyL : busyR;
                k[i] += ((!string.IsNullOrEmpty(want) && to != null && !busy ? 1 : 0) - k[i]) * step;
                var w = k[i];
                if (w < 0.002 || to == null) continue;
                // A breath lifts them.
                var breath = 0.02 * V8.Sin(t * 1.7);
                arm.sh.quaternion.Slerp(to.Value.q, w);
                arm.el.rotation.x += (to.Value.bend + breath - arm.el.rotation.x) * w;
            }
        }
    }
}
