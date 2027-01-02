// From packages/sim/src/emsPose.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class EmsPose
    {
        /// <summary>Chest compressions a minute: the real rate, and the song.</summary>
        public const double CPR_BPM = 112;

        internal static readonly List<double> STAND = SkeletonRules.Pose(new Table<double?> { ["spineX"] = 0.04 });

        internal static readonly List<double> PUSH = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.16,
                ["shLx"] = -0.95,
                ["shLz"] = 0.12,
                ["elL"] = -0.45,
                ["shRx"] = -0.95,
                ["shRz"] = -0.12,
                ["elR"] = -0.45,
            }
        );

        internal static readonly List<double> PULL = SkeletonRules.Pose(
            new Table<double?>(new Table<double?> { ["spineX"] = -0.14 }) {
                ["shLx"] = -1.2,
                ["shLz"] = 0.12,
                ["elL"] = -0.2,
                ["shRx"] = -1.2,
                ["shRz"] = -0.12,
                ["elR"] = -0.2,
            }
        );

        /// <summary>Down on the right knee, left foot flat.</summary>
        internal static readonly Table<double?> KNEEL = new Table<double?> {
            ["hipsY"] = 0.52,
            ["spineX"] = 0.5,
            ["headX"] = 0.3,
            ["hipLx"] = -1.5,
            ["kneeL"] = 1.5,
            ["hipRx"] = 0.05,
            ["kneeR"] = 1.6,
        };

        /// <summary>On both knees, square over him.</summary>
        internal static readonly Table<double?> BOTH = new Table<double?> {
            ["hipsY"] = 0.5,
            ["spineX"] = 0.62,
            ["headX"] = 0.2,
            ["hipLx"] = -0.1,
            ["kneeL"] = 1.65,
            ["hipRx"] = -0.1,
            ["kneeR"] = 1.65,
        };

        internal static readonly List<double> CHECK = SkeletonRules.Pose(
            new Table<double?>(KNEEL) {
                ["spineX"] = 0.75,
                ["spineY"] = 0.25,
                ["headX"] = 0.15,
                ["headY"] = 0.55,
                ["shLx"] = -1,
                ["shLz"] = 0.1,
                ["elL"] = -0.5,
                ["shRx"] = -1.25,
                ["shRz"] = 0.15,
                ["elR"] = -0.25,
            }
        );

        internal static readonly List<double> PRESS = SkeletonRules.Pose(
            new Table<double?>(BOTH) {
                ["shLx"] = -1.05,
                ["shLz"] = -0.38,
                ["elL"] = -0.12,
                ["shRx"] = -1.05,
                ["shRz"] = 0.38,
                ["elR"] = -0.12,
            }
        );

        internal static readonly List<double> WRAP = SkeletonRules.Pose(
            new Table<double?>(KNEEL) {
                ["spineX"] = 0.6,
                ["shLx"] = -1,
                ["shLz"] = -0.1,
                ["elL"] = -0.7,
                ["shRx"] = -1.05,
                ["shRz"] = 0.1,
                ["elR"] = -0.7,
            }
        );

        internal static readonly List<double> CPR_UP = SkeletonRules.Pose(
            new Table<double?>(BOTH) {
                ["spineX"] = 0.52,
                ["shLx"] = -1,
                ["shLz"] = -0.42,
                ["elL"] = -0.05,
                ["shRx"] = -1,
                ["shRz"] = 0.42,
                ["elR"] = -0.05,
            }
        );

        internal static readonly List<double> CPR_DOWN = SkeletonRules.Pose(
            new Table<double?>(BOTH) {
                ["hipsY"] = 0.46,
                ["spineX"] = 0.88,
                ["headX"] = 0.05,
                ["shLx"] = -1.1,
                ["shLz"] = -0.42,
                ["elL"] = -0.05,
                ["shRx"] = -1.1,
                ["shRz"] = 0.42,
                ["elR"] = -0.05,
            }
        );

        internal static readonly List<double> PADS = SkeletonRules.Pose(
            new Table<double?>(KNEEL) {
                ["spineX"] = 0.46,
                ["headX"] = 0.3,
                ["shLx"] = -1.3,
                ["shLz"] = 0.1,
                ["elL"] = -0.1,
                ["shRx"] = -1.15,
                ["shRz"] = -0.1,
                ["elR"] = -0.3,
            }
        );

        /// <summary>Hands up and off him: "Clear!"</summary>
        internal static readonly List<double> CLEAR = SkeletonRules.Pose(
            new Table<double?>(BOTH) {
                ["spineX"] = 0.08,
                ["headX"] = 0.25,
                ["shLx"] = -1.5,
                ["shLz"] = 0.75,
                ["elL"] = -1,
                ["shRx"] = -1.5,
                ["shRz"] = -0.75,
                ["elR"] = -1,
            }
        );

        internal static readonly List<double> MASK = SkeletonRules.Pose(
            new Table<double?>(BOTH) {
                ["spineX"] = 0.42,
                ["headX"] = 0.4,
                ["shLx"] = -1,
                ["shLz"] = 0.05,
                ["elL"] = -0.2,
                ["shRx"] = -1.05,
                ["shRz"] = -0.05,
                ["elR"] = -0.2,
            }
        );

        internal static readonly List<double> LEGS = SkeletonRules.Pose(
            new Table<double?>(KNEEL) {
                ["spineX"] = 0.55,
                ["shLx"] = -0.95,
                ["shLz"] = 0.1,
                ["elL"] = -0.4,
                ["shRx"] = -0.95,
                ["shRz"] = -0.1,
                ["elR"] = -0.4,
            }
        );

        internal static readonly List<double> SHEET_UP = SkeletonRules.Pose(
            new Table<double?>(KNEEL) {
                ["spineX"] = 0.1,
                ["headX"] = 0.1,
                ["shLx"] = -1.9,
                ["shLz"] = 0.45,
                ["elL"] = -0.2,
                ["shRx"] = -1.9,
                ["shRz"] = -0.45,
                ["elR"] = -0.2,
            }
        );

        internal static readonly List<double> SHEET_DOWN = SkeletonRules.Pose(
            new Table<double?>(KNEEL) {
                ["spineX"] = 0.7,
                ["shLx"] = -1.05,
                ["shLz"] = 0.35,
                ["elL"] = -0.15,
                ["shRx"] = -1.05,
                ["shRz"] = -0.35,
                ["elR"] = -0.15,
            }
        );

        internal static readonly List<double> HEAD_LOW = SkeletonRules.Pose(
            new Table<double?>(KNEEL) {
                ["spineX"] = 0.35,
                ["headX"] = 0.6,
                ["shLx"] = -0.5,
                ["shLz"] = -0.2,
                ["elL"] = -0.9,
                ["shRx"] = -0.5,
                ["shRz"] = 0.2,
                ["elR"] = -0.9,
            }
        );

        internal static readonly List<double> LIGHT = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.16,
                ["headX"] = -0.05,
                ["shRx"] = -1.62,
                ["shRz"] = 0.12,
                ["elR"] = -0.55,
                ["shLx"] = -1.25,
                ["shLz"] = 0.1,
                ["elL"] = -0.75,
            }
        );

        internal static readonly List<double> PULSE = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.14,
                ["headX"] = 0.35,
                ["shRx"] = -0.85,
                ["shRz"] = 0.1,
                ["elR"] = -0.55,
                ["shLx"] = -0.75,
                ["shLz"] = -0.35,
                ["elL"] = -1.45,
            }
        );

        internal static readonly List<double> DAB = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.2,
                ["shRx"] = -1.5,
                ["shRz"] = 0.12,
                ["elR"] = -0.5,
                ["shLx"] = -0.6,
                ["elL"] = -0.9,
            }
        );

        internal static readonly List<double> NARCAN = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.5,
                ["headX"] = -0.1,
                ["shRx"] = -1.75,
                ["shRz"] = 0.1,
                ["elR"] = -0.2,
                ["shLx"] = -1.4,
                ["shLz"] = 0.1,
                ["elL"] = -0.4,
                ["hipLx"] = -0.35,
                ["kneeL"] = 0.35,
                ["hipRx"] = 0.15,
                ["kneeR"] = 0.15,
            }
        );

        internal static readonly List<double> BAG = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.5,
                ["headX"] = -0.1,
                ["shRx"] = -1.6,
                ["shRz"] = 0.1,
                ["elR"] = -0.4,
                ["shLx"] = -1.6,
                ["shLz"] = -0.1,
                ["elL"] = -0.4,
                ["hipLx"] = -0.35,
                ["kneeL"] = 0.35,
                ["hipRx"] = 0.15,
                ["kneeR"] = 0.15,
            }
        );

        internal static readonly List<double> NOTES = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.06,
                ["headX"] = 0.42,
                ["shRx"] = -0.75,
                ["shRz"] = 0.15,
                ["elR"] = -1.25,
                ["shLx"] = -0.85,
                ["shLz"] = -0.3,
                ["elL"] = -1.35,
            }
        );

        internal static readonly List<double> SHRUG = SkeletonRules.Pose(
            new Table<double?> {
                ["headX"] = -0.1,
                ["headY"] = 0.2,
                ["shLx"] = -0.55,
                ["shLz"] = 0.55,
                ["elL"] = -1.5,
                ["shRx"] = -0.55,
                ["shRz"] = -0.55,
                ["elR"] = -1.5,
            }
        );

        internal static readonly List<double> GRIP = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.52,
                ["spineX"] = 0.7,
                ["headX"] = -0.15,
                ["shLx"] = -1,
                ["shLz"] = 0.1,
                ["elL"] = -0.1,
                ["shRx"] = -1,
                ["shRz"] = -0.1,
                ["elR"] = -0.1,
                ["hipLx"] = -1.45,
                ["kneeL"] = 1.7,
                ["hipRx"] = -1,
                ["kneeR"] = 1.75,
            }
        );

        internal static readonly List<double> HOLD = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.06,
                ["headX"] = 0.2,
                ["shLx"] = -0.55,
                ["shLz"] = 0.08,
                ["elL"] = -0.25,
                ["shRx"] = -0.55,
                ["shRz"] = -0.08,
                ["elR"] = -0.25,
            }
        );

        internal static readonly List<double> LOWER = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.78,
                ["spineX"] = 0.55,
                ["headX"] = -0.1,
                ["shLx"] = -1,
                ["shLz"] = 0.1,
                ["elL"] = -0.15,
                ["shRx"] = -1,
                ["shRz"] = -0.1,
                ["elR"] = -0.15,
                ["hipLx"] = -0.7,
                ["kneeL"] = 0.95,
                ["hipRx"] = -0.3,
                ["kneeR"] = 0.8,
            }
        );

        internal static readonly List<double> STRAP = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.45,
                ["headX"] = 0.2,
                ["shLx"] = -0.95,
                ["shLz"] = -0.1,
                ["elL"] = -0.5,
                ["shRx"] = -0.95,
                ["shRz"] = 0.1,
                ["elR"] = -0.5,
            }
        );

        /// <summary>The bag of fluid held up high, the other hand on the rail.</summary>
        internal static readonly List<double> DRIP = SkeletonRules.Pose(
            new Table<double?> {
                ["headX"] = 0.15,
                ["shRx"] = -2.55,
                ["shRz"] = -0.12,
                ["elR"] = -0.35,
                ["shLx"] = -0.6,
                ["shLz"] = 0.1,
                ["elL"] = -0.4,
            }
        );

        /// <summary>At a door: leant in to it, one foot ahead. Their hands go where the door is (`emsDoors.ts`).</summary>
        internal static readonly List<double> AT_DOOR = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.16,
                ["headX"] = 0.05,
                ["shLx"] = -0.9,
                ["shLz"] = 0.1,
                ["elL"] = -0.6,
                ["shRx"] = -0.9,
                ["shRz"] = -0.1,
                ["elR"] = -0.6,
                ["hipLx"] = -0.22,
                ["kneeL"] = 0.2,
                ["hipRx"] = 0.14,
                ["kneeR"] = 0.12,
            }
        );

        /// <summary>Both doors thrown wide: arms out, chest up.</summary>
        internal static readonly List<double> FLUNG = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = -0.1,
                ["headX"] = -0.08,
                ["shLx"] = -0.95,
                ["shLz"] = 1.15,
                ["elL"] = -0.35,
                ["shRx"] = -0.95,
                ["shRz"] = -1.15,
                ["elR"] = -0.35,
            }
        );

        /// <summary>Out of a high seat: one foot down first, knees giving as it lands.</summary>
        internal static readonly List<double> STEP_OUT = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.86,
                ["spineX"] = 0.3,
                ["headX"] = -0.1,
                ["shLx"] = -0.7,
                ["shLz"] = 0.5,
                ["elL"] = -0.6,
                ["shRx"] = -0.7,
                ["shRz"] = -0.5,
                ["elR"] = -0.6,
                ["hipLx"] = -0.75,
                ["kneeL"] = 0.9,
                ["hipRx"] = 0.1,
                ["kneeR"] = 0.35,
            }
        );

        internal static readonly List<double> CLIMB = SkeletonRules.Pose(
            new Table<double?> {
                ["spineX"] = 0.45,
                ["headX"] = -0.2,
                ["shLx"] = -1.9,
                ["shLz"] = 0.35,
                ["elL"] = -0.3,
                ["shRx"] = -1.9,
                ["shRz"] = -0.3,
                ["elR"] = -0.3,
                ["hipLx"] = -1.3,
                ["kneeL"] = 1.35,
                ["hipRx"] = 0.1,
                ["kneeR"] = 0.15,
            }
        );

        internal static readonly List<double> WHEEL = SkeletonRules.Pose(
            Js.Make(new Table<double?> { ["hipsY"] = SkeletonRules.CAR_HIPS, ["headX"] = -0.05 }, o1 =>
            {
                o1.Merge(SkeletonRules.AT_WHEEL);
                o1["hipLx"] = -1.45;
                o1["kneeL"] = 1;
                o1["hipRx"] = -1.45;
                o1["kneeR"] = 1;
            })
        );

        internal static readonly List<double> RIDE = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = SkeletonRules.CAR_HIPS,
                ["headX"] = 0.05,
                ["shLx"] = -0.6,
                ["elL"] = -0.7,
                ["shRx"] = -0.6,
                ["elR"] = -0.7,
                ["hipLx"] = -1.45,
                ["kneeL"] = 1,
                ["hipRx"] = -1.45,
                ["kneeR"] = 1,
            }
        );

        /// <summary>Sat on the bench in the back, leaning over whoever is on the stretcher.</summary>
        internal static readonly List<double> ATTEND = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = SkeletonRules.SeatHips(0.6),
                ["spineX"] = 0.35,
                ["headX"] = 0.15,
                ["shLx"] = -1.1,
                ["elL"] = -0.4,
                ["shRx"] = -1.1,
                ["elR"] = -0.4,
                ["hipLx"] = -1.45,
                ["kneeL"] = 1.4,
                ["hipRx"] = -1.45,
                ["kneeR"] = 1.4,
            }
        );

        /// <summary>Flat on their back on the stretcher, arms at their sides.</summary>
        public static readonly List<double> ON_COT = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.14,
                ["hipsRX"] = -1.5,
                ["spineX"] = 0.12,
                ["headX"] = 0.22,
                ["shLx"] = 0,
                ["shLz"] = 0.12,
                ["elL"] = -0.1,
                ["shRx"] = 0,
                ["shRz"] = -0.12,
                ["elR"] = -0.1,
                ["hipLx"] = 0,
                ["kneeL"] = 0.05,
                ["hipRx"] = 0,
                ["kneeR"] = 0.05,
            }
        );

        /// <summary>Held up by the shoulders and the legs: they sag in the middle and their arms hang.</summary>
        public static readonly List<double> CARRIED = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.14,
                ["hipsRX"] = -1.35,
                ["spineX"] = 0.35,
                ["headX"] = -0.5,
                ["headY"] = 0.3,
                ["shLx"] = 0.5,
                ["shLz"] = 0.5,
                ["elL"] = -0.15,
                ["shRx"] = 0.55,
                ["shRz"] = -0.45,
                ["elR"] = -0.15,
                ["hipLx"] = -0.55,
                ["kneeL"] = 0.45,
                ["hipRx"] = -0.5,
                ["kneeR"] = 0.4,
            }
        );

        /// <summary>
        /// The same with the cuffs on: the hands stay behind him, as he was lying. (They hung loose at his sides, half the cuffs on each
        /// wrist, Jan 1. In front of a chest like these the arms are too short for the hands to meet.)
        /// </summary>
        public static List<double> Bound(List<double> pose) => StageRules.CuffedArms(pose);

        public static List<double> Mix(List<double> a, List<double> b, double k) =>
            a.Map((v, i) => v + ((b.At(i) ?? 0) - v) * k);

        public static double Ease(double k)
        {
            var c = Math.Max(0, Math.Min(1, k));
            return c * c * (3 - 2 * c);
        }

        /// <summary>The same pose with some of it moving: `[key index, how far, how fast]`.</summary>
        internal static List<double> Stir(List<double> p, double t, List<List<double>> by = null)
        {
            var @out = p.Slice();
            by.ForAll((pair, n) => @out[(int)pair[0]] += V8.Sin(t * pair[2] + n * 1.9) * pair[1]);
            return @out;
        }

        /// <summary>Lifting: down for a grip, up with him, over, down onto the stretcher. `k` is how high he is held, 0 to 1.</summary>
        public static List<double> LiftPose(double k) => Mix(GRIP, HOLD, Ease(k));

        /// <summary>Where these stand in a pose (`POSE_KEYS`): the arm is shoulder forward, shoulder out, elbow.</summary>
        const int SPINE = 2, HEAD = 4, ARM_L = 6, ARM_R = 9;

        /// <summary>Somebody cuffed on his front has his hands up on his back: bent over him less far, or the medic's face is in them.</summary>
        internal static List<double> OverCuffs(World world, EmsCall e, Medic m, List<double> pose)
        {
            var d = EmsPatient.SuspectOf(world, e.patient);
            // Up as soon as the cuffing starts: that is when the hands come up.
            var cuffs = d != null && (d.state == "cuffed" || d.state == "prone" && world.officers.Exists(o => o.cuffProg > 0 && o.down == null && SharedMath.Dist2d(o.pos, d.pos) < 2));
            if (!cuffs || m.act == "cpr" || pose[SPINE] < 0.4 || !EmsPatient.Lying(world, e.patient) || SharedMath.Dist2d(m.pos, d.pos) > 2) return pose;
            var to = pose.Slice();
            to[SPINE] -= 0.4;
            to[HEAD] -= 0.3;
            // The arms stay on him.
            foreach (var at in new[] { ARM_L, ARM_R }) to[at] += 0.1;
            foreach (var at in new[] { ARM_L + 2, ARM_R + 2 }) to[at] *= 0.7;
            return to;
        }

        /// <summary>How they hold themselves `t` seconds into `act`.</summary>
        public static List<double> MedicPose(string act, double t)
        {
            switch (act)
            {
                case "push":
                    return PUSH;
                case "pull":
                    return PULL;
                case "lift":
                    return GRIP;
                case "drive":
                    return Stir(
                        WHEEL,
                        t,
                        new List<List<double>> { new List<double> {
                            6,
                            0.05,
                            2.1,
                        }, new List<double> { 9, 0.05, 2.3 }, new List<double> { 5, 0.15, 0.7 } }
                    );
                case "ride":
                    return Stir(
                        RIDE,
                        t,
                        new List<List<double>> { new List<double> { 5, 0.2, 0.9 }, new List<double> { 4, 0.05, 1.7 } }
                    );
                case "climb":
                    return t < 0.55 ? CLIMB : Mix(CLIMB, ATTEND, Ease((t - 0.55) / 0.4));
                case "attend":
                    return Stir(
                        ATTEND,
                        t,
                        new List<List<double>> { new List<double> {
                            6,
                            0.1,
                            2.6,
                        }, new List<double> { 9, 0.12, 3.1 }, new List<double> { 5, 0.12, 1.1 } }
                    );
                case "doors":
                    // In for the handles, back with both of them, and a flourish.
                    return t < 0.85 ? AT_DOOR : Mix(AT_DOOR, FLUNG, V8.Sin(Math.Min(1, (t - 0.85) / 0.6) * Math.PI));
                case "shut":
                case "cabDoor":
                    return AT_DOOR;
                case "stepOut":
                    return Mix(STEP_OUT, STAND, Ease((t - 0.35) / 0.3));
                case "check":
                    return Stir(
                        CHECK,
                        t,
                        new List<List<double>> { new List<double> {
                            2,
                            0.03,
                            2.4,
                        }, new List<double> { 9, 0.04, 3.3 }, new List<double> { 5, 0.12, 1.2 } }
                    );
                case "press":
                    return Stir(
                        PRESS,
                        t,
                        new List<List<double>> { new List<double> { 2, 0.05, 5 }, new List<double> { 0, 0.012, 5 } }
                    );
                case "wrap":
                    // Round and round, one hand passing the roll to the other.
                    return Stir(
                        WRAP,
                        t,
                        new List<List<double>> { new List<double> {
                            6,
                            0.32,
                            6.5,
                        }, new List<double> { 8, 0.35, 6.5 }, new List<double> {
                            9,
                            0.32,
                            6.5,
                        }, new List<double> { 11, 0.35, 6.5 }, new List<double> { 3, 0.1, 6.5 } }
                    );
                case "cpr":
                {
                    var beat = t * CPR_BPM / 60;
                    return Mix(CPR_UP, CPR_DOWN, 0.5 - 0.5 * V8.Cos(beat * Math.PI * 2));
                }
                case "pads":
                    return Stir(
                        PADS,
                        t,
                        new List<List<double>> { new List<double> {
                            6,
                            0.25,
                            4.2,
                        }, new List<double> { 9, 0.25, 3.6 }, new List<double> { 3, 0.2, 2.2 } }
                    );
                case "clear":
                    return Mix(CPR_UP, CLEAR, Ease(t / 0.18));
                case "mask":
                    return Stir(
                        MASK,
                        t,
                        new List<List<double>> { new List<double> { 8, 0.12, 3.2 }, new List<double> { 2, 0.03, 1.6 } }
                    );
                case "legs":
                    return Stir(
                        LEGS,
                        t,
                        new List<List<double>> { new List<double> {
                            6,
                            0.12,
                            2.8,
                        }, new List<double> { 9, 0.12, 2.5 }, new List<double> { 4, 0.1, 1.3 } }
                    );
                case "sheet":
                    return t < 0.6
                        ? Mix(LEGS, SHEET_UP, Ease(t / 0.45))
                        : Mix(SHEET_UP, SHEET_DOWN, Ease((t - 0.6) / 0.9));
                case "comfort":
                    return Stir(HEAD_LOW, t, new List<List<double>> { new List<double> { 2, 0.03, 1.4 } });
                case "light":
                    // One eye, then the other.
                    return Stir(
                        LIGHT,
                        t,
                        new List<List<double>> { new List<double> { 10, 0.16, 3 }, new List<double> { 2, 0.03, 1.5 } }
                    );
                case "pulse":
                    return Stir(PULSE, t, new List<List<double>> { new List<double> { 4, 0.05, 6 } });
                case "dab":
                    return Stir(
                        DAB,
                        t,
                        new List<List<double>> { new List<double> { 9, 0.1, 9 }, new List<double> { 11, 0.14, 9 } }
                    );
                case "narcan":
                    return Mix(BAG, NARCAN, Ease(t / 0.35));
                case "bag":
                {
                    var k = 0.5 - 0.5 * V8.Cos(t * 3.4);
                    return Mix(BAG, BAG.Map((v, i) => i == 7 ? v - 0.16 : i == 10 ? v + 0.16 : v), k);
                }
                case "notes":
                    return Stir(
                        NOTES,
                        t,
                        new List<List<double>> { new List<double> { 6, 0.05, 11 }, new List<double> { 7, 0.08, 7 } }
                    );
                case "shrug":
                    return Mix(STAND, SHRUG, V8.Pow(V8.Sin(Math.Min(1, t / 1.4) * Math.PI), 0.5));
                case "lower":
                    return Mix(PUSH, LOWER, V8.Pow(V8.Sin(Math.Min(1, t / 1) * Math.PI), 0.7));
                case "strap":
                    return Stir(
                        STRAP,
                        t,
                        new List<List<double>> { new List<double> { 6, 0.22, 7 }, new List<double> {
                            9,
                            0.22,
                            6,
                        }, new List<double> { 3, 0.15, 3.2 } }
                    );
                case "drip":
                    return Stir(DRIP, t, new List<List<double>> { new List<double> { 9, 0.05, 1.9 } });
                default:
                    return STAND;
            }
        }

        /// <summary>Both hands are busy: no talking with them.</summary>
        internal static readonly List<string> FREE = new List<string> { "stand", "walk" };

        internal static readonly List<string> ONE = new List<string> { "drip" };

        public static string FreeHands(string act) => FREE.Contains(act) ? "both" : ONE.Contains(act) ? "left" : "none";

        /// <summary>What is in their right hand while they do it (drawn by the client's `medicKit.ts`).</summary>
        internal static readonly Table<string> HELD = new Table<string> {
            ["light"] = "penlight",
            ["dab"] = "gauze",
            ["wrap"] = "gauze",
            ["narcan"] = "narcan",
            ["bag"] = "bagMask",
            ["pads"] = "defibPad",
            ["mask"] = "oxygen",
            ["sheet"] = "sheet",
            ["notes"] = "medicBoard",
            ["drip"] = "drip",
        };

        public static string MedicHolds(string act, bool bag) =>
            HELD[act] ?? (bag && (act == "walk" || act == "stand") ? "jumpBag" : null);
    }
}
