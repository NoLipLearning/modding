// From packages/sim/src/tased.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Tased2
    {
        /// <summary>The cycle: the same as `equipment.taser.tasedFor`.</summary>
        public double cycle;
    }

    /// <summary>Tased in the seat: when the probes landed.</summary>
    public sealed partial class Tased
    {
        public double at;
    }

    /// <summary>The same in a frame: seconds since.</summary>
    public sealed partial class TasedFrame
    {
        public double @for;
    }

    public sealed partial class ZappedD
    {
        public Tased zapped;
    }

    public sealed partial class TasedFrameResult
    {
        public TasedFrame tased;
    }

    public static class TasedRules
    {
        /// <summary>
        /// What a taser does to a body, the same for everybody (Eric, Dec 23: "the taser should work on everyone the
        /// same when they get tased, not suppose to be a jump in the air, just a really shaky tense up to the ground").
        ///
        ///  1. every muscle locks where they stand, shaking hard;
        ///  2. they go over stiff, nobody bends to break the fall;
        ///  3. they lie there rigid, shaking, until the cycle is over, and then go slack.
        ///
        /// Everybody on foot is a ragdoll, and which way each one goes over is dealt in `ragdoll/tase.ts`. Somebody in
        /// a car seat only locks up in it (`zapped`).
        /// </summary>
        public static readonly Tased2 TASED = new Tased2 { cycle = 5.5 };

        /// <summary>Tased where he sits, and it is still running.</summary>
        public static bool Zapped(World world, IZappedD d) => d.zapped != null && world.t - d.zapped.at < TASED.cycle;

        /// <summary>For the picture.</summary>
        public static ITasedFrameResult TasedFrame(Tased t, double now) =>
            new TasedFrameResult { tased = new TasedFrame { @for = Js.Round((now - t.at) * 1000) / 1000 } };

        internal static readonly List<double> LOCKED = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = -0.12,
                ["headX"] = -0.28,
                ["shLx"] = -0.3,
                ["shLz"] = 0.04,
                ["elL"] = -1.75,
                ["shRx"] = -0.3,
                ["shRz"] = -0.04,
                ["elR"] = -1.75,
            }
        );

        internal const double HIPS = 0;

        internal const double TIP = 1;

        internal static readonly List<double> LEGS = new List<double> { 12, 13, 14, 15 };

        /// <summary>The body locked: arms, back and neck clenched. Somebody kneeling or lying locks as they are.</summary>
        public static List<double> LockedPose(List<double> from)
        {
            var @out = LOCKED.Slice();
            if ((from.At(HIPS) ?? 1) < 0.8 || Math.Abs(from.At(TIP) ?? 0) > 0.6)
                foreach (var i in new List<double> { HIPS, TIP, Js.Spread(LEGS) })
                    @out.Put(i, from.At(i) ?? @out[(int)i]);
            return @out;
        }

        /// <summary>How hard they shake, 0 to 1: hardest at the start, and over when the cycle is.</summary>
        public static double TasedPower(double s) =>
            s < 0
            || s >= TASED.cycle
                ? 0
                : Math.Min(Math.Min(1, s / 0.06), (TASED.cycle - s) / 0.25) * (1 - 0.4 * (s / TASED.cycle));

        /// <summary>How far each joint shakes (radians), in the order of a pose. The hips stay where they are.</summary>
        internal static readonly Table<double?> SHAKE = new Table<double?> {
            ["hipsY"] = 0,
            ["hipsRX"] = 0.012,
            ["spineX"] = 0.05,
            ["spineY"] = 0.05,
            ["headX"] = 0.07,
            ["headY"] = 0.07,
            ["shLx"] = 0.12,
            ["shLz"] = 0.07,
            ["elL"] = 0.16,
            ["shRx"] = 0.12,
            ["shRz"] = 0.07,
            ["elR"] = 0.16,
            ["hipLx"] = 0.05,
            ["kneeL"] = 0.07,
            ["hipRx"] = 0.05,
            ["kneeR"] = 0.07,
        };

        internal static readonly List<double> SIZES = SkeletonRules.POSE_KEYS.ConvertAll(k => SHAKE[k].Value);

        /// <summary>Lays the shaking over a pose: every joint on its own beat, ten to thirteen times a second.</summary>
        public static void TasedShake(List<double> @out, object id, double s)
        {
            var k = TasedPower(s);
            if (k <= 0) return;
            var seed = id is string ? Unsteady.SeedOf((string)id) : (double)id;
            for (int i = 0; i < SIZES.Count; i++)
            {
                var w = 2 * Math.PI * (10 + (i * 7 + seed) % 5 * 0.7);
                @out[i] += k * SIZES[i] * (V8.Sin(w * s + i * 2.4) + 0.4 * V8.Sin(w * 0.37 * s + i));
            }
        }
    }
}
