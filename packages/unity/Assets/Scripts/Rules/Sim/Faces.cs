// From packages/sim/src/faces.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class Faces
    {
        public static readonly List<string> FACES = new List<string> {
            "calm",
            "nervous",
            "drunk",
            "hostile",
            "pain",
            "out",
        };

        /// <summary>The face a suspect wears right now.</summary>
        public static string FaceOf(Driver d, bool startedDown = false)
        {
            // Someone who fell before the call is awake on the floor and talks: his eyes are open.
            var awake = startedDown && d.hp > 0 && d.ragdoll == null && !d.wounds.Exists(w => w > 0);
            if (d.state == "down" && !awake || d.hp <= 0) return "out";
            if (d.state == "tased" || d.state == "struggling" || d.flinch > 0 || d.wounds.Exists(w => w > 0))
                return "pain";
            return d.temper.kind;
        }

        internal static List<double> At(Table<double?> o)
        {
            var p = SkeletonRules.POSES["idle"].Slice();
            foreach (var (k, v) in o.Entries()) p.Put(SkeletonRules.POSE_KEYS.IndexOf(k), v.Value);
            return p;
        }

        /// <summary>Standing poses by mood (the old arms-out "agitated" stance is gone from standing idle).</summary>
        public static readonly Table<List<double>> MOOD_POSES = new Table<List<double>> {
            ["calm"] = At(
                new Table<double?> {
                    ["shLx"] = -0.03,
                    ["shLz"] = 0.01,
                    ["elL"] = -0.2,
                    ["shRx"] = -0.1,
                    ["shRz"] = -0.02,
                    ["elR"] = -0.34,
                    ["spineY"] = 0.05,
                    ["headY"] = 0.03,
                    ["hipLx"] = -0.09,
                    ["kneeL"] = 0.18,
                }
            ),
            ["hostile"] = At(
                new Table<double?> {
                    ["shLx"] = 0.12,
                    ["shLz"] = 0.2,
                    ["elL"] = -0.45,
                    ["shRx"] = 0.12,
                    ["shRz"] = -0.2,
                    ["elR"] = -0.45,
                    ["spineX"] = -0.08,
                    ["headX"] = 0.08,
                }
            ),
            ["nervous"] = At(
                new Table<double?> {
                    ["shLx"] = -0.45,
                    ["shLz"] = -0.2,
                    ["elL"] = -1.35,
                    ["shRx"] = -0.45,
                    ["shRz"] = 0.2,
                    ["elR"] = -1.35,
                    ["headX"] = 0.08,
                }
            ),
            ["drunk"] = At(
                new Table<double?> {
                    ["shLz"] = 0.22,
                    ["shRz"] = -0.22,
                    ["elL"] = -0.3,
                    ["elR"] = -0.3,
                    ["spineX"] = 0.1,
                    ["headX"] = 0.18,
                }
            ),
            ["halfUp"] = At(
                new Table<double?> {
                    ["shLx"] = -0.8,
                    ["shLz"] = 0.75,
                    ["elL"] = -1.4,
                    ["shRx"] = -0.8,
                    ["shRz"] = -0.75,
                    ["elR"] = -1.4,
                }
            ),
        };

        /// <summary>
        /// How a standing suspect holds themselves: by mood, moving a little with the clock `t` (a drunk
        /// sways, a nervous one fidgets and glances about). `aimedAt`: a gun is on them.
        /// </summary>
        public static List<double> MoodPose(Driver d, double t, bool aimedAt)
        {
            var kind = d.temper.kind;
            if (aimedAt && kind != "hostile" && kind != "drunk") return MOOD_POSES["halfUp"].Slice();
            var p = MOOD_POSES[kind].Slice();
            double I(string k) => SkeletonRules.POSE_KEYS.IndexOf(k);
            if (kind == "drunk")
            {
                p.Put(I("spineY"), 0.16 * V8.Sin(t * 0.9));
                p.Put(I("spineX"), 0.1 + 0.06 * V8.Sin(t * 1.3));
                p.Put(I("shLz"), 0.22 + 0.1 * V8.Sin(t * 1.1));
                p.Put(I("shRz"), -0.22 - 0.1 * V8.Sin(t * 1.1 + 1));
            }
            else if (kind == "nervous")
            {
                p.Put(I("elL"), -1.35 + 0.18 * V8.Sin(t * 8.5));
                p.Put(I("elR"), -1.35 + 0.18 * V8.Sin(t * 7.3 + 2));
                p.Put(I("headY"), 0.35 * V8.Sin(t * 1.7));
            }
            else if (kind == "hostile")
            {
                p.Put(I("headY"), 0.08 * V8.Sin(t * 0.6));
            }
            return p;
        }
    }
}
