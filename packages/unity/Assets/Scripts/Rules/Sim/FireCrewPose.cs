// From packages/sim/src/fireCrewPose.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class FireCrewPose
    {
        /// <summary>How long a bucket takes to throw, and when in that the water leaves it.</summary>
        public const double THROW_S = 0.8;

        public const double THROW_AT = 0.42;

        /// <summary>Getting back on their feet.</summary>
        public const double GET_UP_S = 0.9;

        public const double CHOP_S = 1.1;

        internal static readonly List<double> STAND = SkeletonRules.Pose(new Table<double?> { ["spineX"] = 0.05 });

        internal static readonly List<double> RUN = SkeletonRules.Pose(
            new Table<double?> { ["spineX"] = 0.22, ["shLx"] = -0.5, ["elL"] = -1.2, ["shRx"] = -0.5, ["elR"] = -1.2 }
        );

        internal static readonly List<double> PANIC = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = -0.05,
                ["headX"] = -0.25,
                ["shLx"] = -2.5,
                ["shLz"] = 0.5,
                ["elL"] = -0.5,
                ["shRx"] = -2.5,
                ["shRz"] = -0.5,
                ["elR"] = -0.5,
            }
        );

        internal static readonly List<double> BUCKET = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.2,
                ["shLx"] = -0.75,
                ["shLz"] = -0.2,
                ["elL"] = -0.95,
                ["shRx"] = -0.75,
                ["shRz"] = 0.2,
                ["elR"] = -0.95,
            }
        );

        internal static readonly List<double> HOSE = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.86,
                ["spineX"] = 0.28,
                ["headX"] = -0.12,
                ["shLx"] = -1.15,
                ["shLz"] = -0.45,
                ["elL"] = -0.4,
                ["shRx"] = -0.7,
                ["shRz"] = 0.3,
                ["elR"] = -1,
                ["hipLx"] = -0.6,
                ["kneeL"] = 0.6,
                ["hipRx"] = 0.25,
                ["kneeR"] = 0.35,
            }
        );

        internal static readonly List<double> BACK = SkeletonRules.Pose(
            new Table<double?>(new Table<double?> {
                ["hipsY"] = 0.84,
                ["spineX"] = 0.45,
                ["headX"] = -0.2,
            }) {
                ["shLx"] = -1.2,
                ["shLz"] = -0.2,
                ["elL"] = -0.25,
                ["shRx"] = -1.2,
                ["shRz"] = 0.2,
                ["elR"] = -0.25,
                ["hipLx"] = -0.55,
                ["kneeL"] = 0.7,
                ["hipRx"] = 0.35,
                ["kneeR"] = 0.35,
            }
        );

        internal static readonly List<double> WHIP = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.93,
                ["spineX"] = -0.35,
                ["headX"] = -0.5,
                ["shLx"] = -2,
                ["shLz"] = -0.2,
                ["elL"] = -0.1,
                ["shRx"] = -2,
                ["shRz"] = 0.2,
                ["elR"] = -0.1,
                ["hipLx"] = -0.7,
                ["kneeL"] = 0.2,
                ["hipRx"] = 0.5,
                ["kneeR"] = 0.8,
            }
        );

        internal static readonly List<double> THROW_BACK = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = -0.1,
                ["spineY"] = -0.7,
                ["shLx"] = 0.1,
                ["shLz"] = -0.5,
                ["elL"] = -0.7,
                ["shRx"] = 0.5,
                ["shRz"] = -0.2,
                ["elR"] = -0.7,
                ["hipLx"] = -0.3,
                ["kneeL"] = 0.3,
            }
        );

        internal static readonly List<double> THROW_OUT = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.35,
                ["spineY"] = 0.35,
                ["shLx"] = -1.7,
                ["shLz"] = -0.2,
                ["elL"] = -0.1,
                ["shRx"] = -1.7,
                ["shRz"] = 0.2,
                ["elR"] = -0.1,
                ["hipLx"] = -0.6,
                ["kneeL"] = 0.6,
                ["hipRx"] = 0.4,
                ["kneeR"] = 0.2,
            }
        );

        internal static readonly List<double> SPRAY = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.1,
                ["spineY"] = 0.15,
                ["headY"] = 0.7,
                ["headX"] = 0.2,
                ["shLx"] = -1.3,
                ["shLz"] = -0.4,
                ["elL"] = -0.2,
                ["shRx"] = -0.6,
                ["shRz"] = 0.1,
                ["elR"] = -1,
            }
        );

        internal static readonly List<double> AXE_UP = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = -0.25,
                ["headX"] = -0.1,
                ["shLx"] = -2.7,
                ["shLz"] = -0.3,
                ["elL"] = -0.7,
                ["shRx"] = -2.7,
                ["shRz"] = 0.3,
                ["elR"] = -0.7,
                ["hipLx"] = -0.35,
                ["kneeL"] = 0.35,
                ["hipRx"] = 0.25,
                ["kneeR"] = 0.2,
            }
        );

        internal static readonly List<double> AXE_DOWN = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.86,
                ["spineX"] = 0.75,
                ["headX"] = -0.2,
                ["shLx"] = -0.95,
                ["shLz"] = -0.3,
                ["elL"] = -0.15,
                ["shRx"] = -0.95,
                ["shRz"] = 0.3,
                ["elR"] = -0.15,
                ["hipLx"] = -0.6,
                ["kneeL"] = 0.75,
                ["hipRx"] = 0.2,
                ["kneeR"] = 0.5,
            }
        );

        internal static readonly List<double> MEGA = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.08,
                ["shRx"] = -1.75,
                ["shRz"] = 0.45,
                ["elR"] = -1.75,
                ["shLx"] = -1.45,
                ["shLz"] = 0.25,
                ["elL"] = -0.05,
            }
        );

        internal static readonly List<double> ON_BACK = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.14,
                ["hipsRX"] = -1.5,
                ["headX"] = 0.35,
                ["shLx"] = -0.9,
                ["shLz"] = 1.1,
                ["elL"] = -0.6,
                ["shRx"] = -1.2,
                ["shRz"] = -0.9,
                ["elR"] = -0.7,
                ["hipLx"] = -0.9,
                ["kneeL"] = 1,
                ["hipRx"] = -0.4,
                ["kneeR"] = 0.5,
            }
        );

        internal static readonly List<double> KNEEL = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.56,
                ["spineX"] = 0.6,
                ["shLx"] = -0.8,
                ["elL"] = -0.2,
                ["shRx"] = -0.6,
                ["elR"] = -0.6,
                ["hipLx"] = -1.4,
                ["kneeL"] = 1.5,
                ["hipRx"] = 0.05,
                ["kneeR"] = 1.55,
            }
        );

        internal static readonly List<double> DEAD = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.14,
                ["hipsRX"] = -1.52,
                ["headY"] = 0.5,
                ["headX"] = 0.2,
                ["shLx"] = -0.2,
                ["shLz"] = 1.45,
                ["elL"] = -0.4,
                ["shRx"] = -0.5,
                ["shRz"] = -1.2,
                ["elR"] = -0.9,
                ["hipLx"] = -0.25,
                ["kneeL"] = 0.4,
                ["hipRx"] = 0.05,
                ["kneeR"] = 0.1,
            }
        );

        internal static List<double> Mix(List<double> a, List<double> b, double k) =>
            a.Map((v, i) => v + (b[(int)i] - v) * k);

        internal static double Ease(double k)
        {
            var c = Math.Max(0, Math.Min(1, k));
            return c * c * (3 - 2 * c);
        }

        /// <summary>The same pose with some of it shaking: `[key index, how far, how fast]`.</summary>
        internal static List<double> Shake(List<double> p, double t, List<List<double>> by = null)
        {
            var @out = p.Slice();
            by.ForAll((pair, n) => @out[(int)pair[0]] += V8.Sin(t * pair[2] + n * 1.9) * pair[1]);
            return @out;
        }

        /// <summary>How they stand `t` seconds into `act` (legs that walk are the client's). `i` keeps two from moving alike.</summary>
        public static List<double> CrewPose(string act, double t, double i = 0)
        {
            var u = t + i * 0.37;
            switch (act)
            {
                case "run":
                    return RUN;
                case "panic":
                    return Shake(
                        PANIC,
                        u,
                        new List<List<double>> { new List<double> {
                            6,
                            0.45,
                            15,
                        }, new List<double> { 9, 0.45, 17 }, new List<double> {
                            5,
                            0.5,
                            7,
                        }, new List<double> { 2, 0.12, 9 } }
                    );
                case "bucketRun":
                    return Shake(
                        BUCKET,
                        u,
                        new List<List<double>> { new List<double> {
                            6,
                            0.12,
                            13,
                        }, new List<double> { 9, 0.12, 12 }, new List<double> { 3, 0.12, 6 } }
                    );
                case "hose":
                    return Shake(
                        HOSE,
                        u,
                        new List<List<double>> { new List<double> {
                            3,
                            0.16,
                            5.1,
                        }, new List<double> { 2, 0.08, 11 }, new List<double> {
                            6,
                            0.08,
                            17,
                        }, new List<double> { 9, 0.08, 19 }, new List<double> { 0, 0.02, 7 } }
                    );
                case "hoseBack":
                    return Shake(
                        BACK,
                        u,
                        new List<List<double>> { new List<double> {
                            3,
                            0.14,
                            4.7,
                        }, new List<double> { 2, 0.09, 9 }, new List<double> { 5, 0.3, 2.3 } }
                    );
                case "whip":
                    return Shake(
                        WHIP,
                        u,
                        new List<List<double>> { new List<double> {
                            3,
                            0.5,
                            6.3,
                        }, new List<double> { 2, 0.3, 8.1 }, new List<double> {
                            12,
                            0.6,
                            9,
                        }, new List<double> { 14, 0.6, 10 }, new List<double> {
                            7,
                            0.3,
                            11,
                        }, new List<double> { 10, 0.3, 12 } }
                    );
                case "throw":
                    return t < THROW_AT * 0.7
                        ? Mix(BUCKET, THROW_BACK, Ease(t / (THROW_AT * 0.7)))
                        : t < THROW_AT + 0.08
                            ? Mix(THROW_BACK, THROW_OUT, Ease((t - THROW_AT * 0.7) / (THROW_AT * 0.3 + 0.08)))
                            : Mix(THROW_OUT, STAND, Ease((t - THROW_AT - 0.08) / (THROW_S - THROW_AT)));
                case "extinguish":
                    return Shake(
                        SPRAY,
                        u,
                        new List<List<double>> { new List<double> {
                            3,
                            0.3,
                            3.4,
                        }, new List<double> { 6, 0.12, 6 }, new List<double> { 5, 0.12, 4 } }
                    );
                case "chop":
                {
                    var k = t % CHOP_S / CHOP_S;
                    return k < 0.55
                        ? Mix(AXE_DOWN, AXE_UP, Ease(k / 0.55))
                        : Mix(AXE_UP, AXE_DOWN, Math.Min(1, V8.Pow((k - 0.55) / 0.14, 2)));
                }
                case "megaphone":
                    return Shake(
                        MEGA,
                        u,
                        new List<List<double>> { new List<double> { 6, 0.4, 5 }, new List<double> {
                            7,
                            0.4,
                            3.3,
                        }, new List<double> { 3, 0.35, 2.1 }, new List<double> { 2, 0.08, 8 } }
                    );
                case "wave":
                    return Shake(
                        PANIC,
                        u,
                        new List<List<double>> { new List<double> { 7, 0.5, 9 }, new List<double> {
                            10,
                            0.5,
                            9,
                        }, new List<double> { 3, 0.2, 3 } }
                    );
                case "tased":
                    return TasedRules.LockedPose(STAND);
                case "fallen":
                    return Shake(
                        Mix(STAND, ON_BACK, Ease(t / 0.32)),
                        u,
                        new List<List<double>> { new List<double> {
                            12,
                            0.35,
                            9,
                        }, new List<double> { 14, 0.35, 8 }, new List<double> {
                            6,
                            0.3,
                            7,
                        }, new List<double> { 9, 0.3, 8 } }
                    );
                case "getUp":
                    return t < GET_UP_S * 0.5
                        ? Mix(ON_BACK, KNEEL, Ease(t / (GET_UP_S * 0.5)))
                        : Mix(KNEEL, STAND, Ease(t / (GET_UP_S * 0.5) - 1));
                case "down":
                    return Mix(STAND, DEAD, Ease(t / 0.4));
                default:
                    return STAND;
            }
        }
    }
}
