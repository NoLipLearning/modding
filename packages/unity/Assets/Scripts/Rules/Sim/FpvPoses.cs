// From packages/sim/src/fpvPoses.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class FpvPoseAt
    {
        public double up;
        public double side;
        public bool bag;
        public double panic;
        public double? v;
    }

    public sealed partial class ShapeArg
    {
        public double up;
        public double side;
        public double panic;
        public double? v;
    }

    public static class FpvPoses
    {
        internal static double Sin(double a) => V8.Sin(a);

        internal static double Abs(double a) => Math.Abs(a);

        internal static Table<double?> Crouched(double b) =>
            new Table<double?> {
                ["hipsY"] = 0.97 - 0.97 * (1 - V8.Cos(b / 2)) + 0.07 * b,
                ["hipLx"] = -b / 2,
                ["kneeL"] = b,
                ["hipRx"] = -b / 2,
                ["kneeR"] = b,
            };

        internal static readonly List<double> RUN = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.34,
                ["headX"] = -0.12,
                ["elR"] = -1.35,
                ["elL"] = -1.3,
                ["shRz"] = -0.16,
                ["shLz"] = 0.16,
            }
        );

        internal static readonly List<double> LOOK = MoveKit.Over(
            RUN,
            new Table<double?> { ["spineX"] = 0.24, ["shRz"] = -0.5, ["elR"] = -1 }
        );

        internal static readonly List<double> DUCK = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.75)) {
                ["hipsRX"] = 0.3,
                ["spineX"] = 0.72,
                ["headX"] = 0.42,
                ["shLx"] = -2.05,
                ["shLz"] = 0.42,
                ["elL"] = -1.75,
                ["shRx"] = -2.05,
                ["shRz"] = -0.42,
                ["elR"] = -1.75,
            }
        );

        internal static readonly List<double> DIVE = SkeletonRules.Pose(
            new Table<double?>(Crouched(1.15)) {
                ["hipsRX"] = 0.42,
                ["spineX"] = 0.8,
                ["headX"] = 0.3,
                ["shLx"] = -1.5,
                ["shLz"] = 0.75,
                ["elL"] = -0.7,
                ["shRx"] = -2.2,
                ["shRz"] = -0.35,
                ["elR"] = -1.7,
            }
        );

        internal static readonly List<double> WIND = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.35)) {
                ["spineX"] = -0.12,
                ["spineY"] = -0.55,
                ["headX"] = -0.35,
                ["shRx"] = -2.5,
                ["shRz"] = -0.55,
                ["elR"] = -1,
                ["hipRx"] = 0.14,
            }
        );

        internal static readonly List<double> SWING = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.3)) {
                ["spineX"] = 0.38,
                ["spineY"] = 0.6,
                ["headX"] = -0.25,
                ["shRx"] = -1.25,
                ["shRz"] = 0.35,
                ["elR"] = -0.15,
                ["hipLx"] = -0.35,
            }
        );

        internal static readonly List<double> HIDE = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.42,
                ["hipsRX"] = 0.35,
                ["spineX"] = 0.4,
                ["headX"] = -0.25,
                ["shLx"] = -1.55,
                ["shLz"] = 0.3,
                ["elL"] = -1.9,
                ["shRx"] = -1.55,
                ["shRz"] = -0.3,
                ["elR"] = -1.9,
                ["hipLx"] = -1.75,
                ["kneeL"] = 2,
                ["hipRx"] = -1.6,
                ["kneeR"] = 1.9,
            }
        );

        internal static readonly List<double> SPENT = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.5)) {
                ["hipsRX"] = 0.4,
                ["spineX"] = 0.5,
                ["headX"] = -0.4,
                ["shLx"] = -1,
                ["shLz"] = 0.12,
                ["elL"] = -0.25,
                ["shRx"] = -1,
                ["shRz"] = -0.12,
                ["elR"] = -0.25,
            }
        );

        /// <summary>How many different ways there are of doing it. The caller picks, never the same one twice running.</summary>
        public static readonly Table<double?> VARIANTS = new Table<double?> {
            ["run"] = 7,
            ["duck"] = 8,
            ["swat"] = 5,
            ["hide"] = 3,
            ["statue"] = 4,
            ["help"] = 4,
        };

        // Ways to run. 1: both arms waving overhead. 2: the bag held over the head like an umbrella. 3: bent right over with
        // the arms trailing behind. 4: hands clamped over the ears.
        internal static readonly List<double> FLAIL = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.12,
                ["headX"] = 0.1,
                ["shLx"] = -2.65,
                ["shLz"] = 0.45,
                ["elL"] = -0.5,
                ["shRx"] = -2.65,
                ["shRz"] = -0.45,
                ["elR"] = -0.5,
            }
        );

        internal static readonly List<double> UMBRELLA = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.3,
                ["headX"] = 0.12,
                ["shRx"] = -2.55,
                ["shRz"] = -0.12,
                ["elR"] = -0.75,
                ["elL"] = -1.3,
                ["shLz"] = 0.16,
            }
        );

        internal static readonly List<double> TRAIL = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.85,
                ["headX"] = -0.55,
                ["shLx"] = 0.75,
                ["shLz"] = 0.3,
                ["elL"] = -0.12,
                ["shRx"] = 0.75,
                ["shRz"] = -0.3,
                ["elR"] = -0.12,
            }
        );

        internal static readonly List<double> EARS = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.38,
                ["headX"] = 0.22,
                ["shLx"] = -1.55,
                ["shLz"] = 0.75,
                ["elL"] = -2.3,
                ["shRx"] = -1.55,
                ["shRz"] = -0.75,
                ["elR"] = -2.3,
            }
        );

        // Ways to duck. 1: down low with an arm out. 2: onto one knee under the bag. 3: over backward, limbo, arms wide.
        // 4: a flinch to one side with an elbow up.
        internal static readonly List<double> KNEE = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.5,
                ["spineX"] = 0.55,
                ["headX"] = 0.45,
                ["hipLx"] = -1.45,
                ["kneeL"] = 1.5,
                ["hipRx"] = 0.05,
                ["kneeR"] = 1.5,
                ["shRx"] = -2.45,
                ["shRz"] = 0.1,
                ["elR"] = -1.1,
                ["shLx"] = -1.9,
                ["shLz"] = 0.3,
                ["elL"] = -2,
            }
        );

        internal static readonly List<double> LIMBO = SkeletonRules.Pose(
            new Table<double?>(Crouched(1)) {
                ["spineX"] = -0.75,
                ["headX"] = -0.25,
                ["shLx"] = -0.5,
                ["shLz"] = 1.25,
                ["elL"] = -0.35,
                ["shRx"] = -0.5,
                ["shRz"] = -1.25,
                ["elR"] = -0.35,
            }
        );

        internal static readonly List<double> FLINCH = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.6)) {
                ["spineX"] = 0.4,
                ["spineY"] = 0.7,
                ["headX"] = 0.3,
                ["headY"] = 0.5,
                ["shRx"] = -1.75,
                ["shRz"] = -0.5,
                ["elR"] = -2.1,
                ["shLx"] = 0.35,
                ["shLz"] = 0.7,
                ["elL"] = -0.6,
            }
        );

        // Ways to hit back. 1: both hands slapping overhead. 2: a high kick. 3: the bag straight down from above.
        // 4: one hand over the eyes, the other pushing it away.
        internal static readonly List<double> SLAP_L = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.2)) {
                ["headX"] = -0.3,
                ["shLx"] = -2.8,
                ["shLz"] = 0.2,
                ["elL"] = -0.3,
                ["shRx"] = -1.9,
                ["shRz"] = -0.4,
                ["elR"] = -1.4,
            }
        );

        internal static readonly List<double> SLAP_R = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.2)) {
                ["headX"] = -0.3,
                ["shRx"] = -2.8,
                ["shRz"] = -0.2,
                ["elR"] = -0.3,
                ["shLx"] = -1.9,
                ["shLz"] = 0.4,
                ["elL"] = -1.4,
            }
        );

        internal static readonly List<double> CHAMBER = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.3)) {
                ["spineX"] = 0.1,
                ["hipRx"] = -1.5,
                ["kneeR"] = 1.8,
                ["shLx"] = -0.9,
                ["shLz"] = 0.5,
                ["elL"] = -1.5,
                ["shRx"] = -0.5,
                ["shRz"] = -0.7,
                ["elR"] = -1.2,
            }
        );

        internal static readonly List<double> KICK = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.95,
                ["spineX"] = -0.42,
                ["headX"] = 0.1,
                ["hipLx"] = 0.1,
                ["kneeL"] = 0.15,
                ["hipRx"] = -1.85,
                ["kneeR"] = 0.12,
                ["shLx"] = -0.4,
                ["shLz"] = 1.1,
                ["elL"] = -0.4,
                ["shRx"] = 0.5,
                ["shRz"] = -0.9,
                ["elR"] = -0.4,
            }
        );

        internal static readonly List<double> RAISED = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = -0.22,
                ["headX"] = -0.4,
                ["shLx"] = -2.9,
                ["shLz"] = -0.1,
                ["elL"] = -0.7,
                ["shRx"] = -2.9,
                ["shRz"] = 0.1,
                ["elR"] = -0.7,
            }
        );

        internal static readonly List<double> SLAM = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.6)) {
                ["hipsRX"] = 0.2,
                ["spineX"] = 0.75,
                ["headX"] = -0.3,
                ["shLx"] = -1.2,
                ["shLz"] = -0.12,
                ["elL"] = -0.15,
                ["shRx"] = -1.2,
                ["shRz"] = 0.12,
                ["elR"] = -0.15,
            }
        );

        internal static readonly List<double> FEND = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.35)) {
                ["spineX"] = -0.15,
                ["headX"] = 0.25,
                ["headY"] = -0.45,
                ["shLx"] = -1.9,
                ["shLz"] = -0.35,
                ["elL"] = -2,
                ["shRx"] = -1.6,
                ["shRz"] = -0.1,
                ["elR"] = -0.2,
            }
        );

        // Ways to hide. 1: flat to it, peeking out. 2: curled right up with the arms over the head.
        internal static readonly List<double> PEEK = MoveKit.Over(
            HIDE,
            new Table<double?> {
                ["hipsY"] = 0.55,
                ["spineX"] = 0.15,
                ["spineY"] = 0.35,
                ["headX"] = -0.1,
                ["hipLx"] = -1.5,
                ["kneeL"] = 1.75,
                ["hipRx"] = -1.35,
                ["kneeR"] = 1.6,
                ["shLx"] = -0.9,
                ["elL"] = -1.4,
            }
        );

        internal static readonly List<double> BALL = MoveKit.Over(
            HIDE,
            new Table<double?> {
                ["hipsY"] = 0.38,
                ["spineX"] = 0.8,
                ["headX"] = 0.55,
                ["shLx"] = -2.2,
                ["shLz"] = 0.35,
                ["elL"] = -2,
                ["shRx"] = -2.2,
                ["shRz"] = -0.35,
                ["elR"] = -2,
            }
        );

        // Pulling a net off somebody on the ground: down with both hands, and lean back.
        internal static readonly List<double> REACH = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.95)) {
                ["hipsRX"] = 0.35,
                ["spineX"] = 0.8,
                ["headX"] = -0.3,
                ["shLx"] = -1.3,
                ["shLz"] = 0.12,
                ["elL"] = -0.2,
                ["shRx"] = -1.3,
                ["shRz"] = -0.12,
                ["elR"] = -0.2,
            }
        );

        internal static readonly List<double> HAUL = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.8)) {
                ["spineX"] = 0.1,
                ["headX"] = 0.15,
                ["shLx"] = -1.15,
                ["shLz"] = 0.25,
                ["elL"] = -1.2,
                ["shRx"] = -1.15,
                ["shRz"] = -0.25,
                ["elR"] = -1.2,
            }
        );

        // The other ways to get somebody out of it: run round them with an end of it, walk off backward with their ankles, and
        // one foot on them.
        internal static readonly List<double> UNWIND = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.25,
                ["spineY"] = 0.5,
                ["headX"] = 0.1,
                ["headY"] = 0.55,
                ["shLx"] = -1,
                ["shLz"] = 0.95,
                ["elL"] = -0.25,
                ["shRx"] = -1.35,
                ["shRz"] = 0.35,
                ["elR"] = -0.7,
            }
        );

        internal static readonly List<double> ANKLES = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.7)) {
                ["spineX"] = -0.12,
                ["headX"] = 0.3,
                ["shLx"] = -0.75,
                ["shLz"] = 0.08,
                ["elL"] = -0.45,
                ["shRx"] = -0.75,
                ["shRz"] = -0.08,
                ["elR"] = -0.45,
            }
        );

        internal static readonly List<double> BOOT_ON = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.25)) {
                ["spineX"] = 0.55,
                ["headX"] = -0.1,
                ["hipRx"] = -1.15,
                ["kneeR"] = 0.95,
                ["shLx"] = -1,
                ["shLz"] = 0.1,
                ["elL"] = -0.15,
                ["shRx"] = -1,
                ["shRz"] = -0.1,
                ["elR"] = -0.15,
            }
        );

        internal static readonly List<double> BOOT_UP = MoveKit.Over(
            BOOT_ON,
            new Table<double?> {
                ["spineX"] = -0.3,
                ["headX"] = -0.25,
                ["shLx"] = -1.75,
                ["elL"] = -0.9,
                ["shRx"] = -1.75,
                ["elR"] = -0.9,
            }
        );

        // Inside one: both hands out against it with the knees together, and blind under it, feeling about.
        internal static readonly List<double> TANGLE = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.45)) {
                ["spineX"] = 0.15,
                ["headX"] = -0.15,
                ["shLx"] = -1.6,
                ["shLz"] = 0.75,
                ["elL"] = -0.7,
                ["shRx"] = -1.6,
                ["shRz"] = -0.75,
                ["elR"] = -0.7,
            }
        );

        internal static readonly List<double> HOOD = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.25)) {
                ["spineX"] = -0.08,
                ["headX"] = -0.2,
                ["shLx"] = -1.5,
                ["shLz"] = 0.25,
                ["elL"] = -0.15,
                ["shRx"] = -1.5,
                ["shRz"] = -0.25,
                ["elR"] = -0.15,
            }
        );

        // Running on in one, and getting out of it: both hands to the edge at the waist, up over the head, and away behind.
        internal static readonly List<double> NETRUN = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.32,
                ["headX"] = -0.1,
                ["shLx"] = -1.45,
                ["shLz"] = 0.6,
                ["elL"] = -1,
                ["shRx"] = -1.45,
                ["shRz"] = -0.6,
                ["elR"] = -1,
            }
        );

        internal static readonly List<double> EDGE = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.42,
                ["headX"] = 0.25,
                ["shLx"] = -0.35,
                ["shLz"] = 0.12,
                ["elL"] = -0.75,
                ["shRx"] = -0.35,
                ["shRz"] = -0.12,
                ["elR"] = -0.75,
            }
        );

        internal static readonly List<double> OVERHEAD = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.05,
                ["headX"] = 0.3,
                ["shLx"] = -2.85,
                ["shLz"] = 0.3,
                ["elL"] = -0.35,
                ["shRx"] = -2.85,
                ["shRz"] = -0.3,
                ["elR"] = -0.35,
            }
        );

        internal static readonly List<double> BEHIND_HEAD = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.38,
                ["headX"] = 0.35,
                ["shLx"] = -3.1,
                ["shLz"] = 0.5,
                ["elL"] = -1.5,
                ["shRx"] = -3.1,
                ["shRz"] = -0.5,
                ["elR"] = -1.5,
            }
        );

        // 5: elbows out and flapping. 6: a hand over the eyes and the other one feeling the way.
        internal static readonly List<double> CHICKEN = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.42,
                ["headX"] = -0.3,
                ["shLx"] = -0.35,
                ["shLz"] = 1.15,
                ["elL"] = -2.2,
                ["shRx"] = -0.35,
                ["shRz"] = -1.15,
                ["elR"] = -2.2,
            }
        );

        internal static readonly List<double> BLIND = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.05,
                ["headX"] = 0.25,
                ["shLx"] = -1.95,
                ["shLz"] = -0.3,
                ["elL"] = -2.05,
                ["shRx"] = -1.6,
                ["shRz"] = -0.15,
                ["elR"] = -0.1,
            }
        );

        /// <summary>Ducks that need more than a pose: right round with the arms out, and hopping on one leg.</summary>
        public const double SPIN = 5;

        public const double HOP = 6;

        internal static readonly List<double> TWIRL = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.3)) {
                ["spineX"] = -0.1,
                ["headX"] = -0.35,
                ["shLx"] = -0.3,
                ["shLz"] = 1.5,
                ["elL"] = -0.15,
                ["shRx"] = -0.3,
                ["shRz"] = -1.5,
                ["elR"] = -0.15,
            }
        );

        internal static readonly List<double> HOPPING = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.35)) {
                ["spineX"] = 0.2,
                ["headX"] = 0.1,
                ["hipRx"] = -1.6,
                ["kneeR"] = 1.7,
                ["shLx"] = -2.5,
                ["shLz"] = 0.35,
                ["elL"] = -1.9,
                ["shRx"] = -2.5,
                ["shRz"] = -0.35,
                ["elR"] = -1.9,
            }
        );

        /// <summary>7: nearly sitting, both hands up and shaking.</summary>
        internal static readonly List<double> NOPE = SkeletonRules.Pose(
            new Table<double?>(Crouched(1.25)) {
                ["spineX"] = 0.15,
                ["headX"] = 0.35,
                ["headY"] = 0.4,
                ["shLx"] = -1.7,
                ["shLz"] = 0.55,
                ["elL"] = -1,
                ["shRx"] = -1.7,
                ["shRz"] = -0.55,
                ["elR"] = -1,
            }
        );

        // Shop dummies: hand on hip and one out, a wave, a stroll that stopped, and arms straight out.
        internal static readonly List<List<double>> STATUES = new List<List<double>> {
            SkeletonRules.Pose(
                new Table<double?> {
                    ["spineX"] = -0.05,
                    ["headY"] = 0.35,
                    ["shLx"] = -0.2,
                    ["shLz"] = 0.75,
                    ["elL"] = -1.75,
                    ["shRx"] = -0.7,
                    ["shRz"] = -0.5,
                    ["elR"] = -0.7,
                }
            ),
            SkeletonRules.Pose(
                new Table<double?> {
                    ["spineX"] = -0.06,
                    ["headY"] = -0.3,
                    ["shRx"] = -2.5,
                    ["shRz"] = -0.45,
                    ["elR"] = -0.7,
                    ["shLx"] = 0.1,
                    ["shLz"] = 0.18,
                    ["elL"] = -0.3,
                }
            ),
            SkeletonRules.Pose(
                new Table<double?> {
                    ["hipLx"] = -0.45,
                    ["kneeL"] = 0.25,
                    ["hipRx"] = 0.35,
                    ["kneeR"] = 0.3,
                    ["hipsY"] = 0.92,
                    ["shRx"] = -0.75,
                    ["elR"] = -0.9,
                    ["shLx"] = 0.5,
                    ["elL"] = -0.7,
                }
            ),
            SkeletonRules.Pose(
                new Table<double?> {
                    ["headX"] = -0.1,
                    ["shLx"] = -0.1,
                    ["shLz"] = 1.4,
                    ["elL"] = -0.05,
                    ["shRx"] = -0.1,
                    ["shRz"] = -1.4,
                    ["elR"] = -0.05,
                }
            ),
        };

        internal static readonly List<double> HUG = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.45)) {
                ["spineX"] = 0.12,
                ["headX"] = 0.15,
                ["headY"] = 0.5,
                ["shLx"] = -1.35,
                ["shLz"] = 0.05,
                ["elL"] = -1.15,
                ["shRx"] = -1.35,
                ["shRz"] = -0.05,
                ["elR"] = -1.15,
            }
        );

        internal static readonly List<double> BEHIND = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.85)) {
                ["spineX"] = 0.2,
                ["headX"] = 0.05,
                ["headY"] = 0.35,
                ["shLx"] = -1.5,
                ["shLz"] = 0.15,
                ["elL"] = -0.75,
                ["shRx"] = -1.5,
                ["shRz"] = -0.15,
                ["elR"] = -0.75,
            }
        );

        internal static readonly List<double> TIPTOE = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.5)) {
                ["spineX"] = 0.35,
                ["headX"] = -0.25,
                ["shLx"] = -0.95,
                ["shLz"] = 0.2,
                ["elL"] = -1.6,
                ["shRx"] = -0.95,
                ["shRz"] = -0.2,
                ["elR"] = -1.6,
            }
        );

        internal static readonly List<List<double>> RUNS = new List<List<double>> {
            RUN,
            FLAIL,
            UMBRELLA,
            TRAIL,
            EARS,
            CHICKEN,
            BLIND,
        };

        internal static readonly List<List<double>> DUCKS = new List<List<double>> {
            DUCK,
            DIVE,
            KNEE,
            LIMBO,
            FLINCH,
            TWIRL,
            HOPPING,
            NOPE,
        };

        internal static readonly List<List<double>> HIDES = new List<List<double>> { HIDE, PEEK, BALL };

        /// <summary>Wind up, land it at 0.45 s, and what the arm does after.</summary>
        internal static readonly List<List<List<double>>> SWATS = new List<List<List<double>>> {
            new List<List<double>> { WIND, SWING, WIND },
            new List<List<double>> { SLAP_R, SLAP_L, SLAP_R },
            new List<List<double>> { CHAMBER, KICK, CHAMBER },
            new List<List<double>> { RAISED, SLAM, RAISED },
            new List<List<double>> {
                FEND,
                MoveKit.Over(FEND, new Table<double?> { ["elR"] = -1.5, ["spineX"] = -0.3 }),
                FEND,
            },
        };

        internal static List<double> Mix(List<double> a, List<double> b, double k) =>
            a.Map((v, i) => v + (b[(int)i] - v) * Math.Min(1, Math.Max(0, k)));

        /// <summary>Out against the net, shaking there, and snapped back (0 in, 1 out), once a turn.</summary>
        internal static double Punch(double turn)
        {
            var u = turn % 1;
            return u < 0.2 ? u / 0.2 : u < 0.65 ? 1 : Math.Max(0, 1 - (u - 0.65) / 0.12);
        }

        /// <summary>
        /// The pose for `mode`, `t` seconds in. `clock` runs on, for what never stops moving. `up` and `side`: where the
        /// drone is, from their eyes. `bag`: there is still something to hold on to.
        /// </summary>
        public static List<double> FpvPose(string mode, double t, double clock, FpvPoseAt at)
        {
            var v = at.v ?? 0;
            var o = Shape(mode, t, clock, at);
            // The bag swings out wide from the hand that has it: that arm hangs straighter than the other.
            if (at.bag && (mode == "look" || mode == "run" && v == 0))
            {
                o.Put(MoveKit.Ix("elR"), -0.55);
                o.Put(MoveKit.Ix("shRz"), -0.42);
            }
            return o;
        }

        internal static List<double> Shape(string mode, double t, double clock, IShapeArg arg)
        {
            var v = arg.v ?? 0;
            switch (mode)
            {
                case "run":
                {
                    var o = RUNS[(int)v].Slice();
                    if (v == 1)
                    {
                        MoveKit.Add(o, "shLx", 0.45 * Sin(clock * 10));
                        MoveKit.Add(o, "shRx", 0.45 * Sin(clock * 10 + 2.2));
                        MoveKit.Add(o, "shLz", 0.25 * Sin(clock * 7));
                        MoveKit.Add(o, "shRz", 0.25 * Sin(clock * 7.7));
                    }
                    else if (v == 3)
                    {
                        MoveKit.Add(o, "shLz", 0.2 * Sin(clock * 9));
                        MoveKit.Add(o, "shRz", 0.2 * Sin(clock * 9));
                    }
                    if (v == 5)
                    {
                        var flap = 0.4 * Sin(clock * 15);
                        MoveKit.Add(o, "shLz", flap);
                        MoveKit.Add(o, "shRz", -flap);
                    }
                    else if (v == 6)
                    {
                        MoveKit.Add(o, "shRz", 0.5 * Sin(clock * 4.5));
                        MoveKit.Add(o, "spineY", 0.25 * Sin(clock * 3));
                    }
                    // Shoulders up, head going from side to side to find where the noise is.
                    MoveKit.Add(o, "headY", 0.4 * Sin(clock * 2.1) + 0.12 * Sin(clock * 5.3));
                    MoveKit.Add(o, "spineX", 0.08 * arg.panic + 0.05 * Sin(clock * 1.3));
                    MoveKit.Add(o, "spineY", 0.1 * Sin(clock * 1.7));
                    return o;
                }
                case "look":
                {
                    var o = LOOK.Slice();
                    var s = Js.Or(arg.side, 1);
                    MoveKit.Add(o, "headY", Math.Max(-1, Math.Min(1, s)) * 0.95);
                    MoveKit.Add(o, "spineY", Math.Max(-1, Math.Min(1, s)) * 0.45);
                    MoveKit.Add(o, "headX", -Math.Max(0, Math.Min(0.5, arg.up)) * 0.6);
                    return o;
                }
                case "duck":
                {
                    var o = Mix(DUCK, DUCKS[(int)v], Js.Truthy(v) ? t / 0.16 : 0);
                    if (v == 3)
                    {
                        // Arms going round to stay up.
                        MoveKit.Add(o, "shLx", 0.5 * Sin(clock * 12));
                        MoveKit.Add(o, "shRx", 0.5 * Sin(clock * 12 + 1.6));
                        return o;
                    }
                    if (v == SPIN) return o;
                    if (v == HOP)
                    {
                        var up = Abs(Sin(clock * 9));
                        MoveKit.Add(o, "hipsY", 0.07 * up);
                        MoveKit.Add(o, "spineX", 0.12 * Sin(clock * 9));
                        return o;
                    }
                    if (v == 7)
                    {
                        MoveKit.Add(o, "shLz", 0.3 * Sin(clock * 20));
                        MoveKit.Add(o, "shRz", 0.3 * Sin(clock * 20));
                        MoveKit.Add(o, "headY", 0.45 * Sin(clock * 11));
                        return o;
                    }
                    // Comes up for a peek and goes straight back down.
                    var peek = Math.Max(0, Sin((t - 0.55) * 5)) * (t > 0.55 ? 0.16 : 0);
                    MoveKit.Add(o, "spineX", -peek + 0.05 * Sin(clock * 17));
                    MoveKit.Add(o, "headX", -peek);
                    return o;
                }
                case "swat":
                {
                    // Back, round, and a second, worse one the other way.
                    var part1 = SWATS[(int)v];
                    var wind = part1[0];
                    var hit = part1[1];
                    var after = part1[2];
                    var o = t < 0.35
                        ? Mix(LOOK, wind, t / 0.2)
                        : t < 0.7 ? Mix(wind, hit, (t - 0.35) / 0.12) : Mix(hit, after, (t - 0.7) / 0.3);
                    if (v == 1) MoveKit.Add(o, "spineY", 0.35 * Sin(clock * 16));
                    MoveKit.Add(o, "headX", -Math.Max(0, Math.Min(0.7, arg.up)) * 0.5);
                    return o;
                }
                case "hide":
                {
                    var o = HIDES[(int)v].Slice();
                    MoveKit.Add(o, "headY", Math.Max(-0.7, Math.Min(0.7, arg.side)) * 0.6 + 0.12 * Sin(clock * 3.4));
                    MoveKit.Add(o, "spineX", 0.05 * Abs(Sin(clock * 2.9)));
                    MoveKit.Add(o, "shLx", 0.05 * Sin(clock * 21));
                    MoveKit.Add(o, "shRx", 0.05 * Sin(clock * 19));
                    return o;
                }
                case "statue":
                {
                    var o = Mix(RUN, STATUES[(int)v], t / 0.12);
                    // Not a muscle. Well, one: the head follows it a little, and the knees go.
                    if (t > 0.5)
                        MoveKit.Add(
                            o,
                            "headY",
                            Math.Max(-0.5, Math.Min(0.5, arg.side)) * Math.Min(1, (t - 0.5) * 2) * 0.5
                        );
                    MoveKit.Add(o, "spineY", 0.012 * Sin(clock * 34));
                    return o;
                }
                case "hug":
                {
                    var o = Mix(RUN, HUG, t / 0.2);
                    // Up and down together, screaming.
                    MoveKit.Add(o, "spineX", 0.07 * Sin(clock * 14));
                    MoveKit.Add(o, "spineY", 0.16 * Sin(clock * 6));
                    return o;
                }
                case "shield":
                {
                    var o = Mix(RUN, BEHIND, t / 0.2);
                    // Out from behind on one side, then on the other.
                    MoveKit.Add(o, "spineY", 0.4 * Sin(clock * 5));
                    MoveKit.Add(o, "headY", 0.3 * Sin(clock * 5));
                    return o;
                }
                case "sneak":
                {
                    var o = TIPTOE.Slice();
                    var step = Sin(clock * 4.6);
                    MoveKit.Add(o, "shLx", 0.35 * step);
                    MoveKit.Add(o, "shRx", -0.35 * step);
                    MoveKit.Add(o, "hipsY", 0.045 * Abs(step));
                    MoveKit.Add(o, "headY", 0.75 * Sin(clock * 1.5));
                    return o;
                }
                case "tangle":
                {
                    var o = Mix(RUN, TANGLE, t / 0.15);
                    // Little hops, elbows and knees poking out all over it.
                    MoveKit.Add(o, "hipsY", 0.09 * Abs(Sin(t * 9)));
                    MoveKit.Add(o, "spineX", 0.3 * Sin(t * 7));
                    MoveKit.Add(o, "spineY", 0.55 * Sin(t * 11));
                    // One arm punches out against it and gets snapped back, then the other.
                    var l = Punch(t * 1.7);
                    var r = Punch(t * 1.7 + 0.5);
                    MoveKit.Add(o, "elL", 0.65 * l - 0.9 * (1 - l));
                    MoveKit.Add(o, "elR", 0.65 * r - 0.9 * (1 - r));
                    MoveKit.Add(o, "shLx", 0.35 * l + 0.08 * Sin(t * 43) * l);
                    MoveKit.Add(o, "shRx", 0.35 * r + 0.08 * Sin(t * 41) * r);
                    return o;
                }
                case "netrun":
                {
                    var o = Mix(RUN, NETRUN, t / 0.15);
                    // Legs run, arms look for the way out: one shoves out and is snapped back, then the other.
                    var l = Punch(t * 1.9);
                    var r = Punch(t * 1.9 + 0.5);
                    MoveKit.Add(o, "elL", 0.8 * l - 0.7 * (1 - l));
                    MoveKit.Add(o, "elR", 0.8 * r - 0.7 * (1 - r));
                    MoveKit.Add(o, "shLx", -0.45 * l + 0.07 * Sin(t * 43) * l);
                    MoveKit.Add(o, "shRx", -0.45 * r + 0.07 * Sin(t * 41) * r);
                    MoveKit.Add(o, "spineY", 0.35 * Sin(t * 6));
                    MoveKit.Add(o, "headY", 0.45 * Sin(t * 8.5));
                    return o;
                }
                case "peel":
                {
                    double E(double from, double secs)
                    {
                        var k = Math.Min(1, Math.Max(0, (t - from) / secs));
                        return k * k * (3 - 2 * k);
                    }
                    return Mix(Mix(Mix(NETRUN, EDGE, E(0, 0.18)), OVERHEAD, E(0.3, 0.26)), BEHIND_HEAD, E(0.62, 0.3));
                }
                case "hood":
                {
                    var o = Mix(HAUL, HOOD, t / 0.25);
                    // Feeling the way with one hand, dragging at the net on their face with the other. Then they swap.
                    foreach (var (s, z, k) in new List<(string, double, double)> {
                        ("L", 1d, (Sin(t * 4.5) + 1) / 2),
                        ("R", (double)-1, (1 - Sin(t * 4.5)) / 2),
                    })
                    {
                        MoveKit.Add(o, $"sh{s}x", -0.35 * k + 0.12 * Sin(t * 21) * k);
                        MoveKit.Add(o, $"el{s}", -1.75 * k);
                        MoveKit.Add(o, $"sh{s}z", z * 0.35 * k);
                    }
                    MoveKit.Add(o, "spineY", 0.4 * Sin(t * 5));
                    MoveKit.Add(o, "spineX", 0.18 * Sin(t * 7.7));
                    return o;
                }
                case "help":
                    if (v == 1)
                    {
                        var o = Mix(REACH, UNWIND, t / 0.3);
                        MoveKit.Add(o, "spineX", 0.06 * Sin(clock * 13));
                        return o;
                    }
                    if (v == 2)
                    {
                        var o = Mix(REACH, ANKLES, t / 0.35);
                        MoveKit.Add(o, "spineX", -0.14 * FpvNetActs.PullAt(t));
                        MoveKit.Add(o, "headY", 0.6 * Sin(t * 3));
                        return o;
                    }
                    if (v == 3)
                    {
                        var o = Mix(REACH, Mix(BOOT_ON, BOOT_UP, FpvNetActs.PullAt(t)), t / 0.25);
                        MoveKit.Add(o, "spineY", 0.12 * Sin(t * 23) * FpvNetActs.PullAt(t));
                        return o;
                    }
                    return Mix(REACH, HAUL, FpvNetActs.PullAt(t) * 1.15);
                case "tug":
                {
                    // Three pulls, each worse than the last, and a look up for the noise.
                    var pull = (1 - V8.Cos(clock * 7)) / 2;
                    var o = Mix(REACH, HAUL, pull);
                    MoveKit.Add(o, "spineY", 0.18 * Sin(clock * 3.5));
                    MoveKit.Add(o, "headX", -0.5 * Math.Max(0, Sin(clock * 1.9)) * Math.Max(0, arg.up));
                    return o;
                }
                case "spent":
                {
                    var o = Mix(SkeletonRules.POSES["idle"], SPENT, t / 0.6);
                    var breath = Sin(clock * 5.6);
                    MoveKit.Add(o, "spineX", 0.07 * breath);
                    MoveKit.Add(o, "headX", -0.05 * breath);
                    return o;
                }
                default:
                    return SkeletonRules.POSES["prone"].Slice();
            }
        }

        /// <summary>The pilot's goggles are on his face from here (seconds into the opening).</summary>
        public const double FPV_GOGGLES_ON = 7.3;

        internal static readonly List<double> CARRY = MoveKit.Over(
            SkeletonRules.POSES["idle"],
            new Table<double?> {
                ["headX"] = 0.05,
                ["shRx"] = -0.55,
                ["shRz"] = -0.1,
                ["elR"] = -1.25,
                ["shLx"] = 0.05,
                ["shLz"] = 0.14,
                ["elL"] = -0.2,
            }
        );

        internal static readonly List<double> RADIO = MoveKit.Over(
            CARRY,
            new Table<double?> { ["headX"] = 0.1, ["headY"] = 0.25, ["shLx"] = -0.95, ["shLz"] = -0.3, ["elL"] = -2.15 }
        );

        internal static readonly List<double> FACE = MoveKit.Over(
            SkeletonRules.POSES["idle"],
            new Table<double?> {
                ["headX"] = 0.12,
                ["shLx"] = -1.55,
                ["shLz"] = 0.12,
                ["elL"] = -1.75,
                ["shRx"] = -1.55,
                ["shRz"] = -0.12,
                ["elR"] = -1.75,
            }
        );

        internal static readonly List<double> STICKS = MoveKit.Over(
            SkeletonRules.POSES["idle"],
            new Table<double?> {
                ["headX"] = 0.02,
                ["shLx"] = -0.45,
                ["shLz"] = -0.2,
                ["elL"] = -1.4,
                ["shRx"] = -0.45,
                ["shRz"] = 0.2,
                ["elR"] = -1.4,
            }
        );

        /// <summary>The officer who flies it, `t` seconds into the opening: a hand to the radio, goggles up and on, thumbs on the sticks.</summary>
        public static List<double> FpvPilotPose(double t, double clock)
        {
            double Ease(double from, double secs)
            {
                var k = Math.Min(1, Math.Max(0, (t - from) / secs));
                return k * k * (3 - 2 * k);
            }
            var o = Mix(CARRY, RADIO, Ease(0.2, 0.5) * (1 - Ease(5.2, 0.5)));
            o = Mix(o, FACE, Ease(6.2, 0.9));
            // Pulled down over the eyes, then a shake of the head to see that they stay.
            MoveKit.Add(o, "headY", 0.22 * Sin((t - 7.6) * 11) * Ease(7.6, 0.1) * (1 - Ease(8.05, 0.3)));
            o = Mix(o, STICKS, Ease(8, 0.6));
            // He leans with it, as they all do.
            MoveKit.Add(o, "headY", 0.12 * Sin(clock * 0.9) * Ease(9, 1));
            MoveKit.Add(o, "spineY", 0.06 * Sin(clock * 0.9) * Ease(9, 1));
            return o;
        }
    }
}
