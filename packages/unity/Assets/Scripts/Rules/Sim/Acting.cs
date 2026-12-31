// From packages/sim/src/acting.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class MoveInfoResult
    {
        public string turn;
        public string eyes;
        public double rate;
        public double lasts;
    }

    public static class Acting
    {
        /// <summary>
        /// Acted moves (Real Calls): whole-body acting for people in a car seat, on the ground, in cuffs or on
        /// the back seat, posed by eye from how people hold themselves in real stops. A move is a few key
        /// poses in time, plus the small motion that keeps it alive while it holds. Pure: the same name and
        /// time always give the same pose, so both co-op players and the replay see the same thing.
        /// </summary>
        /// <summary>Left forearm along the window sill, elbow out.</summary>
        internal static readonly Table<double?> ON_SILL = new Table<double?> {
            ["shLx"] = 0,
            ["shLz"] = 1.75,
            ["elL"] = -1.3,
        };

        internal static readonly List<double> SEAT_OUT = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = SkeletonRules.CAR_HIPS,
                ["spineX"] = 0.12,
                ["shLx"] = -0.7,
                ["shLz"] = 0.75,
                ["elL"] = -0.35,
                ["shRx"] = -0.6,
                ["shRz"] = -0.25,
                ["elR"] = -0.95,
                ["hipLx"] = -1.15,
                ["kneeL"] = 0.75,
                ["hipRx"] = -1.1,
                ["kneeR"] = 0.6,
            }
        );

        /// <summary>Sat on the ground, propped back on the right arm, one leg folded in and the other out.</summary>
        internal static readonly List<double> ELBOW = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.14,
                ["hipsRX"] = -0.78,
                ["spineX"] = 0.06,
                ["spineY"] = -0.28,
                ["headX"] = 0.3,
                ["headY"] = 0.2,
                ["shLx"] = -0.35,
                ["shLz"] = 0.55,
                ["elL"] = -1,
                ["shRx"] = 0.95,
                ["shRz"] = -0.4,
                ["elR"] = -0.12,
                ["hipLx"] = -0.55,
                ["kneeL"] = 0.05,
                ["hipRx"] = -1.2,
                ["kneeR"] = 1.35,
            }
        );

        internal static readonly List<double> HANDS_KNEES = MoveKit.Over(
            SkeletonRules.POSES["crawl"],
            new Table<double?> { ["headX"] = -0.35 }
        );

        /// <summary>Folded over the knees, chest low, the right arm in somebody else's hands: out to the side.</summary>
        internal static readonly List<double> HELD_OUT = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.42,
                ["hipsRX"] = 1.42,
                ["spineX"] = 0.12,
                ["headX"] = -0.35,
                ["headY"] = 0.4,
                ["shLx"] = -1.7,
                ["shLz"] = 0.5,
                ["elL"] = -1.1,
                ["shRx"] = 0.15,
                ["shRz"] = -1.45,
                ["elR"] = -0.05,
                ["hipLx"] = -1.75,
                ["kneeL"] = 1.95,
                ["hipRx"] = -1.6,
                ["kneeR"] = 1.85,
            }
        );

        internal static readonly List<double> HELD_BACK = MoveKit.Over(
            HELD_OUT,
            new Table<double?> { ["shRx"] = 0.75, ["shRz"] = 0.2, ["elR"] = -1.15, ["headX"] = -0.55 }
        );

        internal static readonly List<(double, List<double>)> PULLED = new List<(double, List<double>)> {
            (
                0d,
                MoveKit.Over(
                    SEAT_OUT,
                    new Table<double?> {
                        ["spineX"] = 0.2,
                        ["shRx"] = -1.4,
                        ["shRz"] = 0.05,
                        ["elR"] = -0.15,
                        ["shLx"] = -0.5,
                        ["shLz"] = 1.1,
                    }
                )
            ),
            (
                0.28,
                SkeletonRules.Pose(
                    new Table<double?> {
                        ["hipsY"] = 0.75,
                        ["hipsRX"] = 0.35,
                        ["spineX"] = 0.45,
                        ["headX"] = -0.55,
                        ["shRx"] = -1.75,
                        ["shRz"] = 0.05,
                        ["elR"] = -0.05,
                        ["shLx"] = 0.35,
                        ["shLz"] = 1.25,
                        ["elL"] = -0.5,
                        ["hipLx"] = -1.1,
                        ["kneeL"] = 0.9,
                        ["hipRx"] = -0.75,
                        ["kneeR"] = 0.55,
                    }
                )
            ),
            (
                0.52,
                SkeletonRules.Pose(
                    new Table<double?> {
                        ["hipsY"] = 0.74,
                        ["hipsRX"] = 0.8,
                        ["spineX"] = 0.35,
                        ["headX"] = -0.45,
                        ["shRx"] = -2.2,
                        ["shRz"] = 0,
                        ["elR"] = -0.05,
                        ["shLx"] = -0.7,
                        ["shLz"] = 0.6,
                        ["elL"] = -0.5,
                        ["hipLx"] = -1.35,
                        ["kneeL"] = 0.95,
                        ["hipRx"] = -0.65,
                        ["kneeR"] = 0.75,
                    }
                )
            ),
            (
                0.76,
                MoveKit.Over(
                    SkeletonRules.POSES["crawl"],
                    new Table<double?> { ["headX"] = -0.1, ["shRx"] = -2.3, ["shLx"] = -1.3, ["elL"] = -0.3 }
                )
            ),
            (
                1d,
                MoveKit.Over(
                    SkeletonRules.POSES["prone"],
                    new Table<double?> {
                        ["headX"] = -0.3,
                        ["shRx"] = -2.6,
                        ["shRz"] = -0.35,
                        ["elR"] = -0.1,
                        ["hipLx"] = -0.2,
                        ["kneeL"] = 0.45,
                    }
                )
            ),
        };

        internal static readonly Table<MoveDef> DEFS = new Table<MoveDef>(MoreMoves.MORE_MOVES) {
            ["sill"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, MoveKit.Seat(new Table<double?>(ON_SILL) { ["spineY"] = 0.2, ["headX"] = -0.18 })),
                },
                live = (o, t) => MoveKit.Add(o, "elL", 0.22 * MoveKit.Now(t, 5.3, 1.1, 2)),
                eyes = "officer",
            },
            ["dig"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        MoveKit.Seat(
                            new Table<double?> {
                                ["spineX"] = 0.28,
                                ["spineY"] = -0.95,
                                ["headX"] = 0.42,
                                ["headY"] = -0.45,
                                ["shRx"] = -0.8,
                                ["shRz"] = -0.55,
                                ["elR"] = -0.6,
                            }
                        )
                    ),
                },
                live = (o, t) =>
                {
                    MoveKit.Add(o, "shRx", 0.16 * V8.Sin(t * 5.1));
                    MoveKit.Add(o, "elR", 0.2 * V8.Sin(t * 6.7 + 1));
                    MoveKit.Add(o, "spineX", 0.05 * V8.Sin(t * 2.3));
                    var up = MoveKit.Now(t, 5.7, 1.2, 3.4);
                    MoveKit.Add(o, "headX", -0.4 * up);
                    MoveKit.Add(o, "spineX", -0.12 * up);
                },
                turn = "ahead",
                eyes = "own",
            },
            ["papers"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        MoveKit.Seat(
                            new Table<double?> {
                                ["spineX"] = 0.14,
                                ["headX"] = 0.38,
                                ["shLx"] = -0.78,
                                ["shLz"] = -0.12,
                                ["elL"] = -1.21,
                                ["shRx"] = -0.63,
                                ["shRz"] = 0.13,
                                ["elR"] = -1.15,
                            }
                        )
                    ),
                },
                live = (o, t) =>
                {
                    var leaf = MoveKit.Now(t, 1.35, 0.7);
                    MoveKit.Add(o, "elR", -0.35 * leaf);
                    MoveKit.Add(o, "shRz", -0.22 * leaf);
                    MoveKit.Add(o, "headY", 0.08 * V8.Sin(t * 0.9));
                },
                turn = "ahead",
                eyes = "own",
            },
            ["readPaper"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        MoveKit.Seat(
                            new Table<double?> {
                                ["headX"] = 0.16,
                                ["headY"] = -0.2,
                                ["shRx"] = -1.4,
                                ["shRz"] = -0.1,
                                ["elR"] = -0.95,
                                ["spineX"] = 0.04,
                            }
                        )
                    ),
                },
                live = (o, t) =>
                {
                    MoveKit.Add(o, "headY", 0.09 * V8.Sin(t * 1.9));
                    MoveKit.Add(o, "elR", 0.05 * V8.Sin(t * 1.3));
                },
                turn = "ahead",
                eyes = "own",
            },
            ["palms"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        MoveKit.Seat(
                            new Table<double?> {
                                ["spineY"] = 0.45,
                                ["headX"] = -0.12,
                                ["shLx"] = -0.75,
                                ["shLz"] = 0.65,
                                ["elL"] = -0.95,
                                ["shRx"] = -1.05,
                                ["shRz"] = -0.05,
                                ["elR"] = -0.75,
                            }
                        )
                    ),
                },
                live = (o, t) =>
                {
                    var beat = MoveKit.Now(t, 1.7, 0.6);
                    MoveKit.Add(o, "elL", 0.3 * beat);
                    MoveKit.Add(o, "elR", 0.3 * beat);
                    MoveKit.Add(o, "spineX", 0.05 * beat);
                },
                eyes = "officer",
            },
            ["leanOut"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        MoveKit.Seat(
                            new Table<double?>(ON_SILL) {
                                ["elL"] = -1.75,
                                ["spineX"] = 0.16,
                                ["spineY"] = 0.5,
                                ["headX"] = -0.24,
                            }
                        )
                    ),
                },
                live = (o, t) => MoveKit.Add(o, "headX", 0.07 * MoveKit.Now(t, 4.1, 0.9, 1)),
                eyes = "officer",
            },
            ["wheel"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        MoveKit.Seat(
                            Js.Make(new Table<double?> { ["headX"] = -0.1 }, o1 =>
                            {
                                o1.Merge(SkeletonRules.AT_WHEEL);
                                o1["shLx"] = -0.3;
                                o1["shLz"] = 0.05;
                                o1["elL"] = -0.7;
                            })
                        )
                    ),
                },
                live = (o, t) => MoveKit.Add(o, "elR", 0.05 * MoveKit.Now(t, 3.1, 0.5) * V8.Sin(t * 18)),
                turn = "ahead",
                eyes = "own",
            },
            ["sign"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        MoveKit.Seat(
                            new Table<double?> {
                                ["spineX"] = 0.14,
                                ["headX"] = 0.38,
                                ["headY"] = -0.08,
                                ["shLx"] = -0.73,
                                ["shLz"] = -0.12,
                                ["elL"] = -1.06,
                                ["shRx"] = -0.66,
                                ["shRz"] = 0.1,
                                ["elR"] = -1.05,
                            }
                        )
                    ),
                },
                live = (o, t) =>
                {
                    MoveKit.Add(o, "shRz", 0.07 * V8.Sin(t * 11) + 0.08 * V8.Sin(t * 1.1));
                    MoveKit.Add(o, "elR", 0.05 * V8.Sin(t * 13));
                },
                turn = "ahead",
                eyes = "own",
            },
            ["pullDoor"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, SEAT_OUT),
                    (
                        0.5,
                        MoveKit.Over(
                            SEAT_OUT,
                            new Table<double?> {
                                ["spineX"] = 0.5,
                                ["spineY"] = -0.25,
                                ["shLx"] = -1.5,
                                ["shLz"] = 0.75,
                                ["elL"] = -0.05,
                                ["headX"] = -0.3,
                            }
                        )
                    ),
                    (
                        1.1,
                        MoveKit.Over(
                            SEAT_OUT,
                            new Table<double?> { ["spineX"] = -0.15, ["shLx"] = -1, ["shLz"] = 0.5, ["elL"] = -1.2 }
                        )
                    ),
                    (
                        1.6,
                        MoveKit.Over(
                            SEAT_OUT,
                            new Table<double?> {
                                ["spineX"] = -0.2,
                                ["shLx"] = -1,
                                ["shLz"] = 0.4,
                                ["elL"] = -1.4,
                                ["shRx"] = -0.9,
                                ["elR"] = -0.4,
                            }
                        )
                    ),
                },
                turn = "out",
                eyes = "officer",
            },
            ["seatOut"] = new MoveDef {
                keys = new List<(double, List<double>)> { (0d, SEAT_OUT) },
                live = (o, t) =>
                {
                    var beat = MoveKit.Now(t, 1.5, 0.7);
                    MoveKit.Add(o, "shRx", -0.35 * beat);
                    MoveKit.Add(o, "elR", 0.35 * beat);
                    MoveKit.Add(o, "spineX", 0.08 * beat);
                    MoveKit.Add(o, "headX", -0.08 * beat);
                },
                turn = "out",
                eyes = "officer",
            },
            ["pulledOut"] = new MoveDef {
                keys = PULLED.ConvertAll(pair => (pair.Item1 * 1.4, pair.Item2)),
                eyes = "own",
                rate = 16,
            },
            ["elbow"] = new MoveDef {
                keys = new List<(double, List<double>)> { (0d, ELBOW) },
                live = (o, t) =>
                {
                    var jab = MoveKit.Now(t, 1.25, 0.55, 0.3);
                    MoveKit.Add(o, "shLx", -0.75 * jab);
                    MoveKit.Add(o, "elL", 0.6 * jab);
                    MoveKit.Add(o, "spineX", 0.09 * jab);
                    MoveKit.Add(o, "spineX", 0.03 * V8.Sin(t * 4.2));
                },
                turn = "officer",
                eyes = "officer",
            },
            ["kick"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, ELBOW),
                    (
                        0.22,
                        MoveKit.Over(
                            ELBOW,
                            new Table<double?> {
                                ["hipsRX"] = -0.95,
                                ["hipLx"] = -1.6,
                                ["kneeL"] = 2.35,
                                ["shLx"] = -0.2,
                                ["shLz"] = 0.9,
                            }
                        )
                    ),
                    (
                        0.4,
                        MoveKit.Over(
                            ELBOW,
                            new Table<double?> {
                                ["hipsRX"] = -1.05,
                                ["hipLx"] = -0.85,
                                ["kneeL"] = 0.02,
                                ["headX"] = 0.5,
                                ["shLx"] = -0.1,
                                ["shLz"] = 1.05,
                            }
                        )
                    ),
                    (
                        0.54,
                        MoveKit.Over(
                            ELBOW,
                            new Table<double?> {
                                ["hipsRX"] = -1.05,
                                ["hipLx"] = -0.8,
                                ["kneeL"] = 0.05,
                                ["headX"] = 0.5,
                                ["shLx"] = -0.1,
                                ["shLz"] = 1,
                            }
                        )
                    ),
                    (0.95, ELBOW),
                },
                turn = "officer",
                eyes = "officer",
                rate = 18,
            },
            ["zapped"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, ELBOW),
                    (
                        0.12,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["hipsY"] = 0.17,
                                ["hipsRX"] = -1.5,
                                ["spineX"] = -0.2,
                                ["headX"] = -0.35,
                                ["shLx"] = -0.25,
                                ["shLz"] = 0.12,
                                ["elL"] = -1.75,
                                ["shRx"] = -0.25,
                                ["shRz"] = -0.12,
                                ["elR"] = -1.75,
                                ["hipLx"] = -0.02,
                                ["hipRx"] = 0.02,
                            }
                        )
                    ),
                    (
                        1.9,
                        MoveKit.Over(
                            SkeletonRules.POSES["down"],
                            new Table<double?> {
                                ["hipsRX"] = -1.5,
                                ["spineX"] = -0.1,
                                ["headX"] = -0.2,
                                ["elL"] = -1.6,
                                ["elR"] = -1.6,
                                ["shLz"] = 0.3,
                                ["shRz"] = -0.3,
                            }
                        )
                    ),
                    (
                        2.7,
                        MoveKit.Over(
                            SkeletonRules.POSES["down"],
                            new Table<double?> { ["headX"] = 0.1, ["hipLx"] = -0.5, ["kneeL"] = 0.9 }
                        )
                    ),
                    (4.2, ELBOW),
                },
                live = (o, t) =>
                {
                    // Every muscle at once, then nothing, then the breath comes back.
                    double k = t < 1.9 ? 1 : 0;
                    foreach (var (i, key) in new List<string> {
                        "shLx",
                        "shRx",
                        "elL",
                        "elR",
                        "hipLx",
                        "hipRx",
                        "headX",
                    }.Entries())
                        MoveKit.Add(o, key, k * 0.055 * V8.Sin(t * 52 + i * 1.7));
                    MoveKit.Add(o, "spineX", (1 - k) * 0.05 * V8.Sin(t * 5));
                },
                eyes = "own",
                rate = 20,
            },
            ["wristHeld"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        MoveKit.Over(
                            SkeletonRules.POSES["prone"],
                            new Table<double?> { ["shRx"] = -2, ["shRz"] = -0.8, ["elR"] = -0.1 }
                        )
                    ),
                    (0.9, HELD_OUT),
                    (4.6, HELD_OUT),
                    (5.4, HELD_BACK),
                },
                live = (o, t) =>
                {
                    var wriggle = V8.Sin(t * 7.3) * (0.4 + 0.6 * MoveKit.Now(t, 1.7, 0.9, 0.5));
                    MoveKit.Add(o, "spineY", 0.07 * wriggle);
                    MoveKit.Add(o, "shRz", 0.08 * wriggle);
                    MoveKit.Add(o, "headY", 0.18 * V8.Sin(t * 2.6));
                },
                turn = "away",
                eyes = "own",
                rate = 12,
            },
            ["pullFree"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, HELD_BACK),
                    (
                        0.35,
                        MoveKit.Over(
                            HELD_OUT,
                            new Table<double?> { ["headX"] = -0.7, ["spineX"] = -0.1, ["shRz"] = -0.8, ["elR"] = -0.6 }
                        )
                    ),
                    (0.8, HANDS_KNEES),
                    (
                        1.25,
                        MoveKit.Over(
                            ELBOW,
                            new Table<double?> {
                                ["hipsRX"] = -0.2,
                                ["spineX"] = 0.35,
                                ["spineY"] = -0.7,
                                ["shRx"] = -0.2,
                                ["elR"] = -0.2,
                            }
                        )
                    ),
                    (1.7, ELBOW),
                },
                turn = "round",
                eyes = "own",
                rate = 14,
            },
            ["rollOver"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, ELBOW),
                    (
                        0.55,
                        MoveKit.Over(
                            ELBOW,
                            new Table<double?> {
                                ["hipsRX"] = -0.2,
                                ["spineX"] = 0.35,
                                ["spineY"] = -0.75,
                                ["shRx"] = -0.3,
                                ["elR"] = -0.2,
                                ["kneeR"] = 1.3,
                            }
                        )
                    ),
                    (1.25, HANDS_KNEES),
                    (2.1, HANDS_KNEES),
                    (3d, SkeletonRules.POSES["prone"]),
                },
                turn = "away",
                eyes = "own",
                rate = 9,
            },
            ["cuffedSit"] = new MoveDef {
                keys = new List<(double, List<double>)> { (0d, MoveKit.CUFFED_SIT) },
                live = (o, t) =>
                {
                    MoveKit.Add(o, "spineX", 0.03 * V8.Sin(t * 2.1));
                    // Shifts about: nobody is comfortable like this.
                    MoveKit.Add(o, "spineY", 0.14 * MoveKit.Now(t, 6.1, 1.3, 2));
                    MoveKit.Add(o, "kneeL", 0.3 * MoveKit.Now(t, 7.3, 1.6, 4));
                },
                eyes = "officer",
            },
            ["lifted"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, MoveKit.CUFFED_SIT),
                    (
                        0.7,
                        SkeletonRules.Pose(
                            new Table<double?>(MoveKit.CUFFS) {
                                ["hipsY"] = 0.36,
                                ["hipsRX"] = 0.3,
                                ["spineX"] = 0.35,
                                ["headX"] = -0.1,
                                ["hipLx"] = -1.75,
                                ["kneeL"] = 1.55,
                                ["hipRx"] = -1.5,
                                ["kneeR"] = 1.1,
                            }
                        )
                    ),
                    (
                        1.5,
                        SkeletonRules.Pose(
                            new Table<double?>(MoveKit.CUFFS) {
                                ["hipsY"] = 0.68,
                                ["hipsRX"] = 0.3,
                                ["spineX"] = 0.3,
                                ["headX"] = 0.1,
                                ["hipLx"] = -0.95,
                                ["kneeL"] = 1,
                                ["hipRx"] = -0.55,
                                ["kneeR"] = 0.55,
                            }
                        )
                    ),
                    (2.3, MoveKit.CUFFED_STAND),
                },
                eyes = "own",
                rate = 10,
            },
            ["cuffedStand"] = new MoveDef {
                keys = new List<(double, List<double>)> { (0d, MoveKit.CUFFED_STAND) },
                live = (o, t) =>
                {
                    // Back to the officer, as you stand with someone in cuffs: looks at the ground, then over a shoulder.
                    MoveKit.Add(o, "headX", 0.3 * MoveKit.Now(t, 6.5, 2.4, 1.5));
                    MoveKit.Add(o, "headY", 0.8 * MoveKit.Now(t, 5.1, 2.2, 0.4));
                    MoveKit.Add(o, "spineX", 0.02 * V8.Sin(t * 1.9));
                },
                turn = "away",
                eyes = "own",
            },
            ["lift"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["hipsY"] = 0.68,
                                ["hipsRX"] = 0.25,
                                ["spineX"] = 0.45,
                                ["headX"] = -0.15,
                                ["shLx"] = -1,
                                ["shLz"] = -0.1,
                                ["elL"] = -0.3,
                                ["shRx"] = -1,
                                ["shRz"] = 0.1,
                                ["elR"] = -0.3,
                                ["hipLx"] = -1,
                                ["kneeL"] = 1.1,
                                ["hipRx"] = -0.8,
                                ["kneeR"] = 1,
                            }
                        )
                    ),
                    (
                        0.6,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["hipsY"] = 0.68,
                                ["hipsRX"] = 0.25,
                                ["spineX"] = 0.5,
                                ["headX"] = -0.15,
                                ["shLx"] = -1.05,
                                ["shLz"] = -0.1,
                                ["elL"] = -0.25,
                                ["shRx"] = -1.05,
                                ["shRz"] = 0.1,
                                ["elR"] = -0.25,
                                ["hipLx"] = -1,
                                ["kneeL"] = 1.1,
                                ["hipRx"] = -0.8,
                                ["kneeR"] = 1,
                            }
                        )
                    ),
                    (
                        2.2,
                        SkeletonRules.Pose(
                            new Table<double?> {
                                ["spineX"] = 0.08,
                                ["shLx"] = -0.75,
                                ["shLz"] = -0.1,
                                ["elL"] = -0.75,
                                ["shRx"] = -0.75,
                                ["shRz"] = 0.1,
                                ["elR"] = -0.75,
                            }
                        )
                    ),
                },
                eyes = "own",
                rate = 9,
            },
            ["backSeat"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (0d, MoveKit.Seat(new Table<double?>(MoveKit.SAT_ON_CUFFS) { ["spineX"] = 0.1, ["headX"] = -0.3 })),
                },
                live = (o, t) =>
                {
                    MoveKit.Add(o, "headX", 0.07 * V8.Sin(t * 1.6));
                    MoveKit.Add(o, "spineX", 0.08 * MoveKit.Now(t, 3.7, 0.9, 1));
                },
                turn = "officer",
                eyes = "officer",
            },
            ["backSeatAway"] = new MoveDef {
                keys = new List<(double, List<double>)> {
                    (
                        0d,
                        MoveKit.Seat(
                            new Table<double?>(MoveKit.SAT_ON_CUFFS) {
                                ["spineX"] = 0.06,
                                ["headX"] = 0.12,
                                ["headY"] = -0.3,
                            }
                        )
                    ),
                },
                live = (o, t) =>
                {
                    // Head back on the seat now and then, eyes on the roof.
                    var back = MoveKit.Now(t, 7.9, 2.4, 3);
                    MoveKit.Add(o, "headX", -0.45 * back);
                    MoveKit.Add(o, "spineX", -0.1 * back);
                },
                turn = "ahead",
                eyes = "own",
            },
        };

        /// <summary>The pose at `t`: every joint moves smoothly through the key poses.</summary>
        internal static List<double> Between(List<(double, List<double>)> keys, double t) =>
            keys[0].Item2.Map(
                (_, j) => Keys.Through(keys.Count, i => keys[(int)i].Item1, i => keys[(int)i].Item2[(int)j], t)
            );

        /// <summary>How far feet and knees may sink into the ground (soft gravel) before the whole body is lifted a little.</summary>
        internal const double SINK = 0.03;

        /// <summary>Between two key poses a foot can swing under the ground: raise the hips just enough.</summary>
        internal static List<double> OnGround(List<double> p)
        {
            for (int i = 0; i < 6; i++)
            {
                var s = SkeletonRules.ForwardKinematics(p, new Vec3 { x = 0, y = 0, z = 0 }, 0);
                var low = Math.Min(Math.Min(Math.Min(s.footL.p.y, s.footR.p.y), s.kneeL.p.y), s.kneeR.p.y) + SINK;
                if (low >= 0) break;
                p[0] -= low * 1.2;
            }
            return p;
        }

        /// <summary>Moves done on a seat.</summary>
        public static readonly JsSet<string> SEATS = new JsSet<string>(new List<string> {
            "sill",
            "dig",
            "papers",
            "readPaper",
            "palms",
            "leanOut",
            "wheel",
            "sign",
            "pullDoor",
            "seatOut",
            "backSeat",
            "backSeatAway",
            "handsOnWheel",
            "headOnWheel",
            "wheelDrum",
        });

        /// <summary>The pose `t` seconds into a move.</summary>
        public static List<double> MovePose(string name, double t)
        {
            var d = DEFS[name];
            var @out = Between(d.keys, t);
            d.live?.Invoke(@out, t);
            // Someone on a seat has their feet wherever the car's floor is.
            return SEATS.Has(name) || name == "pulledOut" && t < 0.36 ? @out : OnGround(@out);
        }

        /// <summary>Pulled out of the driver's door, `t` from 0 (in the seat, turned to the door) to 1 (on the ground, chest down).</summary>
        public static List<double> PulledOut(double t)
        {
            var p = Between(PULLED, Math.Min(1, Math.Max(0, t)));
            return t > 0.28 ? OnGround(p) : p;
        }

        /// <summary>How a move is turned, where its eyes go, how fast it is taken up, and how long until it only holds.</summary>
        public static MoveInfoResult MoveInfo(string name)
        {
            var d = DEFS[name];
            return new MoveInfoResult {
                turn = d.turn,
                eyes = d.eyes,
                rate = d.rate ?? 8,
                lasts = d.keys[d.keys.Count - 1].Item1,
            };
        }
    }
}
