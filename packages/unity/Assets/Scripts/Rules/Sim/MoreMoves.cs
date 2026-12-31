// From packages/sim/src/moreMoves.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class MoreMoves
    {
        internal static double Sin(double a) => V8.Sin(a);

        internal static double Abs(double a) => Math.Abs(a);

        /// <summary>Knees over the feet, bent by `b`, hips dropped to match (a little less: the toes tip down).</summary>
        internal static Table<double?> Crouched(double b) =>
            new Table<double?> {
                ["hipsY"] = 0.97 - 0.97 * (1 - V8.Cos(b / 2)) + 0.07 * b,
                ["hipLx"] = -b / 2,
                ["kneeL"] = b,
                ["hipRx"] = -b / 2,
                ["kneeR"] = b,
            };

        internal static readonly List<double> SQUARE = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.3)) {
                ["spineX"] = 0.02,
                ["headX"] = 0.1,
                ["shLx"] = 0.05,
                ["shLz"] = 0.38,
                ["elL"] = -0.7,
                ["shRx"] = 0.05,
                ["shRz"] = -0.38,
                ["elR"] = -0.7,
                ["hipRx"] = 0.12,
            }
        );

        internal static readonly List<double> BACKED = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.3)) {
                ["spineX"] = -0.16,
                ["headX"] = 0.1,
                ["shLx"] = -1,
                ["shLz"] = 0.25,
                ["elL"] = -1.35,
                ["shRx"] = -1.05,
                ["shRz"] = -0.25,
                ["elR"] = -1.3,
                ["hipRx"] = 0.15,
            }
        );

        internal static readonly List<double> KNEES = SkeletonRules.Pose(
            new Table<double?> { ["hipsY"] = 0.56, ["kneeL"] = 1.57, ["kneeR"] = 1.57, ["spineX"] = 0.05 }
        );

        internal static readonly List<double> BEG = MoveKit.Over(
            KNEES,
            new Table<double?> {
                ["spineX"] = 0.16,
                ["headX"] = -0.3,
                ["shLx"] = -1,
                ["shLz"] = -0.6,
                ["elL"] = -1.1,
                ["shRx"] = -1,
                ["shRz"] = 0.6,
                ["elR"] = -1.1,
            }
        );

        internal static readonly List<double> SOB = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.35)) {
                ["hipsRX"] = 0.18,
                ["spineX"] = 0.4,
                ["headX"] = 0.45,
                ["shLx"] = -1.72,
                ["shLz"] = -0.4,
                ["elL"] = -0.2,
                ["shRx"] = -1.72,
                ["shRz"] = 0.4,
                ["elR"] = -0.2,
            }
        );

        internal static readonly List<double> LAUGH_UP = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = -0.2,
                ["headX"] = -0.35,
                ["shLx"] = -0.35,
                ["shLz"] = -0.5,
                ["elL"] = -1.15,
                ["shRx"] = -0.35,
                ["shRz"] = 0.5,
                ["elR"] = -1.15,
            }
        );

        internal static readonly List<double> LAUGH_BENT = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.5)) {
                ["hipsRX"] = 0.35,
                ["spineX"] = 0.5,
                ["headX"] = 0.1,
                ["shLx"] = -0.4,
                ["shLz"] = -0.5,
                ["elL"] = -1.2,
                ["shRx"] = -0.95,
                ["shRz"] = 0.05,
                ["elR"] = -0.3,
            }
        );

        internal static readonly List<double> WINDED = SkeletonRules.Pose(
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

        internal static readonly List<double> LOOSE = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.08,
                ["headX"] = 0.15,
                ["shLz"] = 0.25,
                ["elL"] = -0.35,
                ["shRz"] = -0.25,
                ["elR"] = -0.35,
            }
        );

        internal static readonly List<double> FISTS = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.2)) {
                ["spineX"] = 0.12,
                ["headX"] = -0.05,
                ["shLx"] = -0.2,
                ["shLz"] = 0.25,
                ["elL"] = -1.5,
                ["shRx"] = -0.2,
                ["shRz"] = -0.25,
                ["elR"] = -1.5,
            }
        );

        internal static readonly List<double> RETCH = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.6)) {
                ["hipsRX"] = 0.42,
                ["spineX"] = 0.45,
                ["headX"] = 0.25,
                ["shLx"] = -0.85,
                ["shLz"] = -0.5,
                ["elL"] = -0.95,
                ["shRx"] = -1.2,
                ["shRz"] = 0.1,
                ["elR"] = -0.3,
            }
        );

        internal static readonly List<double> HUG = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.25)) {
                ["spineX"] = 0.18,
                ["headX"] = 0.15,
                ["shLx"] = -0.7,
                ["shLz"] = -0.85,
                ["elL"] = -1.25,
                ["shRx"] = -0.85,
                ["shRz"] = 0.85,
                ["elR"] = -1.25,
            }
        );

        internal static readonly List<double> GUARD = SkeletonRules.Pose(
            new Table<double?>(Crouched(0.35)) {
                ["spineX"] = 0.15,
                ["headX"] = 0.1,
                ["shLx"] = -0.95,
                ["shLz"] = 0.05,
                ["elL"] = -1.75,
                ["shRx"] = -0.8,
                ["shRz"] = -0.05,
                ["elR"] = -1.95,
                ["hipRx"] = 0.08,
            }
        );

        internal static readonly List<double> SKY = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = -0.15,
                ["headX"] = -0.45,
                ["shLx"] = -2.35,
                ["shLz"] = 0.55,
                ["elL"] = -0.35,
                ["shRx"] = -2.35,
                ["shRz"] = -0.55,
                ["elR"] = -0.35,
            }
        );

        internal static readonly List<double> FLEX = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = -0.12,
                ["headX"] = -0.05,
                ["shLx"] = -1.35,
                ["shLz"] = 1.75,
                ["elL"] = -1.65,
                ["shRx"] = -1.35,
                ["shRz"] = -1.75,
                ["elR"] = -1.65,
            }
        );

        internal static readonly List<double> LACE = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.6,
                ["hipsRX"] = 0.15,
                ["spineX"] = 0.6,
                ["headX"] = 0.25,
                ["shLx"] = -1.05,
                ["shLz"] = -0.15,
                ["elL"] = -0.2,
                ["shRx"] = -1.1,
                ["shRz"] = 0.15,
                ["elR"] = -0.2,
                ["hipLx"] = -1.6,
                ["kneeL"] = 1.45,
                ["hipRx"] = -0.1,
                ["kneeR"] = 1.65,
            }
        );

        internal static readonly List<double> FLOOR = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.14,
                ["hipsRX"] = -0.12,
                ["spineX"] = 0.1,
                ["shLx"] = 0.35,
                ["shLz"] = 0.35,
                ["elL"] = -0.15,
                ["shRx"] = -0.45,
                ["elR"] = -0.5,
                ["hipLx"] = -1.15,
                ["kneeL"] = 0.25,
                ["hipRx"] = -1.19,
                ["kneeR"] = 0.12,
            }
        );

        internal static readonly List<double> LOW = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.42,
                ["hipsRX"] = 0.35,
                ["spineX"] = 0.4,
                ["headX"] = -0.1,
                ["shLx"] = -0.3,
                ["shLz"] = 0.5,
                ["elL"] = -0.2,
                ["shRx"] = 0.35,
                ["shRz"] = -0.35,
                ["elR"] = -0.1,
                ["hipLx"] = -1.75,
                ["kneeL"] = 2,
                ["hipRx"] = -1.6,
                ["kneeR"] = 1.9,
            }
        );

        internal static readonly List<double> TUCK = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.14,
                ["hipsRX"] = -0.05,
                ["spineX"] = 0.35,
                ["headX"] = 0.35,
                ["shLx"] = -0.95,
                ["shLz"] = -0.3,
                ["elL"] = -0.6,
                ["shRx"] = -0.95,
                ["shRz"] = 0.3,
                ["elR"] = -0.6,
                ["hipLx"] = -2.15,
                ["kneeL"] = 1.75,
                ["hipRx"] = -2.15,
                ["kneeR"] = 1.75,
            }
        );

        public static readonly Table<MoveDef> MORE_MOVES = new Table<MoveDef> {
            ["squareUp"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, SQUARE),
                    (0.25, MoveKit.Over(SQUARE, new Table<double?> { ["spineX"] = -0.14, ["headX"] = -0.1 })),
                    (0.6, MoveKit.Over(SQUARE, new Table<double?> { ["spineX"] = 0.12, ["headX"] = 0.08 })),
                },
                live = (o, t) =>
                {
                    MoveKit.Add(o, "spineX", 0.08 * MoveKit.Now(t, 2.6, 0.7, 1.4));
                    MoveKit.Add(o, "headY", 0.1 * Sin(t * 1.1));
                    MoveKit.Add(o, "elL", 0.12 * Sin(t * 2.3));
                    MoveKit.Add(o, "elR", 0.12 * Sin(t * 2.3 + 0.8));
                },
                turn = "officer",
                eyes = "officer",
                rate = 11,
            },
            ["backOff"] = new MoveDef {
                keys = new List<(double, List<double>)> { (0d, BACKED) },
                live = (o, t) =>
                {
                    var push = MoveKit.Now(t, 1.6, 0.6, 0.3);
                    foreach (var k in new List<string> { "elL", "elR" }) MoveKit.Add(o, k, 0.35 * push);
                    MoveKit.Add(o, "headY", 0.14 * Sin(t * 1.4) + 0.16 * MoveKit.Now(t, 3.1, 0.5) * Sin(t * 16));
                },
                turn = "officer",
                eyes = "officer",
                rate = 11,
            },
            ["begKneel"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, SkeletonRules.Pose(new Table<double?>(Crouched(0.3)) { ["spineX"] = 0.2 })),
                    (
                        0.5,
                        MoveKit.Over(
                            BEG,
                            new Table<double?> {
                                ["hipsY"] = 0.72,
                                ["hipLx"] = -0.75,
                                ["kneeL"] = 1.45,
                                ["hipRx"] = -0.4,
                                ["kneeR"] = 1.3,
                            }
                        )
                    ),
                    (0.95, BEG),
                },
                live = (o, t) =>
                {
                    var beg = Sin(t * 5.2) * (0.35 + 0.65 * MoveKit.Now(t, 2.4, 1.5, 1));
                    MoveKit.Add(o, "shLx", 0.14 * beg);
                    MoveKit.Add(o, "shRx", 0.14 * beg);
                    MoveKit.Add(o, "spineX", 0.05 * beg);
                },
                turn = "officer",
                eyes = "officer",
                rate = 10,
            },
            ["sob"] = new MoveDef {
                keys = new List<(double, List<double>)> { (0d, SOB) },
                live = (o, t) =>
                {
                    // Short shakes on the way out of each breath, then a long one in.
                    var @out = MoveKit.Now(t, 2.7, 1.8);
                    MoveKit.Add(o, "spineX", 0.05 * @out * Sin(t * 19) - 0.12 * MoveKit.Now(t, 2.7, 0.9, 1.8));
                    MoveKit.Add(o, "headX", 0.05 * @out * Sin(t * 19 + 1));
                },
                eyes = "own",
            },
            ["laughBent"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, LAUGH_UP),
                    (0.45, LAUGH_UP),
                    (0.95, LAUGH_BENT),
                    (2.6, LAUGH_BENT),
                    (3.3, LAUGH_UP),
                    (4.2, MoveKit.Over(LAUGH_UP, new Table<double?> { ["spineX"] = 0.05, ["headX"] = 0.05 })),
                },
                live = (o, t) =>
                {
                    var ha = (t < 4 ? 1 : 0.35) * Sin(t * 21);
                    MoveKit.Add(o, "spineX", 0.045 * ha);
                    MoveKit.Add(o, "headX", 0.05 * ha);
                    // Slaps the knee.
                    MoveKit.Add(o, "shRx", -0.45 * (t > 1 && t < 2.6 ? MoveKit.Now(t, 0.55, 0.4) : 0));
                },
                eyes = "own",
                rate = 12,
            },
            ["outOfBreath"] = new MoveDef {
                keys = new List<(double, List<double>)> { (0d, WINDED) },
                live = (o, t) =>
                {
                    var b = Sin(t * 5.4);
                    MoveKit.Add(o, "spineX", 0.09 * b);
                    MoveKit.Add(o, "hipsRX", 0.03 * b);
                    // Tries to straighten up and say something, and can't.
                    var up = MoveKit.Now(t, 5.5, 1.6, 2.5);
                    MoveKit.Add(o, "spineX", -0.25 * up);
                    MoveKit.Add(o, "headX", -0.05 * b + 0.15 * up);
                },
                turn = "officer",
                eyes = "officer",
            },
            ["dance"] = new MoveDef {
                keys = new List<(double, List<double>)> { (0d, LOOSE) },
                live = (o, t) =>
                {
                    var w = t * 6.2;
                    var dip = 0.22 + 0.2 * Sin(w * 2);
                    MoveKit.Add(o, "hipsY", -0.97 * (1 - V8.Cos(dip / 2)));
                    foreach (var (h, k, s) in new List<(string, string, double)> {
                        ("hipLx", "kneeL", 1d),
                        ("hipRx", "kneeR", (double)-1),
                    })
                    {
                        var b = dip + 0.3 * Math.Max(0, s * Sin(w));
                        MoveKit.Add(o, h, -b / 2);
                        MoveKit.Add(o, k, b);
                    }
                    MoveKit.Add(o, "spineY", 0.32 * Sin(w));
                    MoveKit.Add(o, "headY", -0.2 * Sin(w));
                    MoveKit.Add(o, "headX", 0.12 * Sin(w * 2));
                    MoveKit.Add(o, "shLx", -0.7 + 0.45 * Sin(w));
                    MoveKit.Add(o, "shRx", -0.7 - 0.45 * Sin(w));
                    MoveKit.Add(o, "elL", -0.9 - 0.3 * Sin(w * 2));
                    MoveKit.Add(o, "elR", -0.9 - 0.3 * Sin(w * 2));
                },
                eyes = "officer",
            },
            ["stagger"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, LOOSE),
                    (
                        0.4,
                        MoveKit.Over(
                            LOOSE,
                            new Table<double?>(Crouched(0.45)) {
                                ["hipsRX"] = 0.15,
                                ["spineX"] = 0.35,
                                ["spineY"] = 0.35,
                                ["shLx"] = -0.6,
                                ["shLz"] = 1,
                                ["shRz"] = -0.7,
                            }
                        )
                    ),
                    (
                        0.85,
                        MoveKit.Over(
                            LOOSE,
                            new Table<double?>(Crouched(0.3)) {
                                ["hipsRX"] = -0.12,
                                ["spineX"] = -0.2,
                                ["spineY"] = -0.25,
                                ["shLz"] = 0.8,
                                ["shRx"] = -0.9,
                                ["shRz"] = -1.2,
                                ["headX"] = -0.1,
                            }
                        )
                    ),
                    (
                        1.3,
                        MoveKit.Over(
                            LOOSE,
                            new Table<double?>(Crouched(0.35)) {
                                ["hipsRX"] = 0.08,
                                ["spineX"] = 0.25,
                                ["shLz"] = 0.75,
                                ["shRz"] = -0.75,
                            }
                        )
                    ),
                    (1.9, MoveKit.Over(LOOSE, new Table<double?>(Crouched(0.15)) { ["spineX"] = 0.12 })),
                },
                live = (o, t) =>
                {
                    MoveKit.Add(o, "spineY", 0.14 * Sin(t * 1.3));
                    MoveKit.Add(o, "spineX", 0.07 * Sin(t * 0.9));
                    MoveKit.Add(o, "headX", 0.09 * Sin(t * 1.1 + 1));
                    MoveKit.Add(o, "shLz", 0.12 * Sin(t * 1.2));
                    MoveKit.Add(o, "shRz", 0.12 * Sin(t * 1.2 + 1));
                },
                eyes = "officer",
                rate = 10,
            },
            ["tantrum"] = new MoveDef {
                keys = new List<(double, List<double>)> { (0d, FISTS) },
                live = (o, t) =>
                {
                    // Stamps left, right, then stands there breathing through it.
                    var mad = MoveKit.Now(t, 3.4, 2.6);
                    var w = t * 10;
                    foreach (var (h, k, s) in new List<(string, string, double)> {
                        ("hipLx", "kneeL", 1d),
                        ("hipRx", "kneeR", (double)-1),
                    })
                    {
                        var lift = mad * Math.Max(0, s * Sin(w));
                        MoveKit.Add(o, h, -0.75 * lift);
                        MoveKit.Add(o, k, 0.95 * lift);
                    }
                    MoveKit.Add(o, "shLx", -0.45 * mad * Abs(Sin(w)));
                    MoveKit.Add(o, "shRx", -0.45 * mad * Abs(Sin(w)));
                    MoveKit.Add(o, "elL", 0.6 * mad * Abs(Sin(w)));
                    MoveKit.Add(o, "elR", 0.6 * mad * Abs(Sin(w)));
                    MoveKit.Add(o, "headY", 0.25 * mad * Sin(w * 0.5));
                    MoveKit.Add(o, "spineX", 0.05 * Sin(t * 4));
                },
                eyes = "own",
                rate = 11,
            },
            ["retch"] = new MoveDef {
                keys = new List<(double, List<double>)> { (0d, RETCH) },
                live = (o, t) =>
                {
                    var heave = MoveKit.Now(t, 3.2, 0.7, 0.8);
                    MoveKit.Add(o, "spineX", 0.22 * heave);
                    MoveKit.Add(o, "headX", -0.3 * heave);
                    MoveKit.Add(o, "hipsRX", 0.06 * heave);
                    MoveKit.Add(o, "spineX", 0.03 * Sin(t * 3.1));
                },
                eyes = "own",
            },
            ["shiver"] = new MoveDef {
                keys = new List<(double, List<double>)> { (0d, HUG) },
                live = (o, t) =>
                {
                    var k = 0.5 + 0.5 * MoveKit.Now(t, 2.9, 1.7);
                    MoveKit.Add(o, "spineX", 0.018 * k * Sin(t * 43));
                    MoveKit.Add(o, "headY", 0.03 * k * Sin(t * 47));
                    MoveKit.Add(o, "elL", 0.05 * k * Sin(t * 41));
                    MoveKit.Add(o, "elR", 0.05 * k * Sin(t * 39));
                    // Rubs the arms warm.
                    var rub = MoveKit.Now(t, 5.1, 1.7, 2);
                    MoveKit.Add(o, "shLx", 0.14 * rub * Sin(t * 13));
                    MoveKit.Add(o, "shRx", -0.14 * rub * Sin(t * 13));
                },
                eyes = "officer",
            },
            ["peek"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, SkeletonRules.Pose(new Table<double?> { ["spineX"] = 0.05 })),
                    (
                        0.5,
                        SkeletonRules.Pose(
                            new Table<double?>(Crouched(0.2)) {
                                ["spineX"] = 0.28,
                                ["spineY"] = 0.6,
                                ["headX"] = -0.2,
                                ["headY"] = -0.25,
                                ["shLz"] = 0.2,
                                ["shRz"] = -0.15,
                            }
                        )
                    ),
                    (
                        1.7,
                        SkeletonRules.Pose(
                            new Table<double?>(Crouched(0.2)) {
                                ["spineX"] = 0.3,
                                ["spineY"] = 0.65,
                                ["headX"] = -0.2,
                                ["headY"] = -0.25,
                                ["shLz"] = 0.2,
                                ["shRz"] = -0.15,
                            }
                        )
                    ),
                    (
                        2.3,
                        SkeletonRules.Pose(
                            new Table<double?>(Crouched(0.2)) {
                                ["spineX"] = 0.28,
                                ["spineY"] = -0.6,
                                ["headX"] = -0.2,
                                ["headY"] = 0.25,
                                ["shLz"] = 0.15,
                                ["shRz"] = -0.2,
                            }
                        )
                    ),
                    (
                        3.5,
                        SkeletonRules.Pose(
                            new Table<double?>(Crouched(0.2)) {
                                ["spineX"] = 0.3,
                                ["spineY"] = -0.62,
                                ["headX"] = -0.2,
                                ["headY"] = 0.25,
                                ["shLz"] = 0.15,
                                ["shRz"] = -0.2,
                            }
                        )
                    ),
                    (4.1, SkeletonRules.Pose(new Table<double?> { ["spineX"] = 0.03 })),
                },
                turn = "officer",
                eyes = "own",
            },
            ["shadowBox"] = new MoveDef {
                keys = new List<(double, List<double>)> { (0d, GUARD) },
                live = (o, t) =>
                {
                    MoveKit.Add(o, "hipsY", -0.012 * (1 + Sin(t * 11)));
                    MoveKit.Add(o, "spineY", 0.1 * Sin(t * 2.7));
                    // Left, left, right.
                    var a = MoveKit.Now(t, 2.6, 0.3, 0.3);
                    var b = MoveKit.Now(t, 2.6, 0.3, 0.7);
                    var c = MoveKit.Now(t, 2.6, 0.38, 1.1);
                    MoveKit.Add(o, "shLx", -0.5 * (a + b));
                    MoveKit.Add(o, "elL", 1.55 * (a + b));
                    MoveKit.Add(o, "spineY", -0.18 * (a + b) + 0.4 * c);
                    MoveKit.Add(o, "shRx", -0.65 * c);
                    MoveKit.Add(o, "elR", 1.75 * c);
                },
                turn = "officer",
                eyes = "officer",
                rate = 11,
            },
            ["preach"] = new MoveDef {
                keys = new List<(double, List<double>)> { (0d, SKY) },
                live = (o, t) =>
                {
                    var shout = MoveKit.Now(t, 2.2, 0.8, 0.4);
                    foreach (var k in new List<string> { "shLx", "shRx" }) MoveKit.Add(o, k, 0.35 * shout);
                    foreach (var k in new List<string> { "elL", "elR" }) MoveKit.Add(o, k, -0.4 * shout);
                    MoveKit.Add(o, "spineX", 0.12 * shout + 0.03 * Sin(t * 1.9));
                    MoveKit.Add(o, "spineY", 0.14 * Sin(t * 0.8));
                },
                eyes = "own",
            },
            ["flex"] = new MoveDef {
                keys = new List<(double, List<double>)> { (0d, FLEX) },
                live = (o, t) =>
                {
                    var pump = MoveKit.Now(t, 1.5, 0.7, 0.4);
                    MoveKit.Add(o, "elL", -0.2 * pump);
                    MoveKit.Add(o, "elR", -0.2 * pump);
                    // Admires one, then the other.
                    MoveKit.Add(o, "headY", 0.7 * Sin(t * 1.05));
                    MoveKit.Add(o, "spineX", -0.04 * pump);
                },
                turn = "officer",
                eyes = "own",
                rate = 10,
            },
            ["tieShoe"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, SkeletonRules.Pose(new Table<double?>(Crouched(0.4)) { ["spineX"] = 0.3, ["headX"] = 0.2 })),
                    (0.7, LACE),
                },
                live = (o, t) =>
                {
                    MoveKit.Add(o, "elL", 0.1 * Sin(t * 6.1));
                    MoveKit.Add(o, "elR", 0.1 * Sin(t * 7.3 + 1));
                    MoveKit.Add(o, "headX", -0.5 * MoveKit.Now(t, 4.7, 1.1, 2.4));
                },
                eyes = "own",
            },
            ["sitDown"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        SkeletonRules.Pose(
                            new Table<double?>(Crouched(0.5)) { ["hipsRX"] = 0.2, ["spineX"] = 0.3, ["headX"] = 0.2 }
                        )
                    ),
                    (0.75, LOW),
                    (
                        1.35,
                        MoveKit.Over(
                            FLOOR,
                            new Table<double?> {
                                ["spineX"] = 0.3,
                                ["hipLx"] = -1.6,
                                ["kneeL"] = 1.1,
                                ["hipRx"] = -1.5,
                                ["kneeR"] = 0.8,
                            }
                        )
                    ),
                    (1.8, FLOOR),
                },
                live = (o, t) =>
                {
                    if (t > 1.8) MoveKit.Add(o, "headX", 0.15 * MoveKit.Now(t, 5.2, 1.6, 3));
                },
                eyes = "own",
            },
            ["getUp"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, FLOOR),
                    (0.65, MoveKit.Over(LOW, new Table<double?> { ["hipsY"] = 0.3 })),
                    (
                        1.3,
                        MoveKit.Over(
                            LACE,
                            new Table<double?> {
                                ["headX"] = -0.2,
                                ["shLx"] = -0.9,
                                ["elL"] = -0.4,
                                ["shRx"] = -0.2,
                                ["shRz"] = -0.3,
                            }
                        )
                    ),
                    (
                        1.95,
                        SkeletonRules.Pose(
                            new Table<double?>(Crouched(0.6)) {
                                ["hipsRX"] = 0.25,
                                ["spineX"] = 0.35,
                                ["headX"] = -0.1,
                                ["shLx"] = -0.6,
                                ["elL"] = -0.4,
                                ["shRx"] = -0.5,
                                ["elR"] = -0.4,
                            }
                        )
                    ),
                    (2.4, SkeletonRules.Pose(new Table<double?> { ["spineX"] = 0.04 })),
                },
                eyes = "own",
                rate = 9,
            },
            ["fallBack"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["hipsRX"] = -0.1,
                                ["spineX"] = -0.2,
                                ["headX"] = 0.3,
                                ["shLx"] = -1.3,
                                ["shLz"] = 0.6,
                                ["elL"] = -0.4,
                                ["shRx"] = -1.4,
                                ["shRz"] = -0.7,
                                ["elR"] = -0.4,
                            }
                        )
                    ),
                    (
                        0.35,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["hipsY"] = 0.62,
                                ["hipsRX"] = -0.3,
                                ["spineX"] = 0.15,
                                ["headX"] = 0.35,
                                ["shLx"] = -1.2,
                                ["shLz"] = 0.9,
                                ["elL"] = -0.3,
                                ["shRx"] = -1.2,
                                ["shRz"] = -0.9,
                                ["elR"] = -0.3,
                                ["hipLx"] = -1.1,
                                ["kneeL"] = 1,
                                ["hipRx"] = -0.9,
                                ["kneeR"] = 0.9,
                            }
                        )
                    ),
                    (
                        0.65,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["hipsY"] = 0.15,
                                ["hipsRX"] = -0.45,
                                ["spineX"] = 0.35,
                                ["headX"] = 0.35,
                                ["shLx"] = 0.5,
                                ["shLz"] = 0.5,
                                ["elL"] = -0.1,
                                ["shRx"] = 0.5,
                                ["shRz"] = -0.5,
                                ["elR"] = -0.1,
                                ["hipLx"] = -1.6,
                                ["kneeL"] = 0.7,
                                ["hipRx"] = -1.3,
                                ["kneeR"] = 0.4,
                            }
                        )
                    ),
                    (
                        1.1,
                        MoveKit.Over(
                            FLOOR,
                            new Table<double?> {
                                ["hipsRX"] = -0.3,
                                ["shLx"] = 0.6,
                                ["shLz"] = 0.4,
                                ["shRx"] = 0.6,
                                ["shRz"] = -0.4,
                                ["elR"] = -0.15,
                                ["spineX"] = 0.2,
                            }
                        )
                    ),
                },
                live = (o, t) =>
                {
                    if (t > 1.1) MoveKit.Add(o, "spineX", 0.04 * Sin(t * 5));
                },
                turn = "officer",
                eyes = "officer",
                rate = 16,
            },
            ["hugKnees"] = new MoveDef {
                keys = new List<(double, List<double>)> { (0d, TUCK) },
                live = (o, t) =>
                {
                    MoveKit.Add(o, "spineX", 0.07 * Sin(t * 1.9));
                    MoveKit.Add(o, "headX", 0.05 * Sin(t * 1.9 + 0.4) - 0.4 * MoveKit.Now(t, 7.7, 1.9, 4));
                },
                eyes = "own",
            },
            ["cuffedKneel"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, MoveKit.Over(KNEES, new Table<double?>(MoveKit.CUFFS) { ["headX"] = 0.15 })),
                },
                live = (o, t) =>
                {
                    MoveKit.Add(o, "spineX", 0.03 * Sin(t * 1.8));
                    MoveKit.Add(o, "headX", -0.4 * MoveKit.Now(t, 6.1, 1.8, 2));
                    MoveKit.Add(o, "spineY", 0.16 * MoveKit.Now(t, 7.3, 1.2, 4.5));
                },
                eyes = "officer",
            },
            ["cuffedSulk"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        MoveKit.Over(
                            MoveKit.CUFFED_SIT,
                            new Table<double?>(MoveKit.SAT_ON_CUFFS) {
                                ["spineX"] = 0.36,
                                ["headX"] = 0.5,
                                ["headY"] = -0.3,
                            }
                        )
                    ),
                },
                live = (o, t) =>
                {
                    MoveKit.Add(o, "spineX", 0.03 * Sin(t * 1.5));
                    // One big sigh.
                    var sigh = MoveKit.Now(t, 6.8, 1.8, 2);
                    MoveKit.Add(o, "spineX", -0.14 * sigh);
                    MoveKit.Add(o, "headX", -0.15 * sigh);
                },
                eyes = "own",
            },
            ["handsOnWheel"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, MoveKit.Seat(new Table<double?>(SkeletonRules.AT_WHEEL) { ["headX"] = -0.05 })),
                },
                live = (o, t) =>
                {
                    MoveKit.Add(o, "headY", 0.5 * MoveKit.Now(t, 5.3, 1.5, 2));
                    MoveKit.Add(o, "spineX", 0.012 * Sin(t * 3));
                },
                turn = "ahead",
                eyes = "own",
            },
            ["headOnWheel"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, MoveKit.Seat(SkeletonRules.AT_WHEEL)),
                    (
                        0.7,
                        MoveKit.Seat(
                            new Table<double?> {
                                ["spineX"] = 0.18,
                                ["headX"] = 0.82,
                                ["shLx"] = -0.2,
                                ["shLz"] = 0.149,
                                ["elL"] = -1.746,
                                ["shRx"] = -0.2,
                                ["shRz"] = -0.149,
                                ["elR"] = -1.746,
                            }
                        )
                    ),
                },
                live = (o, t) =>
                {
                    MoveKit.Add(o, "spineX", 0.02 * Sin(t * 1.6));
                    // Bumps the forehead on it, twice.
                    var bump = t > 1.5 ? MoveKit.Now(t, 5.9, 0.35, 2) + MoveKit.Now(t, 5.9, 0.35, 2.5) : 0;
                    MoveKit.Add(o, "headX", -0.28 * bump);
                },
                turn = "ahead",
                eyes = "own",
            },
            ["wheelDrum"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        MoveKit.Seat(
                            new Table<double?>(SkeletonRules.AT_WHEEL) {
                                ["headX"] = -0.08,
                                ["shLx"] = -0.1,
                                ["shLz"] = 1.5,
                                ["elL"] = -1.3,
                            }
                        )
                    ),
                },
                live = (o, t) =>
                {
                    MoveKit.Add(o, "elR", -0.09 * Abs(Sin(t * 9)) * (0.3 + MoveKit.Now(t, 2.8, 1.7)));
                    MoveKit.Add(o, "headX", 0.06 * Sin(t * 4.5) * MoveKit.Now(t, 6, 3));
                    MoveKit.Add(o, "headY", 0.35 * MoveKit.Now(t, 7.1, 1.4, 3));
                },
                turn = "ahead",
                eyes = "own",
            },
            ["climbOut"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["spineX"] = 0.25,
                                ["headX"] = -0.1,
                                ["shLx"] = -1.1,
                                ["shLz"] = 0.5,
                                ["elL"] = -0.4,
                                ["shRx"] = -1.1,
                                ["shRz"] = -0.5,
                                ["elR"] = -0.4,
                            }
                        )
                    ),
                    (
                        0.55,
                        SkeletonRules.Pose(
                            new Table<double?>(Crouched(0.2)) {
                                ["spineX"] = 0.65,
                                ["headX"] = -0.25,
                                ["shLx"] = -1.3,
                                ["shLz"] = 0.6,
                                ["elL"] = -0.3,
                                ["shRx"] = -1.3,
                                ["shRz"] = -0.6,
                                ["elR"] = -0.3,
                                ["hipLx"] = -1.7,
                                ["kneeL"] = 1.5,
                            }
                        )
                    ),
                    (
                        1.1,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["hipsY"] = 0.95,
                                ["spineX"] = 0.8,
                                ["headX"] = -0.4,
                                ["shLx"] = -0.8,
                                ["shLz"] = 0.9,
                                ["elL"] = -0.3,
                                ["shRx"] = -0.9,
                                ["shRz"] = -0.8,
                                ["elR"] = -0.3,
                                ["hipLx"] = -0.9,
                                ["kneeL"] = 0.5,
                                ["hipRx"] = 0.5,
                                ["kneeR"] = 1.6,
                            }
                        )
                    ),
                    (
                        1.6,
                        SkeletonRules.Pose(
                            new Table<double?>(Crouched(0.7)) {
                                ["spineX"] = 0.75,
                                ["headX"] = -0.4,
                                ["shLx"] = -0.7,
                                ["shLz"] = 0.7,
                                ["elL"] = -0.5,
                                ["shRx"] = -0.5,
                                ["shRz"] = -0.7,
                                ["elR"] = -0.4,
                            }
                        )
                    ),
                    (
                        2.2,
                        SkeletonRules.Pose(
                            new Table<double?>(Crouched(0.15)) {
                                ["spineX"] = 0.25,
                                ["headX"] = -0.1,
                                ["shLx"] = -0.15,
                                ["shLz"] = 0.25,
                                ["elL"] = -0.4,
                                ["shRx"] = -0.1,
                                ["shRz"] = -0.25,
                                ["elR"] = -0.4,
                            }
                        )
                    ),
                },
                eyes = "officer",
                rate = 11,
            },
            ["tumbleOut"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["spineX"] = 0.35,
                                ["headX"] = -0.1,
                                ["shLx"] = -1.3,
                                ["shLz"] = 0.4,
                                ["elL"] = -0.4,
                                ["shRx"] = -1.3,
                                ["shRz"] = -0.4,
                                ["elR"] = -0.4,
                            }
                        )
                    ),
                    (
                        0.3,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["hipsY"] = 1.05,
                                ["hipsRX"] = 0.3,
                                ["spineX"] = 0.35,
                                ["headX"] = -0.3,
                                ["shLx"] = -1.7,
                                ["shLz"] = 0.35,
                                ["elL"] = -0.5,
                                ["shRx"] = -1.6,
                                ["shRz"] = -0.4,
                                ["elR"] = -0.6,
                                ["hipLx"] = -0.3,
                                ["hipRx"] = 0.1,
                                ["kneeR"] = 0.3,
                            }
                        )
                    ),
                    (
                        0.65,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["hipsY"] = 1.75,
                                ["hipsRX"] = 1.05,
                                ["spineX"] = 0.3,
                                ["headX"] = -0.4,
                                ["shLx"] = -2,
                                ["shLz"] = 0.3,
                                ["elL"] = -0.3,
                                ["shRx"] = -1.8,
                                ["shRz"] = -0.45,
                                ["elR"] = -0.5,
                                ["hipLx"] = -0.35,
                                ["kneeL"] = 0.5,
                                ["hipRx"] = 0.1,
                                ["kneeR"] = 0.9,
                            }
                        )
                    ),
                    (
                        0.95,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["hipsY"] = 2,
                                ["hipsRX"] = 1.7,
                                ["spineX"] = 0.25,
                                ["headX"] = -0.55,
                                ["shLx"] = -2.2,
                                ["shLz"] = 0.25,
                                ["elL"] = -0.2,
                                ["shRx"] = -1.9,
                                ["shRz"] = -0.5,
                                ["elR"] = -0.3,
                                ["hipLx"] = 0,
                                ["kneeL"] = 0.4,
                                ["hipRx"] = -0.15,
                                ["kneeR"] = 0.8,
                            }
                        )
                    ),
                    (
                        1.2,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["hipsY"] = 1.6,
                                ["hipsRX"] = 2,
                                ["spineX"] = 0.25,
                                ["spineY"] = 0.15,
                                ["headX"] = -0.75,
                                ["shLx"] = -2.5,
                                ["shLz"] = 0.6,
                                ["elL"] = -1.2,
                                ["shRx"] = -2.3,
                                ["shRz"] = -0.8,
                                ["elR"] = -0.9,
                                ["hipLx"] = -0.25,
                                ["kneeL"] = 0.7,
                                ["hipRx"] = -0.5,
                                ["kneeR"] = 0.9,
                            }
                        )
                    ),
                    (
                        1.42,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["hipsY"] = 0.75,
                                ["hipsRX"] = 1.8,
                                ["spineX"] = 0,
                                ["spineY"] = 0.3,
                                ["headX"] = -0.55,
                                ["headY"] = 0.3,
                                ["shLx"] = -1.9,
                                ["shLz"] = 1,
                                ["elL"] = -1.2,
                                ["shRx"] = -2.4,
                                ["shRz"] = -0.8,
                                ["elR"] = -0.8,
                                ["hipLx"] = 0,
                                ["kneeL"] = 1.1,
                                ["hipRx"] = -0.4,
                                ["kneeR"] = 1.3,
                            }
                        )
                    ),
                    (
                        1.65,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["hipsY"] = 0.24,
                                ["hipsRX"] = 1.45,
                                ["spineY"] = 0.3,
                                ["headX"] = -0.1,
                                ["headY"] = 0.4,
                                ["shLx"] = -1.7,
                                ["shLz"] = 1,
                                ["elL"] = -0.9,
                                ["shRx"] = -2.4,
                                ["shRz"] = -0.6,
                                ["elR"] = -0.5,
                                ["hipLx"] = 0.05,
                                ["kneeL"] = 0.5,
                                ["hipRx"] = -0.9,
                                ["kneeR"] = 1.5,
                            }
                        )
                    ),
                    (
                        1.95,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["hipsY"] = 0.24,
                                ["hipsRX"] = 1.35,
                                ["spineY"] = -0.2,
                                ["headX"] = -0.35,
                                ["shLx"] = -1.2,
                                ["shLz"] = 0.6,
                                ["elL"] = -1.4,
                                ["shRx"] = -1.3,
                                ["shRz"] = -0.6,
                                ["elR"] = -1.5,
                                ["hipLx"] = -1.1,
                                ["kneeL"] = 1.6,
                                ["hipRx"] = -0.4,
                                ["kneeR"] = 0.9,
                            }
                        )
                    ),
                    (2.35, MoveKit.Over(SkeletonRules.POSES["crawl"], new Table<double?> { ["headX"] = -0.55 })),
                    (
                        2.75,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["hipsY"] = 0.5,
                                ["hipsRX"] = 0.75,
                                ["spineX"] = 0.6,
                                ["headX"] = -0.6,
                                ["shLx"] = -1.3,
                                ["shLz"] = 0.4,
                                ["elL"] = -0.15,
                                ["shRx"] = -0.5,
                                ["shRz"] = -0.9,
                                ["elR"] = -0.5,
                                ["hipLx"] = -2.1,
                                ["kneeL"] = 1.9,
                                ["hipRx"] = -1,
                                ["kneeR"] = 1.7,
                            }
                        )
                    ),
                    (
                        3.1,
                        SkeletonRules.Pose(
                            new Table<double?>(Crouched(0.9)) {
                                ["hipsRX"] = 0.3,
                                ["spineX"] = 0.6,
                                ["headX"] = -0.5,
                                ["shLx"] = -0.4,
                                ["shLz"] = 1,
                                ["elL"] = -0.5,
                                ["shRx"] = -0.3,
                                ["shRz"] = -0.8,
                                ["elR"] = -0.6,
                            }
                        )
                    ),
                },
                eyes = "officer",
                rate = 22,
            },
        };
    }
}
