using System;
using System.Collections.Generic;
using static PaidLeave.People.PoseKey;

namespace PaidLeave.People
{
    /// How an officer puts on each piece of riot gear: a few poses one after the other. Everybody who sees them sees it (Core/SuitUp.cs has the camera).
    public static class SuitUpMoves
    {
        /// From this moment on the piece is on them (s).
        public const double ON = 0.3;
        static List<double> P(params (int at, double v)[] set)
        {
            var p = new List<double>(Sim.SkeletonRules.POSES["idle"]);
            foreach (var (at, v) in set) p[at] = v;
            return p;
        }
        /// On one leg, the other knee up, both hands on that shin.
        static List<double> Shin(bool left) => P((SpineX, 0.8), (HeadX, 0.3), (SpineY, left ? 0.15 : -0.15), (ShLx, left ? -0.95 : -0.85), (ShLz, left ? 0.0 : -0.3), (ElL, -0.15), (ShRx, left ? -0.85 : -0.95), (ShRz, left ? 0.3 : 0.0), (ElR, -0.15),
            (left ? HipLx : HipRx, -1.7), (left ? KneeL : KneeR, 1.5), (left ? HipRx : HipLx, 0.06), (left ? KneeR : KneeL, 0.04));
        static readonly List<double> OVER = P((SpineX, -0.12), (HeadX, -0.1), (ShLx, -2.75), (ShLz, 0.25), (ElL, -0.5), (ShRx, -2.75), (ShRz, -0.25), (ElR, -0.5));
        static List<double> Tug(double turn) => P((SpineX, 0.1), (SpineY, turn), (HeadX, 0.3), (HeadY, -turn), (ShLx, -0.05), (ShLz, -0.1), (ElL, -1.5), (ShRx, -0.05), (ShRz, 0.1), (ElR, -1.5));
        /// The one arm out, the other hand on it.
        static List<double> Strap(bool left) => P((SpineX, 0.08), (SpineY, left ? 0.2 : -0.2), (HeadX, 0.25), (HeadY, left ? 0.35 : -0.35),
            (left ? ShLx : ShRx, -1.2), (left ? ShLz : ShRz, left ? 0.1 : -0.1), (left ? ElL : ElR, -0.35), (left ? ShRx : ShLx, -1.0), (left ? ShRz : ShLz, left ? 0.55 : -0.55), (left ? ElR : ElL, -0.75));
        static List<double> Face(double nod, double up = 0) => P((SpineX, nod * 0.4), (HeadX, nod), (ShLx, -1.45 - up), (ShLz, -0.24), (ElL, -1.75), (ShRx, -1.45 - up), (ShRz, 0.24), (ElR, -1.75));
        static readonly List<double> CROWN = P((SpineX, -0.05), (HeadX, -0.05), (ShLx, -2.5), (ShLz, 0.0), (ElL, -1.0), (ShRx, -2.5), (ShRz, 0.0), (ElR, -1.0));
        static List<double> Shake(double turn) => P((HeadX, 0.12), (HeadY, turn), (ShLx, 0.1), (ShLz, 0.3), (ElL, -0.3), (ShRx, 0.1), (ShRz, -0.3), (ElR, -0.3));
        /// The shield up, and the other fist on it.
        static List<double> Knock(bool hit) => P((SpineX, 0.06), (SpineY, hit ? 0.18 : -0.12), (HeadX, -0.05), (ShLx, -0.85), (ShLz, 0.05), (ElL, -1.15), (ShRx, hit ? -1.15 : -0.7), (ShRz, hit ? 0.35 : -0.2), (ElR, hit ? -0.95 : -1.7),
            (HipLx, -0.2), (HipRx, 0.16));

        static readonly Dictionary<string, (double at, List<double> pose)[]> MOVES = new Dictionary<string, (double, List<double>)[]>
        {
            ["riotLegs"] = new[] { (0.16, Shin(true)), (0.46, Shin(true)), (0.62, Shin(false)), (0.92, Shin(false)) },
            ["riotArmor"] = new[] { (0.18, OVER), (0.3, OVER), (0.46, Tug(0.28)), (0.6, Tug(-0.28)), (0.74, Tug(0.2)), (0.92, Tug(0)) },
            ["riotArms"] = new[] { (0.16, Strap(true)), (0.42, Strap(true)), (0.58, Strap(false)), (0.9, Strap(false)) },
            ["riotMask"] = new[] { (0.16, Face(-0.1)), (0.3, Face(0.38)), (0.5, Face(-0.28, 0.1)), (0.66, Face(0.1)), (0.92, Face(0)) },
            ["riotHelmet"] = new[] { (0.16, CROWN), (0.28, CROWN), (0.4, Face(0.32, 0.9)), (0.56, Shake(0.55)), (0.7, Shake(-0.55)), (0.84, Shake(0.4)), (0.98, Shake(0)) },
            ["riotShield"] = new[] { (0.22, Knock(false)), (0.4, Knock(true)), (0.56, Knock(false)), (0.72, Knock(true)), (0.88, Knock(false)), (1.5, Knock(false)) },
        };
        public static bool Has(string piece) => piece != null && MOVES.ContainsKey(piece);
        public static double Long(string piece) => MOVES[piece][MOVES[piece].Length - 1].at + 0.3;
        /// The pose `k` seconds after they took hold of it.
        public static List<double> At(string piece, double k)
        {
            var all = MOVES[piece];
            var n = 0;
            while (n < all.Length && all[n].at <= k) n++;
            if (n == 0) return all[0].pose;
            if (n == all.Length) return all[n - 1].pose;
            var (from, to) = (all[n - 1], all[n]);
            var s = (k - from.at) / (to.at - from.at);
            s = s * s * (3 - 2 * s);
            var p = new List<double>(from.pose);
            for (var i = 0; i < p.Count; i++) p[i] += (to.pose[i] - p[i]) * s;
            // Hopping on the one leg to stay up.
            if (piece == "riotLegs") p[HipsY] += 0.045 * Math.Abs(Math.Sin(k * 15));
            return p;
        }
    }
}
