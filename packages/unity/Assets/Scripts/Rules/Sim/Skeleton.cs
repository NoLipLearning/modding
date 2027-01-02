// From packages/sim/src/skeleton.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Rig
    {
        public double spineY;
        public double neckY;
        public double shoulderX;
        public double shoulderY;
        public double upperArm;
        public double foreArm;
        public double hipX;
        public double hipY;
        public double thigh;
        public double shin;
        public double footZ;
        /// <summary>Head centre above the neck joint.</summary>
        public double headY;
    }

    public sealed partial class Joint
    {
        public Vec3 p;
        public List<double> R;
    }

    public sealed partial class Skeleton
    {
        public Joint handL;
        public Joint handR;
        public Joint kneeL;
        public Joint kneeR;
        public Joint root;
        public Joint hips;
        public Joint spine;
        public Joint neck;
        public Joint shoulderL;
        public Joint elbowL;
        public Joint shoulderR;
        public Joint elbowR;
        public Joint hipL;
        public Joint footL;
        public Joint hipR;
        public Joint footR;
    }

    public sealed partial class HitVolume
    {
        public string zone;
        public double part;
        public string pivot;
        public Vec3 a;
        public Vec3 b;
        public double r;
        /// <summary>It is the hand on the end of that forearm.</summary>
        public bool? hand;
        /// <summary>The outside of the head: only for a round that misses the head's own zone (see `RIM`).</summary>
        public bool? rim;
    }

    public sealed partial class Shape21
    {
        public Vec3 a;
        public Vec3 b;
        public double r;
    }

    public static class SkeletonRules
    {
        /// <summary>Pose = 16 joint angles in this order (same as the prototype).</summary>
        public static readonly List<string> POSE_KEYS = new List<string> {
            "hipsY",
            "hipsRX",
            "spineX",
            "spineY",
            "headX",
            "headY",
            "shLx",
            "shLz",
            "elL",
            "shRx",
            "shRz",
            "elR",
            "hipLx",
            "kneeL",
            "hipRx",
            "kneeR",
        };

        /// <summary>
        /// Uniform body scale: the box rig was authored at 1.96 m head-top; people are 1.78 m (chest bodycam
        /// eye sits at 1.35 m). Pose values (hipsY etc.) and HIT_PARTS stay in authored units; forwardKinematics,
        /// hitVolumes and the ragdoll apply the scale. The client scales its box rig root by the same.
        /// </summary>
        public static readonly double BODY_SCALE = 1.78 / 1.96;

        /// <summary>
        /// The chunky body (Dec 9): a big head on a barrel trunk with short thick arms and legs. Joint offsets
        /// in authored units; the client's rig reads the same table, so what is drawn is what gets hit.
        /// </summary>
        public static readonly Rig RIG = new Rig {
            spineY = 0.08,
            neckY = 0.47,
            shoulderX = 0.3,
            shoulderY = 0.486,
            upperArm = 0.216,
            foreArm = 0.209,
            hipX = 0.125,
            hipY = -0.05,
            thigh = 0.234,
            shin = 0.261,
            footZ = 0.05,
            headY = 0.34,
        };

        /// <summary>
        /// How big hands are, as a share of the size the chunky body first had (Eric, Dec 24: too big, "15% smaller").
        /// The drawn hand, what it holds, how it keeps off things and where it can be shot all follow this one number.
        /// </summary>
        public const double HAND_SIZE = 0.85;

        /// <summary>Height in metres of the middle of a standing person's chest, and of the head: where to aim and look.</summary>
        public const double CHEST_Y = 0.82;

        public const double HEAD_Y = 1.3;

        /// <summary>Hip height standing, in the units poses are written in (the long-legged rig the poses were posed on).</summary>
        internal const double POSED_STAND = 0.97;

        internal const double POSED_LYING = 0.2;

        internal const double STAND = 0.544;

        internal const double LYING = 0.26;

        /// <summary>
        /// Poses were written for long legs. This maps a pose's hip height onto the short-legged body:
        /// lying poses rest a little higher (the trunk is thicker), everything above scales to the new legs.
        /// </summary>
        public static double HipHeight(double posed)
        {
            return posed <= POSED_LYING
                ? posed * LYING / POSED_LYING
                : LYING + (posed - POSED_LYING) * (STAND - LYING) / (POSED_STAND - POSED_LYING);
        }

        /// <summary>The `hipsY` of someone sitting on a seat this high (metres).</summary>
        public static double SeatHips(double metres) =>
            POSED_LYING + (metres / BODY_SCALE + 0.07 - LYING) * (POSED_STAND - POSED_LYING) / (STAND - LYING);

        /// <summary>The top of a car's seat above where the car stands (m): what is drawn, and what people sit on.</summary>
        public const double CAR_SEAT = 0.49;

        /// <summary>The `hipsY` of anyone in a car. The short-legged body (Dec 9) had been left sunk through the seat to its chin.</summary>
        public static readonly double CAR_HIPS = SeatHips(CAR_SEAT);

        /// <summary>In a car: heels on the floor of the footwell (`FOOTWELL` in the client's carShapes.ts), soles on the pedals.</summary>
        public static readonly Table<double?> CAR_LEGS = new Table<double?> {
            ["hipLx"] = -1.85,
            ["kneeL"] = 1.25,
            ["hipRx"] = -1.85,
            ["kneeR"] = 1.25,
        };

        /// <summary>
        /// Both hands on the wheel at about nine and three, elbows clear of the ribs. Worked out so that the rim runs through
        /// the closed fingers (client: `WHEEL_WRISTS`): the wheel is 31 cm ahead of the seat and 89 cm up in every car.
        /// </summary>
        public static readonly Table<double?> AT_WHEEL = new Table<double?> {
            ["shLx"] = -0.421,
            ["shLz"] = 0.093,
            ["elL"] = -1.22,
            ["shRx"] = -0.421,
            ["shRz"] = -0.093,
            ["elR"] = -1.22,
        };

        internal static readonly Table<double?> BASE = new Table<double?> {
            ["hipsY"] = 0.97,
            ["hipsRX"] = 0,
            ["spineX"] = 0,
            ["spineY"] = 0,
            ["headX"] = 0,
            ["headY"] = 0,
            ["shLx"] = 0.05,
            ["shLz"] = 0.1,
            ["elL"] = -0.15,
            ["shRx"] = 0.05,
            ["shRz"] = -0.1,
            ["elR"] = -0.15,
            ["hipLx"] = 0,
            ["kneeL"] = 0,
            ["hipRx"] = 0,
            ["kneeR"] = 0,
        };

        /// <summary>A pose from the angles that differ from standing at rest.</summary>
        public static List<double> Pose(Table<double?> o) => POSE_KEYS.ConvertAll(k => (o[k] ?? BASE[k]).Value);

        /// <summary>Shoulders and the sole of one shoe against a wall, the other leg taking the weight.</summary>
        internal static readonly Table<double?> ON_WALL = new Table<double?> {
            ["hipsRX"] = -0.1,
            ["spineX"] = -0.08,
            ["headX"] = 0.2,
            ["hipLx"] = -0.3,
            ["kneeL"] = 0.06,
            ["hipRx"] = -0.36,
            ["kneeR"] = 1.6,
            ["shLx"] = 0.05,
            ["shLz"] = 0.1,
            ["elL"] = -0.25,
        };

        public static readonly Table<List<double>> POSES = new Table<List<double>> {
            ["idle"] = Pose(new Table<double?>()),
            ["browse"] = Pose(
                new Table<double?> { ["spineX"] = 0.14, ["headX"] = 0.18, ["headY"] = -0.2, ["elL"] = -0.45 }
            ),
            ["converse"] = Pose(
                new Table<double?> {
                    ["spineY"] = 0.12,
                    ["shRx"] = -0.5,
                    ["shRz"] = -0.42,
                    ["elR"] = -1.05,
                    ["elL"] = -0.3,
                }
            ),
            ["greet"] = Pose(
                new Table<double?> { ["shRx"] = -1.15, ["shRz"] = -0.8, ["elR"] = -1.65, ["headY"] = 0.15 }
            ),
            ["checkTime"] = Pose(
                new Table<double?> { ["headX"] = 0.36, ["headY"] = 0.27, ["shLx"] = -0.62, ["elL"] = -1.55 }
            ),
            ["assist"] = Pose(
                new Table<double?> {
                    ["hipsY"] = 0.56,
                    ["kneeL"] = 1.57,
                    ["kneeR"] = 1.57,
                    ["spineX"] = 0.55,
                    ["headX"] = 0.38,
                    ["shRx"] = -0.42,
                    ["elR"] = -0.22,
                    ["elL"] = -0.75,
                }
            ),
            ["agitated"] = Pose(
                new Table<double?> {
                    ["shLx"] = -0.35,
                    ["shLz"] = 0.35,
                    ["elL"] = -1.1,
                    ["shRx"] = -0.4,
                    ["shRz"] = -0.35,
                    ["elR"] = -1,
                    ["spineX"] = 0.05,
                }
            ),
            ["sit"] = Pose(
                Js.Make(new Table<double?> { ["hipsY"] = CAR_HIPS }, o1 =>
                {
                    o1.Merge(AT_WHEEL);
                    o1.Merge(CAR_LEGS);
                })
            ),
            ["ride"] = Pose(
                Js.Make(new Table<double?> {
                    ["hipsY"] = CAR_HIPS,
                    ["shLx"] = -0.55,
                    ["shLz"] = -0.4,
                    ["elL"] = -0.15,
                    ["shRx"] = -0.55,
                    ["shRz"] = 0.4,
                    ["elR"] = -0.15,
                }, o2 =>
                {
                    o2.Merge(CAR_LEGS);
                })
            ),
            ["seated"] = Pose(
                new Table<double?> {
                    ["hipsY"] = SeatHips(0.47),
                    ["spineX"] = 0.06,
                    ["shLx"] = -0.42,
                    ["shLz"] = -0.2,
                    ["elL"] = -0.16,
                    ["shRx"] = -0.36,
                    ["shRz"] = 0.22,
                    ["elR"] = -0.2,
                    ["hipLx"] = -1.5,
                    ["kneeL"] = 1.35,
                    ["hipRx"] = -1.44,
                    ["kneeR"] = 1.2,
                }
            ),
            ["sitHand"] = Pose(
                Js.Make(new Table<double?> { ["hipsY"] = CAR_HIPS }, o3 =>
                {
                    o3.Merge(AT_WHEEL);
                    o3["shLx"] = -0.8;
                    o3["shLz"] = 1.9;
                    o3["elL"] = -0.8;
                    o3.Merge(CAR_LEGS);
                })
            ),
            ["slump"] = Pose(
                Js.Make(new Table<double?> {
                    ["hipsY"] = CAR_HIPS,
                    ["spineX"] = 0.16,
                    ["headX"] = 0.85,
                    ["shLx"] = -0.5,
                    ["shLz"] = 0.1,
                    ["elL"] = -0.9,
                    ["shRx"] = -0.5,
                    ["shRz"] = -0.1,
                    ["elR"] = -0.9,
                }, o4 =>
                {
                    o4.Merge(CAR_LEGS);
                })
            ),
            ["handsUp"] = Pose(
                new Table<double?> {
                    ["shLx"] = -1,
                    ["shLz"] = 1.2,
                    ["elL"] = -1.6,
                    ["shRx"] = -1,
                    ["shRz"] = -1.2,
                    ["elR"] = -1.6,
                }
            ),
            // The other ways of showing them (HandsUp.cs): straight up, palms out in front, on the head, one of the two, and sinking again.
            ["handsHigh"] = Pose(
                new Table<double?> { ["spineX"] = -0.06, ["headX"] = -0.08, ["shLx"] = -2.75, ["shLz"] = 0.3, ["elL"] = -0.35, ["shRx"] = -2.75, ["shRz"] = -0.3, ["elR"] = -0.35 }
            ),
            ["handsFront"] = Pose(
                new Table<double?> { ["spineX"] = -0.1, ["headX"] = 0.06, ["shLx"] = -0.85, ["shLz"] = 0.28, ["elL"] = -1.55, ["shRx"] = -0.85, ["shRz"] = -0.28, ["elR"] = -1.55 }
            ),
            ["handsHead"] = Pose(
                new Table<double?> { ["headX"] = 0.1, ["shLx"] = -1.7, ["shLz"] = 0.95, ["elL"] = -2.3, ["shRx"] = -1.7, ["shRz"] = -0.95, ["elR"] = -2.3 }
            ),
            ["handsOne"] = Pose(
                new Table<double?> { ["spineY"] = 0.12, ["shLx"] = -1, ["shLz"] = 1.2, ["elL"] = -1.6, ["shRx"] = 0.3, ["shRz"] = -0.1, ["elR"] = -0.75 }
            ),
            ["handsSunk"] = Pose(
                new Table<double?> { ["shLx"] = -0.45, ["shLz"] = 0.45, ["elL"] = -1.5, ["shRx"] = -0.45, ["shRz"] = -0.45, ["elR"] = -1.5 }
            ),
            // And of not showing them.
            ["noArms"] = Pose(
                new Table<double?> { ["spineX"] = -0.06, ["headX"] = -0.06, ["shLx"] = -0.85, ["shLz"] = -0.95, ["elL"] = -0.55, ["shRx"] = -1, ["shRz"] = 0.95, ["elR"] = -0.55 }
            ),
            ["noShrug"] = Pose(
                new Table<double?> { ["headX"] = -0.12, ["shLx"] = -0.3, ["shLz"] = 0.55, ["elL"] = -1.45, ["shRx"] = -0.3, ["shRz"] = -0.55, ["elR"] = -1.45 }
            ),
            ["noWave"] = Pose(
                new Table<double?> { ["spineY"] = -0.2, ["shLx"] = 0.05, ["shLz"] = 0.1, ["elL"] = -0.15, ["shRx"] = -1.2, ["shRz"] = -0.5, ["elR"] = -1 }
            ),
            ["noPoint"] = Pose(
                new Table<double?> { ["spineX"] = 0.12, ["shLx"] = 0.3, ["shLz"] = 0.85, ["elL"] = -1.75, ["shRx"] = -1.4, ["shRz"] = 0, ["elR"] = -0.15 }
            ),
            // An officer has hold of him by the arms and wants him on the ground: wide on his feet, low, and shoving back.
            ["grappled"] = Pose(
                new Table<double?> {
                    ["hipsY"] = 0.88,
                    ["spineX"] = 0.42,
                    ["headX"] = -0.2,
                    ["shLx"] = -1.05,
                    ["shLz"] = 0.35,
                    ["elL"] = -0.75,
                    ["shRx"] = -1.05,
                    ["shRz"] = -0.35,
                    ["elR"] = -0.75,
                    ["hipLx"] = -0.6,
                    ["kneeL"] = 0.75,
                    ["hipRx"] = 0.25,
                    ["kneeR"] = 0.55,
                }
            ),
            // The same from behind: he leans away from it, elbows out.
            ["grabbedBehind"] = Pose(
                new Table<double?> {
                    ["hipsY"] = 0.9,
                    ["spineX"] = 0.5,
                    ["headX"] = -0.3,
                    ["shLx"] = -0.2,
                    ["shLz"] = 0.75,
                    ["elL"] = -1.3,
                    ["shRx"] = -0.2,
                    ["shRz"] = -0.75,
                    ["elR"] = -1.3,
                    ["hipLx"] = -0.65,
                    ["kneeL"] = 0.7,
                    ["hipRx"] = 0.35,
                    ["kneeR"] = 0.4,
                }
            ),
            // Out from under an arm: bent double, arms in.
            ["duckOut"] = Pose(
                new Table<double?> {
                    ["hipsY"] = 0.72,
                    ["spineX"] = 1.05,
                    ["headX"] = -0.35,
                    ["shLx"] = -0.5,
                    ["shLz"] = -0.2,
                    ["elL"] = -1.7,
                    ["shRx"] = -0.5,
                    ["shRz"] = 0.2,
                    ["elR"] = -1.7,
                    ["hipLx"] = -1,
                    ["kneeL"] = 1.25,
                    ["hipRx"] = -0.6,
                    ["kneeR"] = 1.15,
                }
            ),
            // Just out of the handcuffs: one hand round the other wrist, in front of the belly, and a little further along it.
            ["rubWrists"] = Pose(
                new Table<double?> {
                    ["headX"] = 0.3,
                    ["shLx"] = -0.62,
                    ["shLz"] = -0.5,
                    ["elL"] = -1,
                    ["shRx"] = -0.5,
                    ["shRz"] = 0.62,
                    ["elR"] = -1.05,
                }
            ),
            ["rubWrists2"] = Pose(
                new Table<double?> {
                    ["headX"] = 0.34,
                    ["shLx"] = -0.5,
                    ["shLz"] = -0.62,
                    ["elL"] = -1.05,
                    ["shRx"] = -0.66,
                    ["shRz"] = 0.46,
                    ["elR"] = -0.95,
                }
            ),
            ["reach"] = Pose(
                new Table<double?> {
                    ["spineX"] = 0.85,
                    ["headX"] = 0.2,
                    ["shRx"] = -1.3,
                    ["shRz"] = 0.1,
                    ["elR"] = -0.2,
                    ["shLx"] = -0.9,
                    ["shLz"] = 0.2,
                    ["elL"] = -0.4,
                    ["hipLx"] = -0.15,
                    ["kneeL"] = 0.25,
                    ["hipRx"] = -0.1,
                    ["kneeR"] = 0.2,
                }
            ),
            // In through the open door of a car, both hands out of sight: knees bent, flat back, under the roof.
            ["reachIn"] = Pose(
                new Table<double?> {
                    ["hipsY"] = 0.84,
                    ["spineX"] = 1.25,
                    ["headX"] = -0.35,
                    ["shRx"] = -1.75,
                    ["shRz"] = 0.1,
                    ["elR"] = -0.25,
                    ["shLx"] = -1.2,
                    ["shLz"] = 0.1,
                    ["elL"] = -0.7,
                    ["hipLx"] = -0.55,
                    ["kneeL"] = 0.95,
                    ["hipRx"] = -0.35,
                    ["kneeR"] = 0.8,
                }
            ),
            // A hand round to the back of the belt, the other held off.
            ["waistband"] = Pose(
                new Table<double?> {
                    ["spineX"] = 0.1,
                    ["headX"] = 0.05,
                    ["shRx"] = 0.55,
                    ["shRz"] = -0.12,
                    ["elR"] = -1.05,
                    ["shLx"] = -0.5,
                    ["shLz"] = 0.1,
                    ["elL"] = -0.7,
                    ["hipLx"] = -0.1,
                    ["kneeL"] = 0.15,
                }
            ),
            ["snack"] = Pose(
                new Table<double?> { ["shRx"] = -0.5, ["shRz"] = -0.3, ["elR"] = -0.85, ["headX"] = 0.15 }
            ),
            ["holdBars"] = Pose(
                new Table<double?> {
                    ["shLx"] = -1.3,
                    ["shLz"] = 0.12,
                    ["elL"] = -0.75,
                    ["shRx"] = -1.3,
                    ["shRz"] = -0.12,
                    ["elR"] = -0.75,
                    ["headX"] = 0.05,
                }
            ),
            ["smoke"] = Pose(
                new Table<double?> {
                    ["shRx"] = -0.35,
                    ["shRz"] = -0.12,
                    ["elR"] = -1.15,
                    ["shLx"] = 0.05,
                    ["headX"] = -0.04,
                }
            ),
            ["drag"] = Pose(
                new Table<double?> {
                    ["shRx"] = -0.62,
                    ["shRz"] = 0.12,
                    ["elR"] = -1.62,
                    ["shLx"] = 0.05,
                    ["headX"] = 0.06,
                }
            ),
            ["leanSmoke"] = Pose(new Table<double?>(ON_WALL) { ["shRx"] = -0.35, ["shRz"] = -0.12, ["elR"] = -1.15 }),
            ["leanDrag"] = Pose(
                new Table<double?>(ON_WALL) { ["shRx"] = -0.62, ["shRz"] = 0.12, ["elR"] = -1.62, ["headX"] = 0.24 }
            ),
            ["holdPhone"] = Pose(
                new Table<double?> {
                    ["shRx"] = -1.3,
                    ["shRz"] = 0.2,
                    ["elR"] = -0.5,
                    ["shLx"] = -0.3,
                    ["shLz"] = 0.35,
                    ["elL"] = -1,
                }
            ),
            ["aim"] = Pose(
                new Table<double?> {
                    ["shRx"] = -1.55,
                    ["shRz"] = 0.12,
                    ["elR"] = -0.05,
                    ["shLx"] = -1.4,
                    ["shLz"] = -0.45,
                    ["elL"] = -0.35,
                    ["spineX"] = 0.08,
                    ["hipLx"] = -0.12,
                    ["kneeL"] = 0.18,
                    ["hipRx"] = 0.1,
                    ["kneeR"] = 0.12,
                }
            ),
            ["kneel"] = Pose(
                new Table<double?> {
                    ["hipsY"] = 0.56,
                    ["shLx"] = -2.2,
                    ["shLz"] = 0.5,
                    ["elL"] = -1.6,
                    ["shRx"] = -2.2,
                    ["shRz"] = -0.5,
                    ["elR"] = -1.6,
                    ["kneeL"] = 1.57,
                    ["kneeR"] = 1.57,
                }
            ),
            ["prone"] = Pose(
                new Table<double?> {
                    ["hipsY"] = 0.15,
                    ["hipsRX"] = 1.5,
                    ["headX"] = -0.5,
                    ["headY"] = 0.6,
                    ["shLx"] = -0.4,
                    ["shLz"] = 1.3,
                    ["elL"] = -0.8,
                    ["shRx"] = -0.4,
                    ["shRz"] = -1.3,
                    ["elR"] = -0.8,
                }
            ),
            ["cuffed"] = Pose(
                new Table<double?> {
                    ["hipsY"] = 0.15,
                    ["hipsRX"] = 1.5,
                    ["headX"] = -0.5,
                    ["headY"] = 0.6,
                    ["shLx"] = 0.85,
                    ["shLz"] = -0.46,
                    ["elL"] = -0.3,
                    ["shRx"] = 0.85,
                    ["shRz"] = 0.46,
                    ["elR"] = -0.3,
                }
            ),
            // Walking the line: arms out like somebody on a wire.
            ["balance"] = Pose(
                new Table<double?> {
                    ["shLz"] = 1.4,
                    ["elL"] = -0.12,
                    ["shRz"] = -1.4,
                    ["elR"] = -0.12,
                    ["headX"] = 0.3,
                }
            ),
            ["cuffedStand"] = Pose(
                new Table<double?> {
                    ["shLx"] = 0.85,
                    ["shLz"] = -0.46,
                    ["elL"] = -0.3,
                    ["shRx"] = 0.85,
                    ["shRz"] = 0.46,
                    ["elR"] = -0.3,
                    ["headX"] = 0.12,
                }
            ),
            ["cuffedRide"] = Pose(
                Js.Make(new Table<double?> {
                    ["hipsY"] = CAR_HIPS,
                    ["shLx"] = 0.5,
                    ["shLz"] = -0.2,
                    ["elL"] = -0.7,
                    ["shRx"] = 0.5,
                    ["shRz"] = 0.2,
                    ["elR"] = -0.7,
                    ["headX"] = 0.1,
                }, o5 =>
                {
                    o5.Merge(CAR_LEGS);
                })
            ),
            ["down"] = Pose(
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
            ),
            ["tended"] = Pose(
                new Table<double?> {
                    ["hipsY"] = 0.14,
                    ["hipsRX"] = -1.52,
                    ["headY"] = 0.5,
                    ["headX"] = 0.2,
                    ["shLx"] = 0.02,
                    ["shLz"] = 0.2,
                    ["elL"] = -0.25,
                    ["shRx"] = -0.02,
                    ["shRz"] = -0.2,
                    ["elR"] = -0.3,
                    ["hipLx"] = -0.1,
                    ["kneeL"] = 0.15,
                    ["hipRx"] = 0.02,
                    ["kneeR"] = 0.05,
                }
            ),
            ["tased"] = Pose(
                new Table<double?> {
                    ["shLx"] = -0.2,
                    ["shLz"] = 0.15,
                    ["elL"] = -1.2,
                    ["shRx"] = -0.2,
                    ["shRz"] = -0.15,
                    ["elR"] = -1.2,
                    ["spineX"] = -0.15,
                    ["headX"] = -0.3,
                }
            ),
            ["crawl"] = Pose(
                new Table<double?> {
                    ["hipsY"] = 0.52,
                    ["hipsRX"] = 1.3,
                    ["spineX"] = 0.05,
                    ["headX"] = -0.9,
                    ["shLx"] = -1.4,
                    ["shLz"] = 0.12,
                    ["elL"] = -0.1,
                    ["shRx"] = -1.4,
                    ["shRz"] = -0.12,
                    ["elR"] = -0.1,
                    ["hipLx"] = -1.3,
                    ["kneeL"] = 1.57,
                    ["hipRx"] = -1.3,
                    ["kneeR"] = 1.57,
                }
            ),
            ["getUp"] = Pose(
                new Table<double?> {
                    ["hipsY"] = 0.6,
                    ["hipsRX"] = 0.75,
                    ["spineX"] = 0.2,
                    ["headX"] = -0.6,
                    ["shLx"] = -0.9,
                    ["shLz"] = 0.25,
                    ["elL"] = -0.3,
                    ["shRx"] = -1.2,
                    ["shRz"] = -0.2,
                    ["elR"] = -0.1,
                    ["hipLx"] = -1.95,
                    ["kneeL"] = 1.75,
                    ["hipRx"] = -0.9,
                    ["kneeR"] = 1.75,
                }
            ),
            ["run"] = Pose(new Table<double?> { ["spineX"] = 0.3, ["elL"] = -1.3, ["elR"] = -1.3 }),
            ["punch"] = Pose(
                new Table<double?> {
                    ["shRx"] = -1.5,
                    ["shRz"] = 0.05,
                    ["elR"] = -0.1,
                    ["shLx"] = -0.6,
                    ["shLz"] = 0.4,
                    ["elL"] = -1.6,
                    ["spineY"] = 0.35,
                    ["spineX"] = 0.1,
                }
            ),
            // The officer's quick ones (Combo.cs): the guard, a jab with the left, a straight right.
            ["guard"] = Pose(
                new Table<double?> { ["hipsY"] = 0.94, ["spineX"] = 0.16, ["spineY"] = -0.3, ["headY"] = 0.25, ["shLx"] = -1.05, ["shLz"] = -0.1, ["elL"] = -1.4, ["shRx"] = -0.75, ["shRz"] = 0.0, ["elR"] = -1.75, ["kneeL"] = 0.3, ["hipLx"] = -0.3, ["kneeR"] = 0.3 }
            ),
            ["jab"] = Pose(
                new Table<double?> { ["hipsY"] = 0.93, ["spineX"] = 0.2, ["spineY"] = -0.55, ["headY"] = 0.45, ["shLx"] = -1.9, ["shLz"] = 0.4, ["elL"] = -0.05, ["shRx"] = -0.75, ["shRz"] = 0.0, ["elR"] = -1.75, ["kneeL"] = 0.4, ["hipLx"] = -0.5, ["kneeR"] = 0.3 }
            ),
            ["cross"] = Pose(
                new Table<double?> { ["hipsY"] = 0.92, ["spineX"] = 0.3, ["spineY"] = 0.8, ["headY"] = -0.55, ["shLx"] = -0.75, ["shLz"] = 0, ["elL"] = -1.75, ["shRx"] = -1.95, ["shRz"] = -0.6, ["elR"] = -0.05, ["kneeL"] = 0.45, ["hipLx"] = -0.5, ["kneeR"] = 0.25, ["hipRx"] = 0.1 }
            ),
            ["hookWindR"] = Pose(
                new Table<double?> {
                    ["hipsY"] = 0.9,
                    ["spineY"] = -1.15,
                    ["spineX"] = -0.2,
                    ["headY"] = 0.6,
                    ["shRx"] = -1.48,
                    ["shRz"] = -1.51,
                    ["elR"] = -1.84,
                    ["shLx"] = -1.3,
                    ["shLz"] = 0.35,
                    ["elL"] = -0.6,
                    ["kneeR"] = 0.45,
                    ["hipRx"] = -0.3,
                    ["kneeL"] = 0.15,
                }
            ),
            ["hookR"] = Pose(
                new Table<double?> {
                    ["hipsY"] = 0.92,
                    ["spineY"] = 1.2,
                    ["spineX"] = 0.35,
                    ["headY"] = -0.4,
                    ["shRx"] = -1.6,
                    ["shRz"] = 1.15,
                    ["elR"] = -0.3,
                    ["shLx"] = 0.5,
                    ["shLz"] = 0.7,
                    ["elL"] = -1,
                    ["kneeL"] = 0.45,
                    ["hipLx"] = -0.45,
                }
            ),
            ["hookWindL"] = Pose(
                new Table<double?> {
                    ["hipsY"] = 0.9,
                    ["spineY"] = 1.15,
                    ["spineX"] = -0.2,
                    ["headY"] = -0.6,
                    ["shLx"] = -1.48,
                    ["shLz"] = 1.51,
                    ["elL"] = -1.84,
                    ["shRx"] = -1.3,
                    ["shRz"] = -0.35,
                    ["elR"] = -0.6,
                    ["kneeL"] = 0.45,
                    ["hipLx"] = -0.3,
                    ["kneeR"] = 0.15,
                }
            ),
            ["hookL"] = Pose(
                new Table<double?> {
                    ["hipsY"] = 0.92,
                    ["spineY"] = -1.2,
                    ["spineX"] = 0.35,
                    ["headY"] = 0.4,
                    ["shLx"] = -1.6,
                    ["shLz"] = -1.15,
                    ["elL"] = -0.3,
                    ["shRx"] = 0.5,
                    ["shRz"] = -0.7,
                    ["elR"] = -1,
                    ["kneeR"] = 0.45,
                    ["hipRx"] = -0.45,
                }
            ),
            ["shoved"] = Pose(
                new Table<double?> {
                    ["spineX"] = -0.35,
                    ["headX"] = 0.25,
                    ["shLx"] = -1.1,
                    ["shLz"] = 0.5,
                    ["elL"] = -0.3,
                    ["shRx"] = -1.1,
                    ["shRz"] = -0.5,
                    ["elR"] = -0.3,
                    ["hipLx"] = -0.4,
                    ["kneeR"] = 0.3,
                }
            ),
            ["offLow"] = Pose(
                new Table<double?> {
                    ["shRx"] = -0.7,
                    ["shRz"] = 0.15,
                    ["elR"] = -0.4,
                    ["shLx"] = -0.6,
                    ["shLz"] = -0.35,
                    ["elL"] = -0.6,
                }
            ),
            ["offAim"] = Pose(
                new Table<double?> {
                    ["shRx"] = -1.55,
                    ["shRz"] = 0.15,
                    ["elR"] = -0.05,
                    ["shLx"] = -1.45,
                    ["shLz"] = -0.45,
                    ["elL"] = -0.35,
                }
            ),
        };

        internal static readonly List<double> I = new List<double> { 1, 0, 0, 0, 1, 0, 0, 0, 1 };

        internal static List<double> Rx(double a)
        {
            var c = V8.Cos(a);
            var s = V8.Sin(a);
            return new List<double>(9) { 1, 0, 0, 0, c, -s, 0, s, c };
        }

        internal static List<double> Ry(double a)
        {
            var c = V8.Cos(a);
            var s = V8.Sin(a);
            return new List<double>(9) { c, 0, s, 0, 1, 0, -s, 0, c };
        }

        internal static List<double> Rz(double a)
        {
            var c = V8.Cos(a);
            var s = V8.Sin(a);
            return new List<double>(9) { c, -s, 0, s, c, 0, 0, 0, 1 };
        }

        public static List<double> Mul(List<double> a, List<double> b)
        {
            // Made at its full size: a list that grows is three.
            var o = new List<double>(9);
            for (int r = 0; r < 3; r++)
                for (int c = 0; c < 3; c++)
                    o.Add(a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c]);
            return o;
        }

        public static Vec3 Apply(List<double> m, Vec3 v) =>
            new Vec3 {
                x = m[0] * v.x + m[1] * v.y + m[2] * v.z,
                y = m[3] * v.x + m[4] * v.y + m[5] * v.z,
                z = m[6] * v.x + m[7] * v.y + m[8] * v.z,
            };

        /// <summary>Transpose = inverse for rotations.</summary>
        public static Vec3 ApplyT(List<double> m, Vec3 v) =>
            new Vec3 {
                x = m[0] * v.x + m[3] * v.y + m[6] * v.z,
                y = m[1] * v.x + m[4] * v.y + m[7] * v.z,
                z = m[2] * v.x + m[5] * v.y + m[8] * v.z,
            };

        internal static Joint Child(Joint parent, Vec3 offset, List<double> local)
        {
            var o = Apply(
                parent.R,
                new Vec3 { x = offset.x * BODY_SCALE, y = offset.y * BODY_SCALE, z = offset.z * BODY_SCALE }
            );
            return new Joint {
                p = new Vec3 { x = parent.p.x + o.x, y = parent.p.y + o.y, z = parent.p.z + o.z },
                R = Mul(parent.R, local),
            };
        }

        /// <summary>
        /// Same hierarchy, offsets and Euler order (XYZ) as the box human in the client.
        /// Character faces +z at yaw 0; its left side is +x.
        /// </summary>
        public static Skeleton ForwardKinematics(List<double> pose, Vec3 rootPos, double rootYaw)
        {
            double A(double i) => pose.At(i) ?? 0;
            var root = new Joint { p = new Vec3(rootPos), R = Ry(rootYaw) };
            var hips = Child(root, new Vec3 { x = 0, y = HipHeight(A(0)), z = 0 }, Rx(A(1)));
            var spine = Child(hips, new Vec3 { x = 0, y = RIG.spineY, z = 0 }, Mul(Rx(A(2)), Ry(A(3))));
            var neck = Child(spine, new Vec3 { x = 0, y = RIG.neckY, z = 0 }, Mul(Rx(A(4)), Ry(A(5))));
            var shoulderL = Child(
                spine,
                new Vec3 { x = RIG.shoulderX, y = RIG.shoulderY, z = 0 },
                Mul(Rx(A(6)), Rz(A(7)))
            );
            var elbowL = Child(shoulderL, new Vec3 { x = 0, y = -RIG.upperArm, z = 0 }, Rx(A(8)));
            var handL = Child(elbowL, new Vec3 { x = 0, y = -RIG.foreArm, z = 0 }, I);
            var shoulderR = Child(
                spine,
                new Vec3 { x = -RIG.shoulderX, y = RIG.shoulderY, z = 0 },
                Mul(Rx(A(9)), Rz(A(10)))
            );
            var elbowR = Child(shoulderR, new Vec3 { x = 0, y = -RIG.upperArm, z = 0 }, Rx(A(11)));
            var handR = Child(elbowR, new Vec3 { x = 0, y = -RIG.foreArm, z = 0 }, I);
            var hipL = Child(hips, new Vec3 { x = RIG.hipX, y = RIG.hipY, z = 0 }, Rx(A(12)));
            var kneeL = Child(hipL, new Vec3 { x = 0, y = -RIG.thigh, z = 0 }, Rx(A(13)));
            var footL = Child(kneeL, new Vec3 { x = 0, y = -RIG.shin, z = RIG.footZ }, I);
            var hipR = Child(hips, new Vec3 { x = -RIG.hipX, y = RIG.hipY, z = 0 }, Rx(A(14)));
            var kneeR = Child(hipR, new Vec3 { x = 0, y = -RIG.thigh, z = 0 }, Rx(A(15)));
            var footR = Child(kneeR, new Vec3 { x = 0, y = -RIG.shin, z = RIG.footZ }, I);
            return new Skeleton {
                root = root,
                hips = hips,
                spine = spine,
                neck = neck,
                shoulderL = shoulderL,
                elbowL = elbowL,
                handL = handL,
                shoulderR = shoulderR,
                elbowR = elbowR,
                handR = handR,
                hipL = hipL,
                kneeL = kneeL,
                footL = footL,
                hipR = hipR,
                kneeR = kneeR,
                footR = footR,
            };
        }

        /// <summary>
        /// Capsules in each pivot joint's local frame. `part` index = position in this list (stable;
        /// the client attaches wounds to the same pivot). Order:
        /// 0 head, 1 chest, 2 pelvis, 3 upper arm L, 4 forearm L, 5 upper arm R, 6 forearm R,
        /// 7 thigh L, 8 shin L, 9 thigh R, 10 shin R.
        /// </summary>
        public static readonly List<HitParts> HIT_PARTS = new List<HitParts> {
            new HitParts {
                zone = "head",
                pivot = "neck",
                a = new Vec3 { x = 0, y = 0.27, z = 0.02 },
                b = new Vec3 { x = 0, y = 0.42, z = 0.02 },
                r = 0.22,
            },
            new HitParts {
                zone = "torso",
                pivot = "spine",
                a = new Vec3 { x = 0, y = 0.12, z = 0 },
                b = new Vec3 { x = 0, y = 0.4, z = 0 },
                r = 0.26,
            },
            new HitParts {
                zone = "torso",
                pivot = "hips",
                a = new Vec3 { x = 0, y = -0.04, z = 0 },
                b = new Vec3 { x = 0, y = 0.06, z = 0 },
                r = 0.25,
            },
            new HitParts {
                zone = "arm",
                pivot = "shoulderL",
                a = new Vec3 { x = 0, y = 0, z = 0 },
                b = new Vec3 { x = 0, y = -0.216, z = 0 },
                r = 0.11,
            },
            new HitParts {
                zone = "arm",
                pivot = "elbowL",
                a = new Vec3 { x = 0, y = 0, z = 0 },
                b = new Vec3 { x = 0, y = -0.25, z = 0 },
                r = 0.1,
            },
            new HitParts {
                zone = "arm",
                pivot = "shoulderR",
                a = new Vec3 { x = 0, y = 0, z = 0 },
                b = new Vec3 { x = 0, y = -0.216, z = 0 },
                r = 0.11,
            },
            new HitParts {
                zone = "arm",
                pivot = "elbowR",
                a = new Vec3 { x = 0, y = 0, z = 0 },
                b = new Vec3 { x = 0, y = -0.25, z = 0 },
                r = 0.1,
            },
            new HitParts {
                zone = "leg",
                pivot = "hipL",
                a = new Vec3 { x = 0, y = 0, z = 0 },
                b = new Vec3 { x = 0, y = -0.234, z = 0 },
                r = 0.14,
            },
            new HitParts {
                zone = "leg",
                pivot = "kneeL",
                a = new Vec3 { x = 0, y = 0, z = 0 },
                b = new Vec3 { x = 0, y = -0.2, z = 0.03 },
                r = 0.14,
            },
            new HitParts {
                zone = "leg",
                pivot = "hipR",
                a = new Vec3 { x = 0, y = 0, z = 0 },
                b = new Vec3 { x = 0, y = -0.234, z = 0 },
                r = 0.14,
            },
            new HitParts {
                zone = "leg",
                pivot = "kneeR",
                a = new Vec3 { x = 0, y = 0, z = 0 },
                b = new Vec3 { x = 0, y = -0.2, z = 0.03 },
                r = 0.14,
            },
        };

        /// <summary>
        /// The length of each shoe, which stands well out of the shin's own zone: a round at somebody's toes used
        /// to hit the ground under them. It counts as the lower leg (`as`), so wounds and lost limbs work the same.
        /// </summary>
        internal static readonly List<Feet> FEET = new List<(double, string)> {
            (8d, "kneeL"),
            (10d, "kneeR"),
        }.FlatMap(
            pair => new List<double> { -0.042, 0.042 }.ConvertAll(
                x => new Feet {
                    @as = pair.Item1,
                    h = new HitParts {
                        zone = "leg",
                        pivot = pair.Item2,
                        a = new Vec3 { x = x, y = -0.236, z = -0.085 },
                        b = new Vec3 { x = x, y = -0.246, z = 0.235 },
                        r = 0.066,
                    },
                }
            )
        );

        /// <summary>A spot on a full-size hand, in its forearm's space: hands shrink toward the wrist.</summary>
        internal static Vec3 FromWrist(Vec3 p) =>
            new Vec3 { x = p.x * HAND_SIZE, y = -RIG.foreArm + (p.y + RIG.foreArm) * HAND_SIZE, z = p.z * HAND_SIZE };

        /// <summary>
        /// The hands stand well out of the forearms' zones too: rounds went through the fingers. The palm with the
        /// four fingers, and the thumb, counted as the forearm (`as`) and in its space.
        /// </summary>
        internal static readonly List<Feet> HANDS = new List<(double, string, double)> {
            (4d, "elbowL", (double)-1),
            (6d, "elbowR", 1d),
        }.FlatMap(
            pair => new List<Shape21> {
                new Shape21 {
                    a = new Vec3 { x = pair.Item3 * 0.035, y = -0.33, z = 0.015 },
                    b = new Vec3 { x = pair.Item3 * 0.055, y = -0.545, z = 0.015 },
                    r = 0.085,
                },
                new Shape21 {
                    a = new Vec3 { x = pair.Item3 * 0.03, y = -0.32, z = 0.08 },
                    b = new Vec3 { x = pair.Item3 * 0.045, y = -0.42, z = 0.165 },
                    r = 0.045,
                },
            }.ConvertAll(
                arg => new Feet {
                    @as = pair.Item1,
                    h = new HitParts {
                        zone = "arm",
                        pivot = pair.Item2,
                        hand = true,
                        a = FromWrist(arg.a),
                        b = FromWrist(arg.b),
                        r = arg.r * HAND_SIZE,
                    },
                }
            )
        );

        /// <summary>The same with a big head (see trip.ts): the head's zone grows with the drawn one.</summary>
        internal static readonly List<HitParts> BIG_HIT_PARTS = HIT_PARTS.ConvertAll(
            h => h.zone == "head"
                ? new HitParts(h) {
                    a = new Vec3 { x = 0, y = 0.32, z = 0.05 },
                    b = new Vec3 { x = 0, y = 0.6, z = 0.03 },
                    r = 0.36,
                }
                : h
        );

        /// <summary>
        /// The head is drawn wider than its zone, so that a head shot is earned. Rounds at its edge used to go clean
        /// through it: they graze it instead. A wound like one in the body, on the head, but not a head shot.
        /// </summary>
        internal static readonly HitParts RIM = new HitParts {
            zone = "torso",
            pivot = "neck",
            rim = true,
            a = new Vec3 { x = 0, y = 0.2, z = 0 },
            b = new Vec3 { x = 0, y = 0.42, z = 0 },
            r = 0.285,
        };

        internal static readonly HitParts BIG_RIM = new HitParts(RIM) {
            a = new Vec3 { x = 0, y = 0.32, z = 0.03 },
            b = new Vec3 { x = 0, y = 0.6, z = 0.02 },
            r = 0.42,
        };

        static HitVolume Place(Skeleton s, HitParts h, double part)
        {
            var j = s[h.pivot];
            var k = BODY_SCALE;
            var wa = Apply(j.R, new Vec3 { x = h.a.x * k, y = h.a.y * k, z = h.a.z * k });
            var wb = Apply(j.R, new Vec3 { x = h.b.x * k, y = h.b.y * k, z = h.b.z * k });
            return new HitVolume(h) {
                r = h.r * k,
                part = part,
                a = new Vec3 { x = j.p.x + wa.x, y = j.p.y + wa.y, z = j.p.z + wa.z },
                b = new Vec3 { x = j.p.x + wb.x, y = j.p.y + wb.y, z = j.p.z + wb.z },
            };
        }

        /// <summary>World-space capsules for a posed skeleton: the `HIT_PARTS` in order, then the shoes, the hands and the head's rim.</summary>
        public static List<HitVolume> HitVolumes(Skeleton s, bool big = false)
        {
            var parts = big ? BIG_HIT_PARTS : HIT_PARTS;
            var all = new List<HitVolume>(parts.Count + FEET.Count + HANDS.Count + 1);
            for (var i = 0; i < parts.Count; i++) all.Add(Place(s, parts[i], i));
            foreach (var f in FEET) all.Add(Place(s, f.h, f.@as));
            foreach (var f in HANDS) all.Add(Place(s, f.h, f.@as));
            all.Add(Place(s, big ? BIG_RIM : RIM, 0));
            return all;
        }

        /// <summary>The first of `HitVolumes` in that zone, without making the others.</summary>
        internal static HitVolume HitVolumeIn(Skeleton s, string zone)
        {
            for (var i = 0; i < HIT_PARTS.Count; i++) if (HIT_PARTS[i].zone == zone) return Place(s, HIT_PARTS[i], i);
            return HitVolumes(s).Find(v => v.zone == zone);
        }
    }
}
