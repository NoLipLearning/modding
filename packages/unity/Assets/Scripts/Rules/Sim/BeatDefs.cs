// From packages/sim/src/beatDefs.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Beat
    {
        public double secs;
        /// <summary>When the stroke lands (seconds in).</summary>
        public double hit;
        /// <summary>Added to the head and chest.</summary>
        public List<List<double?>> lean;
        /// <summary>Where the arm goes; it leaves what it was doing and goes back to it.</summary>
        public List<List<double>> arm;
        /// <summary>Both arms do it.</summary>
        public bool? both;
        /// <summary>What the other hand does meanwhile, when the two do different things.</summary>
        public List<List<double>> other;
        /// <summary>Knees, while standing: [when, both bend, only one bends (the weight goes to the other leg)].</summary>
        public List<List<double>> legs;
    }

    public static class BeatDefs
    {
        public static readonly Table<Beat> BEAT_DEFS = new Table<Beat> {
            ["nod"] = new Beat {
                secs = 0.75,
                hit = 0.2,
                lean = new List<List<double?>> {
                    new List<double?> { 0.2, 0.34, 0, 0.03 },
                    new List<double?> { 0.4, -0.05, 0 },
                    new List<double?> { 0.55, 0.12, 0 },
                },
            },
            ["nods"] = new Beat {
                secs = 1.3,
                hit = 0.18,
                lean = new List<List<double?>> {
                    new List<double?> { 0.18, 0.28, 0, 0.03 },
                    new List<double?> { 0.38, -0.06, 0 },
                    new List<double?> { 0.56, 0.26, 0, 0.03 },
                    new List<double?> { 0.76, -0.04, 0 },
                    new List<double?> { 0.94, 0.16, 0 },
                },
            },
            ["shake"] = new Beat {
                secs = 1.15,
                hit = 0.16,
                lean = new List<List<double?>> {
                    new List<double?> { 0.16, 0.05, 0.44 },
                    new List<double?> { 0.4, 0.05, -0.44 },
                    new List<double?> { 0.64, 0.05, 0.34 },
                    new List<double?> { 0.86, 0.03, -0.2 },
                },
            },
            ["chinUp"] = new Beat {
                secs = 1.1,
                hit = 0.22,
                lean = new List<List<double?>> {
                    new List<double?> { 0.22, -0.3, 0, -0.08 },
                    new List<double?> { 0.8, -0.26, 0, -0.08 },
                },
            },
            ["lookDown"] = new Beat {
                secs = 1.5,
                hit = 0.25,
                lean = new List<List<double?>> {
                    new List<double?> { 0.25, 0.42, 0.1, 0.06 },
                    new List<double?> { 1.15, 0.4, 0.1, 0.06 },
                },
            },
            ["lookAway"] = new Beat {
                secs = 1.6,
                hit = 0.3,
                lean = new List<List<double?>> {
                    new List<double?> { 0.3, 0.02, -0.75, 0, -0.14 },
                    new List<double?> { 1.2, 0.02, -0.7, 0, -0.14 },
                },
            },
            ["headBack"] = new Beat {
                secs = 1.2,
                hit = 0.3,
                lean = new List<List<double?>> {
                    new List<double?> { 0.3, -0.42, -0.3, -0.12 },
                    new List<double?> { 0.75, -0.38, -0.3, -0.12 },
                },
            },
            ["leanIn"] = new Beat {
                secs = 1.5,
                hit = 0.3,
                lean = new List<List<double?>> {
                    new List<double?> { 0.3, -0.16, 0, 0.26 },
                    new List<double?> { 1.1, -0.14, 0, 0.24 },
                },
            },
            ["drawBack"] = new Beat {
                secs = 1.3,
                hit = 0.2,
                lean = new List<List<double?>> {
                    new List<double?> { 0.2, 0.08, 0.12, -0.2 },
                    new List<double?> { 0.85, 0.05, 0.12, -0.18 },
                },
            },
            ["sag"] = new Beat {
                secs = 1.6,
                hit = 0.5,
                lean = new List<List<double?>> {
                    new List<double?> { 0.3, -0.12, 0, -0.07 },
                    new List<double?> { 0.75, 0.3, 0, 0.16 },
                    new List<double?> { 1.25, 0.26, 0, 0.14 },
                },
            },
            ["shrug"] = new Beat {
                secs = 1.25,
                hit = 0.28,
                both = true,
                lean = new List<List<double?>> {
                    new List<double?> { 0.28, 0.1, 0.22, -0.05 },
                    new List<double?> { 0.8, 0.06, 0.2, -0.04 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.28, -0.5, -0.55, -1.7 },
                    new List<double> { 0.8, -0.45, -0.6, -1.6 },
                },
            },
            ["palm"] = new Beat {
                secs = 1.2,
                hit = 0.3,
                lean = new List<List<double?>> {
                    new List<double?> { 0.3, 0.1, 0.08, 0.05 },
                    new List<double?> { 0.8, 0.02, 0.05, 0.03 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.3, -0.85, -0.25, -0.95 },
                    new List<double> { 0.8, -0.8, -0.35, -0.9 },
                },
            },
            ["fling"] = new Beat {
                secs = 1.15,
                hit = 0.26,
                both = true,
                lean = new List<List<double?>> {
                    new List<double?> { 0.26, -0.18, 0, -0.1 },
                    new List<double?> { 0.65, 0.12, 0, 0.06 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.26, -1.35, -0.65, -1.1 },
                    new List<double> { 0.65, -0.75, -0.5, -0.9 },
                },
            },
            ["chop"] = new Beat {
                secs = 0.85,
                hit = 0.34,
                lean = new List<List<double?>> {
                    new List<double?> { 0.16, -0.08, 0 },
                    new List<double?> { 0.34, 0.2, 0, 0.07 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.16, -1.15, -0.1, -1.35 },
                    new List<double> { 0.34, -0.72, -0.1, -0.95 },
                    new List<double> { 0.55, -0.75, -0.1, -1 },
                },
            },
            ["chops"] = new Beat {
                secs = 1.5,
                hit = 0.3,
                lean = new List<List<double?>> {
                    new List<double?> { 0.14, -0.06, 0 },
                    new List<double?> { 0.3, 0.16, 0, 0.06 },
                    new List<double?> { 0.5, -0.05, 0 },
                    new List<double?> { 0.68, 0.16, 0, 0.06 },
                    new List<double?> { 0.88, -0.04, 0 },
                    new List<double?> { 1.06, 0.18, 0, 0.06 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.14, -1.1, -0.1, -1.35 },
                    new List<double> { 0.3, -0.72, -0.1, -0.95 },
                    new List<double> { 0.5, -1.05, -0.12, -1.3 },
                    new List<double> { 0.68, -0.72, -0.12, -0.95 },
                    new List<double> { 0.88, -1.05, -0.14, -1.3 },
                    new List<double> { 1.06, -0.7, -0.14, -0.95 },
                },
            },
            ["point"] = new Beat {
                secs = 1.05,
                hit = 0.28,
                lean = new List<List<double?>> {
                    new List<double?> { 0.28, 0.12, 0, 0.12 },
                    new List<double?> { 0.7, 0.08, 0, 0.1 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.18, -1.1, -0.05, -1.3 },
                    new List<double> { 0.28, -1.32, 0, -0.35 },
                    new List<double> { 0.7, -1.28, 0, -0.45 },
                },
            },
            ["self"] = new Beat {
                secs = 1.2,
                hit = 0.3,
                lean = new List<List<double?>> {
                    new List<double?> { 0.3, 0.14, 0, 0.03 },
                    new List<double?> { 0.85, 0.08, 0, 0.02 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.3, -0.62, 0.55, -1.75 },
                    new List<double> { 0.85, -0.6, 0.55, -1.7 },
                },
            },
            ["thumb"] = new Beat {
                secs = 1.25,
                hit = 0.32,
                lean = new List<List<double?>> {
                    new List<double?> { 0.32, -0.04, -0.5 },
                    new List<double?> { 0.85, -0.02, -0.42 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.32, -1.75, -1.35, -1.65 },
                    new List<double> { 0.55, -1.6, -1.5, -1.45 },
                    new List<double> { 0.85, -1.75, -1.35, -1.65 },
                },
            },
            ["outThere"] = new Beat {
                secs = 1.4,
                hit = 0.34,
                lean = new List<List<double?>> {
                    new List<double?> { 0.34, 0, -0.55, 0, -0.12 },
                    new List<double?> { 0.95, 0, -0.45, 0, -0.1 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.34, -1.3, -0.55, -0.4 },
                    new List<double> { 0.95, -1.2, -0.7, -0.45 },
                },
            },
            ["wave"] = new Beat {
                secs = 1.05,
                hit = 0.4,
                lean = new List<List<double?>> {
                    new List<double?> { 0.2, 0.06, 0.15 },
                    new List<double?> { 0.45, 0, -0.3 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.2, -1, 0.15, -1.5 },
                    new List<double> { 0.45, -1, -0.7, -0.7 },
                    new List<double> { 0.65, -0.9, -0.7, -0.8 },
                },
            },
            ["stop"] = new Beat {
                secs = 1.2,
                hit = 0.25,
                lean = new List<List<double?>> {
                    new List<double?> { 0.25, 0, 0, -0.08 },
                    new List<double?> { 0.85, 0, 0, -0.06 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.25, -1.25, 0.05, -1.35 },
                    new List<double> { 0.85, -1.2, 0.05, -1.4 },
                },
            },
            ["slap"] = new Beat {
                secs = 0.95,
                hit = 0.36,
                lean = new List<List<double?>> {
                    new List<double?> { 0.18, -0.14, 0, -0.04 },
                    new List<double?> { 0.36, 0.2, 0, 0.1 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.18, -1.2, -0.1, -1.4 },
                    new List<double> { 0.36, -0.62, -0.05, -0.72 },
                    new List<double> { 0.6, -0.62, -0.05, -0.72 },
                },
            },
            ["brow"] = new Beat {
                secs = 1.7,
                hit = 0.4,
                lean = new List<List<double?>> {
                    new List<double?> { 0.4, 0.34, 0.05, 0.08 },
                    new List<double?> { 1.2, 0.36, -0.05, 0.08 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.4, -1.45, 0.4, -2.05 },
                    new List<double> { 0.8, -1.5, 0.3, -2 },
                    new List<double> { 1.2, -1.45, 0.42, -2.05 },
                },
            },
            ["give"] = new Beat {
                secs = 1.5,
                hit = 0.4,
                lean = new List<List<double?>> {
                    new List<double?> { 0.4, 0.06, 0, 0.14 },
                    new List<double?> { 1.05, 0.04, 0, 0.12 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.4, -1.15, -0.1, -0.5 },
                    new List<double> { 1.05, -1.1, -0.1, -0.55 },
                },
            },
            ["doubleTake"] = new Beat {
                secs = 1.45,
                hit = 0.62,
                lean = new List<List<double?>> {
                    new List<double?> { 0.24, 0.06, 0.62, 0, 0.08 },
                    new List<double?> { 0.46, 0.06, 0.6, 0, 0.08 },
                    new List<double?> { 0.62, -0.1, -0.16, 0.16 },
                    new List<double?> { 1.1, -0.06, -0.05, 0.12 },
                },
            },
            ["scan"] = new Beat {
                secs = 1.9,
                hit = 0.3,
                lean = new List<List<double?>> {
                    new List<double?> { 0.3, 0.04, 0.75, 0, 0.12 },
                    new List<double?> { 0.62, 0.04, 0.72, 0, 0.12 },
                    new List<double?> { 1.02, 0, -0.75, 0, -0.12 },
                    new List<double?> { 1.36, 0, -0.7, 0, -0.12 },
                },
            },
            ["lookUp"] = new Beat {
                secs = 1.7,
                hit = 0.34,
                lean = new List<List<double?>> {
                    new List<double?> { 0.34, -0.55, 0.12, -0.12 },
                    new List<double?> { 1.2, -0.5, 0.1, -0.1 },
                },
            },
            ["noNo"] = new Beat {
                secs = 0.95,
                hit = 0.1,
                lean = new List<List<double?>> {
                    new List<double?> { 0.1, 0.03, 0.26 },
                    new List<double?> { 0.23, 0.03, -0.28 },
                    new List<double?> { 0.36, 0.03, 0.27 },
                    new List<double?> { 0.5, 0.03, -0.24 },
                    new List<double?> { 0.64, 0.02, 0.15 },
                },
            },
            ["slowNod"] = new Beat {
                secs = 1.6,
                hit = 0.5,
                lean = new List<List<double?>> {
                    new List<double?> { 0.18, -0.12, 0 },
                    new List<double?> { 0.5, 0.42, 0, 0.06 },
                    new List<double?> { 0.75, 0.4, 0, 0.06 },
                    new List<double?> { 1.15, -0.08, 0 },
                },
            },
            ["cock"] = new Beat {
                secs = 1.4,
                hit = 0.24,
                lean = new List<List<double?>> {
                    new List<double?> { 0.24, -0.16, 0.36, -0.05, -0.1 },
                    new List<double?> { 1, -0.13, 0.33, -0.05, -0.1 },
                },
            },
            ["recoil"] = new Beat {
                secs = 1.25,
                hit = 0.18,
                both = true,
                lean = new List<List<double?>> {
                    new List<double?> { 0.18, 0.12, 0.1, -0.3 },
                    new List<double?> { 0.7, 0.04, 0.08, -0.2 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.18, -0.85, -0.45, -1.75 },
                    new List<double> { 0.7, -0.6, -0.4, -1.45 },
                },
                legs = new List<List<double>> { new List<double> { 0.18, 0.1, 0 }, new List<double> { 0.7, 0.05, 0 } },
            },
            ["bounce"] = new Beat {
                secs = 1.5,
                hit = 0.18,
                lean = new List<List<double?>> {
                    new List<double?> { 0.18, 0.08, 0, 0.04 },
                    new List<double?> { 0.36, -0.03, 0 },
                    new List<double?> { 0.54, 0.08, 0, 0.04 },
                    new List<double?> { 0.72, -0.03, 0 },
                    new List<double?> { 0.9, 0.07, 0, 0.04 },
                    new List<double?> { 1.1, 0, 0 },
                },
                legs = new List<List<double>> {
                    new List<double> { 0.18, 0.34, 0 },
                    new List<double> { 0.36, 0.04, 0 },
                    new List<double> { 0.54, 0.34, 0 },
                    new List<double> { 0.72, 0.04, 0 },
                    new List<double> { 0.9, 0.3, 0 },
                    new List<double> { 1.1, 0.02, 0 },
                },
            },
            ["shift"] = new Beat {
                secs = 2.2,
                hit = 0.4,
                lean = new List<List<double?>> {
                    new List<double?> { 0.4, 0.05, 0.14, 0.02, -0.13 },
                    new List<double?> { 1.6, 0.03, 0.1, 0.02, -0.12 },
                },
                legs = new List<List<double>> {
                    new List<double> { 0.4, 0.02, 0.42 },
                    new List<double> { 1.6, 0.02, 0.4 },
                },
            },
            ["puff"] = new Beat {
                secs = 1.6,
                hit = 0.34,
                both = true,
                lean = new List<List<double?>> {
                    new List<double?> { 0.34, -0.16, 0, -0.2 },
                    new List<double?> { 1.1, -0.14, 0, -0.18 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.34, 0.2, -0.36, -0.5 },
                    new List<double> { 1.1, 0.2, -0.36, -0.5 },
                },
            },
            ["laugh"] = new Beat {
                secs = 1.8,
                hit = 0.22,
                lean = new List<List<double?>> {
                    new List<double?> { 0.22, -0.34, 0.08, -0.14 },
                    new List<double?> { 0.4, -0.2, 0.06, 0.02 },
                    new List<double?> { 0.56, -0.32, 0.04, -0.1 },
                    new List<double?> { 0.72, -0.16, 0, 0.06 },
                    new List<double?> { 0.88, -0.24, -0.04, -0.04 },
                    new List<double?> { 1.04, 0.02, -0.06, 0.12 },
                    new List<double?> { 1.35, 0.14, -0.04, 0.1 },
                },
            },
            ["flinch"] = new Beat {
                secs = 1.3,
                hit = 0.12,
                lean = new List<List<double?>> {
                    new List<double?> { 0.12, 0.3, -0.45, 0.12, -0.2 },
                    new List<double?> { 0.5, 0.28, -0.42, 0.12, -0.18 },
                    new List<double?> { 0.85, 0.02, 0.05, 0.02 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.14, -1.3, 0.1, -1.95 },
                    new List<double> { 0.5, -1.25, 0.1, -1.9 },
                },
                legs = new List<List<double>> { new List<double> { 0.12, 0.3, 0 }, new List<double> { 0.5, 0.24, 0 } },
            },
            ["startle"] = new Beat {
                secs = 1.15,
                hit = 0.1,
                both = true,
                lean = new List<List<double?>> {
                    new List<double?> { 0.1, 0.24, 0, -0.12 },
                    new List<double?> { 0.34, 0.14, 0, -0.07 },
                    new List<double?> { 0.75, -0.06, 0, 0.02 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.12, -0.62, -0.5, -1.35 },
                    new List<double> { 0.4, -0.5, -0.42, -1.15 },
                },
                legs = new List<List<double>> { new List<double> { 0.1, 0.34, 0 }, new List<double> { 0.4, 0.16, 0 } },
            },
            ["duck"] = new Beat {
                secs = 1.7,
                hit = 0.12,
                both = true,
                lean = new List<List<double?>> {
                    new List<double?> { 0.12, 0.42, 0, 0.3 },
                    new List<double?> { 0.75, 0.36, 0.12, 0.26 },
                    new List<double?> { 1.2, 0, -0.1, 0.06 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.14, -1.45, -0.3, -2 },
                    new List<double> { 0.8, -1.4, -0.3, -1.95 },
                },
                legs = new List<List<double>> { new List<double> { 0.12, 0.62, 0 }, new List<double> { 0.8, 0.5, 0 } },
            },
            ["pushDoor"] = new Beat {
                secs = 1.05,
                hit = 0.16,
                lean = new List<List<double?>> {
                    new List<double?> { 0.16, 0.06, 0, 0.14 },
                    new List<double?> { 0.45, 0.02, 0, 0.1 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.16, -1.3, -0.05, -0.5 },
                    new List<double> { 0.3, -1.38, 0, -0.2 },
                    new List<double> { 0.55, -0.95, 0.12, -0.7 },
                },
            },
            ["twist"] = new Beat {
                secs = 1.7,
                hit = 0.36,
                lean = new List<List<double?>> {
                    new List<double?> { 0.36, 0.05, -0.5, 0, -0.55 },
                    new List<double?> { 0.8, 0.12, -0.45, 0.04, -0.5 },
                    new List<double?> { 1.25, -0.08, 0.08, 0, 0.06 },
                },
            },
            ["openUp"] = new Beat {
                secs = 1.6,
                hit = 0.32,
                both = true,
                lean = new List<List<double?>> {
                    new List<double?> { 0.32, 0.05, 0, 0.06 },
                    new List<double?> { 1.1, -0.04, 0, 0.03 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.32, -0.55, -0.42, -0.95 },
                    new List<double> { 0.7, -0.5, -0.55, -0.85 },
                    new List<double> { 1.1, -0.5, -0.5, -0.88 },
                },
            },
            ["whoa"] = new Beat {
                secs = 1.6,
                hit = 0.24,
                both = true,
                lean = new List<List<double?>> {
                    new List<double?> { 0.24, 0.04, 0, -0.1 },
                    new List<double?> { 1.1, 0.02, 0, -0.08 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.24, -1.15, -0.12, -1.3 },
                    new List<double> { 0.48, -0.95, -0.14, -1.25 },
                    new List<double> { 0.72, -1.12, -0.14, -1.3 },
                    new List<double> { 1.1, -1, -0.16, -1.28 },
                },
            },
            ["plead"] = new Beat {
                secs = 1.7,
                hit = 0.3,
                both = true,
                lean = new List<List<double?>> {
                    new List<double?> { 0.3, 0.12, 0, 0.12 },
                    new List<double?> { 0.52, 0.02, 0, 0.06 },
                    new List<double?> { 0.74, 0.12, 0, 0.12 },
                    new List<double?> { 1.2, 0.06, 0, 0.1 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.3, -0.9, 0.62, -1.15 },
                    new List<double> { 0.52, -1.12, 0.62, -1.25 },
                    new List<double> { 0.74, -0.88, 0.62, -1.12 },
                    new List<double> { 0.96, -1.08, 0.62, -1.22 },
                    new List<double> { 1.2, -0.92, 0.62, -1.15 },
                },
            },
            ["rubHands"] = new Beat {
                secs = 1.7,
                hit = 0.3,
                both = true,
                lean = new List<List<double?>> {
                    new List<double?> { 0.3, 0.08, 0, 0.06 },
                    new List<double?> { 1.25, 0.06, 0, 0.05 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.3, -0.7, 0.62, -1.05 },
                    new List<double> { 0.5, -0.8, 0.62, -1.2 },
                    new List<double> { 0.7, -0.68, 0.62, -1.02 },
                    new List<double> { 0.9, -0.8, 0.62, -1.2 },
                    new List<double> { 1.1, -0.68, 0.62, -1.02 },
                    new List<double> { 1.25, -0.74, 0.62, -1.1 },
                },
            },
            ["scratch"] = new Beat {
                secs = 1.9,
                hit = 0.42,
                lean = new List<List<double?>> {
                    new List<double?> { 0.42, 0.2, 0.22, 0.03 },
                    new List<double?> { 1.35, 0.16, 0.2, 0.03 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.42, -1.6, -0.75, -2.45 },
                    new List<double> { 0.62, -1.66, -0.75, -2.3 },
                    new List<double> { 0.8, -1.6, -0.75, -2.5 },
                    new List<double> { 0.98, -1.66, -0.75, -2.3 },
                    new List<double> { 1.35, -1.6, -0.75, -2.45 },
                },
            },
            ["temple"] = new Beat {
                secs = 1.4,
                hit = 0.36,
                lean = new List<List<double?>> {
                    new List<double?> { 0.36, 0.06, -0.1, 0.06 },
                    new List<double?> { 0.95, 0.02, -0.08, 0.05 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.36, -1.39, -0.24, -2.3 },
                    new List<double> { 0.52, -1.34, -0.34, -2.2 },
                    new List<double> { 0.66, -1.39, -0.24, -2.32 },
                    new List<double> { 0.95, -1.37, -0.26, -2.28 },
                },
            },
            ["cough"] = new Beat {
                secs = 1.7,
                hit = 0.2,
                lean = new List<List<double?>> {
                    new List<double?> { 0.12, -0.12, 0, -0.08 },
                    new List<double?> { 0.24, 0.42, 0.06, 0.3 },
                    new List<double?> { 0.42, 0.12, 0.04, 0.14 },
                    new List<double?> { 0.56, 0.5, 0, 0.38 },
                    new List<double?> { 0.78, 0.16, -0.04, 0.18 },
                    new List<double?> { 0.94, 0.56, -0.06, 0.44 },
                    new List<double?> { 1.3, 0.3, 0, 0.2 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.2, -1.32, 0.52, -0.55 },
                    new List<double> { 1.3, -1.28, 0.52, -0.6 },
                },
            },
            ["facepalm"] = new Beat {
                secs = 2,
                hit = 0.42,
                lean = new List<List<double?>> {
                    new List<double?> { 0.42, 0.42, 0, 0.12 },
                    new List<double?> { 1.35, 0.45, 0.04, 0.12 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.42, -1.62, 0.5, -0.2 },
                    new List<double> { 0.95, -1.58, 0.5, -0.22 },
                    new List<double> { 1.35, -1.5, 0.48, -0.25 },
                },
            },
            ["swear"] = new Beat {
                secs = 1.6,
                hit = 0.34,
                lean = new List<List<double?>> {
                    new List<double?> { 0.34, -0.08, 0, -0.05 },
                    new List<double?> { 1.15, -0.05, 0, -0.04 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.34, -1.05, -0.75, -1.85 },
                    new List<double> { 1.15, -1.02, -0.75, -1.82 },
                },
            },
            ["sweep"] = new Beat {
                secs = 1.15,
                hit = 0.44,
                lean = new List<List<double?>> {
                    new List<double?> { 0.2, 0.05, 0.22, 0.03, 0.12 },
                    new List<double?> { 0.44, 0.08, -0.22, 0.05, -0.12 },
                    new List<double?> { 0.75, 0.05, -0.16, 0.04, -0.1 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.2, -1, 0.6, -0.75 },
                    new List<double> { 0.44, -1, -0.62, -0.45 },
                    new List<double> { 0.75, -0.95, -0.66, -0.5 },
                },
            },
            ["roll"] = new Beat {
                secs = 1.6,
                hit = 0.26,
                lean = new List<List<double?>> {
                    new List<double?> { 0.26, 0.06, 0.1 },
                    new List<double?> { 0.7, -0.02, -0.08 },
                    new List<double?> { 1.1, 0.06, 0.08 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.26, -1.05, -0.1, -1.3 },
                    new List<double> { 0.42, -0.95, -0.42, -1.05 },
                    new List<double> { 0.58, -0.68, -0.38, -1.05 },
                    new List<double> { 0.74, -0.72, -0.08, -1.35 },
                    new List<double> { 0.9, -1.05, -0.1, -1.3 },
                    new List<double> { 1.04, -0.95, -0.42, -1.05 },
                    new List<double> { 1.2, -0.7, -0.35, -1.05 },
                },
            },
            ["thisBig"] = new Beat {
                secs = 1.6,
                hit = 0.36,
                both = true,
                lean = new List<List<double?>> {
                    new List<double?> { 0.18, 0.06, 0, 0.03 },
                    new List<double?> { 0.36, 0.08, 0, 0.06 },
                    new List<double?> { 1.1, 0.02, 0, 0.04 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.18, -0.95, 0.35, -1.05 },
                    new List<double> { 0.36, -1, -0.48, -0.8 },
                    new List<double> { 0.62, -1, -0.36, -0.85 },
                    new List<double> { 1.1, -1, -0.4, -0.84 },
                },
            },
            ["pinch"] = new Beat {
                secs = 1.4,
                hit = 0.32,
                lean = new List<List<double?>> {
                    new List<double?> { 0.32, 0.14, -0.12, 0.05 },
                    new List<double?> { 0.95, 0.1, -0.1, 0.05 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.32, -1.2, -0.06, -1.55 },
                    new List<double> { 0.95, -1.18, -0.08, -1.52 },
                },
            },
            ["pointDown"] = new Beat {
                secs = 1.25,
                hit = 0.32,
                lean = new List<List<double?>> {
                    new List<double?> { 0.16, -0.05, 0 },
                    new List<double?> { 0.32, 0.3, 0, 0.12 },
                    new List<double?> { 0.5, 0.18, 0, 0.06 },
                    new List<double?> { 0.68, 0.3, 0, 0.12 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.16, -1.2, -0.15, -0.95 },
                    new List<double> { 0.32, -1, -0.12, -0.1 },
                    new List<double> { 0.5, -1.05, -0.14, -0.5 },
                    new List<double> { 0.68, -1, -0.12, -0.1 },
                    new List<double> { 0.85, -1, -0.12, -0.12 },
                },
            },
            ["clap"] = new Beat {
                secs = 1.15,
                hit = 0.34,
                both = true,
                lean = new List<List<double?>> {
                    new List<double?> { 0.18, -0.08, 0 },
                    new List<double?> { 0.34, 0.12, 0, 0.05 },
                    new List<double?> { 0.75, 0.04, 0, 0.03 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.18, -0.72, -0.3, -0.85 },
                    new List<double> { 0.34, -0.72, 0.55, -0.85 },
                    new List<double> { 0.75, -0.7, 0.53, -0.88 },
                },
            },
            ["fistShake"] = new Beat {
                secs = 1.35,
                hit = 0.24,
                lean = new List<List<double?>> {
                    new List<double?> { 0.24, 0.1, 0, 0.1 },
                    new List<double?> { 0.95, 0.08, 0, 0.09 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.24, -1.25, -0.38, -1.9 },
                    new List<double> { 0.38, -1.05, -0.36, -1.55 },
                    new List<double> { 0.52, -1.25, -0.38, -1.9 },
                    new List<double> { 0.66, -1.05, -0.36, -1.55 },
                    new List<double> { 0.8, -1.25, -0.38, -1.88 },
                    new List<double> { 0.95, -1.12, -0.36, -1.65 },
                },
            },
            ["count"] = new Beat {
                secs = 1.9,
                hit = 0.34,
                lean = new List<List<double?>> {
                    new List<double?> { 0.34, 0.26, 0.1, 0.05 },
                    new List<double?> { 0.66, 0.1, 0.05, 0.03 },
                    new List<double?> { 0.82, 0.26, 0.1, 0.05 },
                    new List<double?> { 1.14, 0.1, 0.05, 0.03 },
                    new List<double?> { 1.3, 0.24, 0.08, 0.05 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.34, -0.85, 0.6, -1 },
                    new List<double> { 0.58, -1.08, 0.38, -1.2 },
                    new List<double> { 0.82, -0.85, 0.6, -1 },
                    new List<double> { 1.06, -1.08, 0.38, -1.2 },
                    new List<double> { 1.3, -0.85, 0.6, -1 },
                    new List<double> { 1.45, -0.88, 0.56, -1.04 },
                },
                other = new List<List<double>> {
                    new List<double> { 0.3, -0.72, 0.5, -1.15 },
                    new List<double> { 1.45, -0.72, 0.5, -1.15 },
                },
            },
            ["wipeEyes"] = new Beat {
                secs = 1.8,
                hit = 0.4,
                lean = new List<List<double?>> {
                    new List<double?> { 0.4, 0.3, 0.1, 0.08 },
                    new List<double?> { 1.25, 0.26, -0.08, 0.07 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.4, -1.8, 0.5, -0.2 },
                    new List<double> { 0.8, -1.8, 0.25, -0.3 },
                    new List<double> { 1, -1.8, 0.45, -0.2 },
                    new List<double> { 1.25, -1.8, 0.22, -0.3 },
                },
            },
            ["watch"] = new Beat {
                secs = 1.6,
                hit = 0.36,
                lean = new List<List<double?>> {
                    new List<double?> { 0.36, 0.38, 0.24, 0.04 },
                    new List<double?> { 0.95, 0.38, 0.24, 0.04 },
                    new List<double?> { 1.2, 0, 0 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.36, -0.75, 0.42, -1.6 },
                    new List<double> { 1, -0.74, 0.42, -1.58 },
                },
            },
            ["rubNeckOnce"] = new Beat {
                secs = 2,
                hit = 0.45,
                lean = new List<List<double?>> {
                    new List<double?> { 0.45, 0.32, -0.18, 0.05 },
                    new List<double?> { 1.45, 0.28, -0.22, 0.05 },
                },
                arm = new List<List<double>> {
                    new List<double> { 0.45, -1.5, -0.85, -2.5 },
                    new List<double> { 0.75, -1.42, -0.88, -2.38 },
                    new List<double> { 1.05, -1.52, -0.84, -2.5 },
                    new List<double> { 1.45, -1.46, -0.86, -2.42 },
                },
            },
            ["beckon"] = new Beat { secs = 1.1, hit = 0.3 },
            ["write"] = new Beat { secs = 2, hit = 0.3 },
            ["radio"] = new Beat { secs = 2, hit = 0.2 },
            ["paper"] = new Beat { secs = 1.6, hit = 0.4 },
        };
    }
}
