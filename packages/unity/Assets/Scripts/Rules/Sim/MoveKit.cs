// From packages/sim/src/moveKit.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class MoveDef
    {
        /// <summary>Key poses and when they are reached (seconds). The last one holds until the next act.</summary>
        public List<(double, List<double>)> keys;
        /// <summary>Small motion on top, `t` seconds into the move.</summary>
        public Action<List<double>, double> live;
        /// <summary>
        /// Which way they turn: to the officer, straight ahead in the seat, out of the car's left door, round
        /// to put their back to the officer or (`round`) to end up facing them, or (left out) as they were.
        /// </summary>
        public string turn;
        /// <summary>Eyes: on the officer, or on what they are doing.</summary>
        public string eyes;
        /// <summary>How quickly the body gets into it (higher is snappier).</summary>
        public double? rate;
    }

    public static class MoveKit
    {
        public static double Ix(string k) => SkeletonRules.POSE_KEYS.IndexOf(k);

        public static List<double> Over(List<double> @base, Table<double?> o) =>
            SkeletonRules.POSE_KEYS.Map((k, i) => o[k] ?? @base[(int)i]);

        public static double Add(List<double> @out, string k, double v) => @out[(int)Ix(k)] += v;

        /// <summary>A bump that comes and goes: `on` seconds out of every `every`, 0 to 1 and back.</summary>
        public static double Now(double t, double every, double on, double from = 0)
        {
            var a = ((t - from) % every + every) % every;
            return a < on ? V8.Sin(a / on * Math.PI) : 0;
        }

        public static List<double> Seat(Table<double?> o) => Over(SkeletonRules.POSES["sit"], o);

        /// <summary>Wrists together behind the back.</summary>
        public static readonly Table<double?> CUFFS = new Table<double?> {
            ["shLx"] = 0.6,
            ["shLz"] = -0.25,
            ["elL"] = -0.75,
            ["shRx"] = 0.6,
            ["shRz"] = 0.25,
            ["elR"] = -0.75,
        };

        /// <summary>Cuffed and sat back against them: the arms go in behind the back, so none shows beside the body.</summary>
        public static readonly Table<double?> SAT_ON_CUFFS = new Table<double?> {
            ["shLx"] = 0.55,
            ["shLz"] = -0.6,
            ["elL"] = -0.15,
            ["shRx"] = 0.55,
            ["shRz"] = 0.6,
            ["elR"] = -0.15,
        };

        public static readonly List<double> CUFFED_SIT = SkeletonRules.Pose(
            new Table<double?>(CUFFS) {
                ["hipsY"] = 0.14,
                ["hipsRX"] = -0.12,
                ["spineX"] = 0.18,
                ["headX"] = -0.12,
                ["hipLx"] = -1.24,
                ["kneeL"] = 0.12,
                ["hipRx"] = -1.22,
                ["kneeR"] = 0.06,
            }
        );

        public static readonly List<double> CUFFED_STAND = SkeletonRules.Pose(
            new Table<double?>(CUFFS) { ["spineX"] = 0.12, ["headX"] = 0.05 }
        );
    }
}
